// AI Routes

import { Hono } from 'hono';
import { AppHonoContext } from '../types';
import { AIPolishRequest, AIComposeRequest, Settings, Note, Tag, Article } from '../models/types';
import { polishText, composeFromNotes, AIConfig } from '../services/aiService';
import { verifyPassword, generateAIToken, verifyAIToken } from '../utils/aiAuth';
import { getUserId } from '../middleware/auth';

export function createAIRoutes() {
  const app = new Hono<AppHonoContext>();

  // Helper to get AI config from DB or Env
  async function getAIConfig(c: any, user_id: string): Promise<AIConfig> {
    // Default from Env
    let config: AIConfig = {
      base_url: c.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
      api_key: c.env.OPENAI_API_KEY,
      model: c.env.OPENAI_MODEL || 'gpt-5',
    };

    // Try to get from DB
    try {
      const db = c.env.DB;
      const setting = await db.prepare(
        "SELECT value FROM settings WHERE user_id = ? AND key = 'ai_config'"
      )
      .bind(user_id)
      .first<{ value: string }>();

      if (setting && setting.value) {
        const dbConfig = JSON.parse(setting.value);
        if (dbConfig.api_key) config.api_key = dbConfig.api_key;
        if (dbConfig.base_url) config.base_url = dbConfig.base_url;
        if (dbConfig.model) config.model = dbConfig.model;
      }
    } catch (e) {
      console.error('Error fetching AI config from DB:', e);
    }

    return config;
  }

  // Middleware to verify AI token
  async function requireAIAuth(c: any, next: any) {
    const token = c.req.header('X-AI-Token');

    if (!token) {
      return c.json({ error: 'AI access locked. Please unlock in Settings first.' }, 401);
    }

    const aiPassword = c.env.AI_ACCESS_PASSWORD;
    if (!aiPassword) {
      return c.json({ error: 'AI access password not configured' }, 500);
    }

    const isValid = await verifyAIToken(token, aiPassword);
    if (!isValid) {
      return c.json({ error: 'Invalid or expired AI token. Please unlock again.' }, 401);
    }

    await next();
  }

  // POST /api/ai/unlock - Unlock AI features with password
  app.post('/unlock', async c => {
    try {
      const body = await c.req.json<{ password: string }>();

      if (!body.password) {
        return c.json({ error: 'Password is required' }, 400);
      }

      const aiPassword = c.env.AI_ACCESS_PASSWORD;
      if (!aiPassword) {
        return c.json({ error: 'AI access password not configured' }, 500);
      }

      const isValid = verifyPassword(body.password, aiPassword);
      if (!isValid) {
        return c.json({ error: 'Incorrect password' }, 401);
      }

      // Generate session token
      const token = await generateAIToken(aiPassword);

      return c.json({
        token,
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 24 hours
      });
    } catch (error) {
      console.error('Error unlocking AI:', error);
      return c.json({ error: 'Failed to unlock AI' }, 500);
    }
  });

  // POST /api/ai/polish - Polish text with AI
  app.post('/polish', requireAIAuth, async c => {
    try {
      const user_id = getUserId(c);
      const body = await c.req.json<AIPolishRequest>();

      if (!body.text || !body.text.trim()) {
        return c.json({ error: 'Text is required' }, 400);
      }

      const config = await getAIConfig(c, user_id);

      if (!config.api_key) {
        return c.json(
          {
            error: 'AI not configured. Please set OPENAI_API_KEY environment variable or configure in Settings.',
          },
          500
        );
      }

      const result = await polishText(body, config);

      return c.json(result);
    } catch (error) {
      console.error('Error polishing text:', error);
      return c.json(
        {
          error: 'Failed to polish text. Please check your AI configuration and try again.',
        },
        500
      );
    }
  });

  // POST /api/ai/compose - Compose paragraph from tag notes
  app.post('/compose', requireAIAuth, async c => {
    try {
      const db = c.env.DB;
      const user_id = getUserId(c);
      const body = await c.req.json<AIComposeRequest>();

      const tag_id = Number(body.tag_id);
      const project_id = Number(body.project_id);

      if (!tag_id || !project_id) {
        return c.json({ error: 'tag_id and project_id are required and must be numbers' }, 400);
      }

      const config = await getAIConfig(c, user_id);

      if (!config.api_key) {
        return c.json(
          {
            error: 'AI not configured. Please set OPENAI_API_KEY environment variable or configure in Settings.',
          },
          500
        );
      }

      // Get tag name
      const tag = await db.prepare('SELECT * FROM tags WHERE id = ? AND user_id = ?')
        .bind(tag_id, user_id)
        .first<Tag>();

      if (!tag) {
        return c.json({ error: 'Tag not found' }, 404);
      }

      // Get all notes with this tag OR its descendants (subtree)
      const notesResult = await db.prepare(`
        SELECT DISTINCT n.* FROM notes n
        JOIN note_tags nt ON n.id = nt.note_id
        JOIN tags t ON nt.tag_id = t.id
        WHERE n.project_id = ? 
          AND t.project_id = ?
          AND t.lft >= ? AND t.rgt <= ?
          AND n.user_id = ?
        ORDER BY n.created_at ASC
      `)
      .bind(project_id, project_id, tag.lft, tag.rgt, user_id)
      .all<Note>();
      
      const notes = notesResult.results;

      if (notes.length === 0) {
        return c.json(
          {
            error: 'No notes found for this tag',
          },
          400
        );
      }

      // Get article info for citations
      const articleIds = [...new Set(notes.map(n => n.article_id))];
      let articleMap = new Map<number, Article>();

      if (articleIds.length > 0) {
        const placeholders = articleIds.map(() => '?').join(',');
        const articlesResult = await db.prepare(
          `SELECT * FROM articles WHERE id IN (${placeholders}) AND user_id = ?`
        )
        .bind(...articleIds, user_id)
        .all<any>();

        articlesResult.results.forEach(a => {
          articleMap.set(a.id, {
            ...a,
            authors: JSON.parse(a.authors || '[]')
          });
        });
      }

      // Prepare notes with citations
      const notesWithCitations = notes.map(note => {
        const article = articleMap.get(note.article_id);
        const citation = article
          ? `${article.authors[0]?.split(',')[0] || 'Unknown'}, ${article.year || 'n.d.'}`
          : 'Unknown';

        return {
          content: note.content,
          citation,
        };
      });

      // Call AI service
      const result = await composeFromNotes(notesWithCitations, tag.name, config);

      return c.json({
        result: result.result,
        notes_used: notes.length,
      });
    } catch (error) {
      console.error('Error composing from notes:', error);
      return c.json(
        {
          error: 'Failed to compose paragraph. Please check your AI configuration and try again.',
        },
        500
      );
    }
  });

  return app;
}
