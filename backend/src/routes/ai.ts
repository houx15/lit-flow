// AI Routes

import { Hono } from 'hono';
import { AppContext } from '../types';
import { AIPolishRequest, AIComposeRequest, Settings, Note, Tag, Article } from '../models/types';
import { polishText, composeFromNotes, AIConfig } from '../services/aiService';
import { verifyPassword, generateAIToken, verifyAIToken } from '../utils/aiAuth';

export function createAIRoutes() {
  const app = new Hono<AppContext>();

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
      const body = await c.req.json<AIPolishRequest>();

      if (!body.text || !body.text.trim()) {
        return c.json({ error: 'Text is required' }, 400);
      }

      // Get AI config from environment variables
      const config: AIConfig = {
        base_url: c.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
        api_key: c.env.OPENAI_API_KEY,
        model: c.env.OPENAI_MODEL || 'gpt-4',
      };

      if (!config.api_key) {
        return c.json(
          {
            error: 'AI not configured. Please set OPENAI_API_KEY environment variable.',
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
      const db = c.get('db');
      const body = await c.req.json<AIComposeRequest>();

      if (!body.tag_id || !body.project_id) {
        return c.json({ error: 'tag_id and project_id are required' }, 400);
      }

      // Get AI config from environment variables
      const config: AIConfig = {
        base_url: c.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
        api_key: c.env.OPENAI_API_KEY,
        model: c.env.OPENAI_MODEL || 'gpt-4',
      };

      if (!config.api_key) {
        return c.json(
          {
            error: 'AI not configured. Please set OPENAI_API_KEY environment variable.',
          },
          500
        );
      }

      // Get tag name
      const tag = await db.findOne<Tag>('tags', { _id: body.tag_id });
      if (!tag) {
        return c.json({ error: 'Tag not found' }, 404);
      }

      // Get all notes with this tag
      const notes = await db.find<Note>('notes', {
        filter: {
          project_id: body.project_id,
          tag_ids: body.tag_id,
        },
        sort: { created_at: 1 },
      });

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
      const articles = await db.find<Article>('articles', {
        filter: { _id: { $in: articleIds } },
      });

      const articleMap = new Map(articles.map(a => [a._id, a]));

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
