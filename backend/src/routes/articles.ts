// Article Routes

import { Hono } from 'hono';
import { getCurrentTimestamp } from '../db';
import { getUserId } from '../middleware/auth';
import {
  Article,
  Note,
  Tag,
  CreateArticleRequest,
  UpdateArticleRequest,
  ArticleResponse,
  NoteWarning,
} from '../models/types';
import { parseNotes, resolveNoteTags } from '../services/noteParser';
import { fetchMetadata } from '../services/metadataFetcher';
import { AppHonoContext } from '../types';

export function createProjectArticleRoutes() {
  const app = new Hono<AppHonoContext>();

  // GET /api/projects/:pid/articles - List articles with notes
  app.get('/:pid/articles', async c => {
    try {
      const db = c.env.DB;
      const user_id = getUserId(c);
      const projectId = Number(c.req.param('pid'));

      if (isNaN(projectId)) return c.json({ error: 'Invalid project ID' }, 400);

      const articlesResult = await db.prepare(
        'SELECT * FROM articles WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC'
      )
      .bind(projectId, user_id)
      .all<any>(); // Use any to handle string authors before parsing

      // Parse authors JSON
      const articles = articlesResult.results.map(a => ({
        ...a,
        authors: a.authors ? JSON.parse(a.authors) : []
      })) as Article[];

      // Fetch notes for all articles (Optimized: 2 queries instead of N+1)
      const notesResult = await db.prepare(
        `SELECT n.* FROM notes n
         JOIN articles a ON n.article_id = a.id
         WHERE a.project_id = ? AND a.user_id = ?
         ORDER BY n."order" ASC`
      )
      .bind(projectId, user_id)
      .all<Note>();

      const allNotes = notesResult.results;
      
      // Fetch all tags for these notes (Optimized: 3rd query)
      const noteIds = allNotes.map(n => n.id).filter(id => id !== undefined);
      let tagsByNoteId = new Map<number, Tag[]>();

      if (noteIds.length > 0) {
        // SQLite doesn't support array parameters easily, but D1 bind handles ? placeholders well?
        // Actually D1 `IN` clause is tricky. 
        // Let's fetch ALL note_tags for this project/user (filtered by join)
        const tagsResult = await db.prepare(`
            SELECT nt.note_id, t.* 
            FROM note_tags nt
            JOIN tags t ON nt.tag_id = t.id
            JOIN notes n ON nt.note_id = n.id
            JOIN articles a ON n.article_id = a.id
            WHERE a.project_id = ? AND a.user_id = ?
        `)
        .bind(projectId, user_id)
        .all<any>();

        for (const row of tagsResult.results) {
            if (!tagsByNoteId.has(row.note_id)) {
                tagsByNoteId.set(row.note_id, []);
            }
            // Extract tag data (excluding note_id)
            const { note_id, ...tagData } = row;
            tagsByNoteId.get(row.note_id)!.push(tagData as Tag);
        }
      }

      const notesByArticle = new Map<number, Note[]>();
      
      for (const note of allNotes) {
        // Attach tags to note
        note.tags = tagsByNoteId.get(note.id!) || [];

        if (!notesByArticle.has(note.article_id)) {
          notesByArticle.set(note.article_id, []);
        }
        notesByArticle.get(note.article_id)!.push(note);
      }

      const articlesWithNotes = articles.map(article => ({
        ...article,
        notes: notesByArticle.get(article.id!) || [],
      }));

      return c.json({ articles: articlesWithNotes });
    } catch (error) {
      console.error('Error fetching articles:', error);
      return c.json({ error: 'Failed to fetch articles' }, 500);
    }
  });

  // POST /api/projects/:pid/articles - Create article with notes
  app.post('/:pid/articles', async c => {
    try {
      const db = c.env.DB;
      const user_id = getUserId(c);
      const projectId = Number(c.req.param('pid'));
      const body = await c.req.json<CreateArticleRequest>();

      if (isNaN(projectId)) return c.json({ error: 'Invalid project ID' }, 400);

      if (!body.url || !body.url.trim()) {
        return c.json({ error: 'URL is required' }, 400);
      }

      if (!body.title || !body.title.trim()) {
        return c.json({ error: 'Title is required' }, 400);
      }

      const now = getCurrentTimestamp();

      // Create article
      const articleResult = await db.prepare(
        `INSERT INTO articles (user_id, project_id, url, title, authors, year, journal, doi, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         RETURNING *`
      )
      .bind(
        user_id, 
        projectId, 
        body.url.trim(), 
        body.title.trim(), 
        JSON.stringify(body.authors || []), 
        body.year || null, 
        body.journal || null, 
        body.doi || null, 
        now, 
        now
      )
      .first<any>();

      if (!articleResult) throw new Error('Failed to create article');

      const article: Article = {
        ...articleResult,
        authors: JSON.parse(articleResult.authors || '[]')
      };

      // Parse and create notes
      const { notes, warnings } = await createNotesForArticle(
        db,
        user_id,
        projectId,
        article.id!,
        body.notes_raw || ''
      );

      const response: ArticleResponse = {
        article,
        notes,
        warnings,
      };

      return c.json(response, 201);
    } catch (error) {
      console.error('Error creating article:', error);
      return c.json({ error: 'Failed to create article' }, 500);
    }
  });

  return app;
}

export function createGlobalArticleRoutes() {
  const app = new Hono<AppHonoContext>();

  // GET /api/articles/:id - Get article details
  app.get('/:id', async c => {
    try {
      const db = c.env.DB;
      const user_id = getUserId(c);
      const id = Number(c.req.param('id'));

      if (isNaN(id)) return c.json({ error: 'Invalid article ID' }, 400);

      const articleResult = await db.prepare(
        'SELECT * FROM articles WHERE id = ? AND user_id = ?'
      )
      .bind(id, user_id)
      .first<any>();

      if (!articleResult) {
        return c.json({ error: 'Article not found' }, 404);
      }

      const article: Article = {
        ...articleResult,
        authors: JSON.parse(articleResult.authors || '[]')
      };

      const notes = await db.prepare(
        'SELECT * FROM notes WHERE article_id = ? AND user_id = ? ORDER BY "order" ASC'
      )
      .bind(id, user_id)
      .all<Note>();

      return c.json({ article, notes: notes.results });
    } catch (error) {
      console.error('Error fetching article:', error);
      return c.json({ error: 'Failed to fetch article' }, 500);
    }
  });

  // PUT /api/articles/:id - Update article
  app.put('/:id', async c => {
    try {
      const db = c.env.DB;
      const user_id = getUserId(c);
      const id = Number(c.req.param('id'));
      const body = await c.req.json<UpdateArticleRequest>();

      if (isNaN(id)) return c.json({ error: 'Invalid article ID' }, 400);

      const existing = await db.prepare(
        'SELECT id FROM articles WHERE id = ? AND user_id = ?'
      )
      .bind(id, user_id)
      .first();

      if (!existing) {
        return c.json({ error: 'Article not found' }, 404);
      }

      // Dynamic Update Query
      let query = 'UPDATE articles SET updated_at = ?';
      const params: any[] = [getCurrentTimestamp()];

      if (body.url !== undefined) { query += ', url = ?'; params.push(body.url.trim()); }
      if (body.title !== undefined) { query += ', title = ?'; params.push(body.title.trim()); }
      if (body.authors !== undefined) { query += ', authors = ?'; params.push(JSON.stringify(body.authors)); }
      if (body.year !== undefined) { query += ', year = ?'; params.push(body.year); }
      if (body.journal !== undefined) { query += ', journal = ?'; params.push(body.journal); }
      if (body.doi !== undefined) { query += ', doi = ?'; params.push(body.doi); }

      query += ' WHERE id = ? AND user_id = ? RETURNING *';
      params.push(id, user_id);

      const updatedResult = await db.prepare(query).bind(...params).first<any>();
      const updated: Article = {
        ...updatedResult,
        authors: JSON.parse(updatedResult.authors || '[]')
      };

      let notes: Note[] = [];
      let warnings: NoteWarning[] = [];

      // Re-parse notes if notes_raw is provided
      if (body.notes_raw !== undefined) {
        // Delete old notes (cascades to note_tags)
        await db.prepare('DELETE FROM notes WHERE article_id = ? AND user_id = ?')
          .bind(id, user_id)
          .run();

        // Create new notes
        const result = await createNotesForArticle(
          db,
          user_id,
          updated.project_id,
          id,
          body.notes_raw
        );
        notes = result.notes;
        warnings = result.warnings;
      } else {
        const notesResult = await db.prepare(
          'SELECT * FROM notes WHERE article_id = ? AND user_id = ? ORDER BY "order" ASC'
        )
        .bind(id, user_id)
        .all<Note>();
        notes = notesResult.results;
      }

      const response: ArticleResponse = {
        article: updated,
        notes,
        warnings,
      };

      return c.json(response);
    } catch (error) {
      console.error('Error updating article:', error);
      return c.json({ error: 'Failed to update article' }, 500);
    }
  });

  // DELETE /api/articles/:id - Delete article
  app.delete('/:id', async c => {
    try {
      const db = c.env.DB;
      const user_id = getUserId(c);
      const id = Number(c.req.param('id'));

      if (isNaN(id)) return c.json({ error: 'Invalid article ID' }, 400);

      const result = await db.prepare(
        'DELETE FROM articles WHERE id = ? AND user_id = ?'
      )
      .bind(id, user_id)
      .run();

      if (result.meta.changes === 0) {
        return c.json({ error: 'Article not found' }, 404);
      }
      
      // Notes are deleted via ON DELETE CASCADE

      return c.json({ success: true });
    } catch (error) {
      console.error('Error deleting article:', error);
      return c.json({ error: 'Failed to delete article' }, 500);
    }
  });

  // POST /api/articles/metadata - Fetch metadata from URL
  app.post('/metadata', async c => {
    try {
      const body = await c.req.json<{ url: string }>();

      if (!body.url) {
        return c.json({ error: 'URL is required' }, 400);
      }

      const metadata = await fetchMetadata(body.url);

      return c.json(metadata);
    } catch (error) {
      console.error('Error fetching metadata:', error);
      return c.json({ error: 'Failed to fetch metadata' }, 500);
    }
  });

  return app;
}

// Helper function to create notes for an article
async function createNotesForArticle(
  db: D1Database,
  user_id: string,
  projectId: number,
  articleId: number,
  notesRaw: string
): Promise<{ notes: Note[]; warnings: NoteWarning[] }> {
  const parsedNotes = parseNotes(notesRaw);

  // Get existing tags
  const tagsResult = await db.prepare(
    'SELECT * FROM tags WHERE project_id = ? AND user_id = ?'
  )
  .bind(projectId, user_id)
  .all<Tag>();
  
  let tags = tagsResult.results;
  let tagMap = new Map(tags.map(tag => [tag.name, tag.id!]));

  // Resolve tag IDs (first pass)
  let resolvedNotes = resolveNoteTags(parsedNotes, tagMap);

  // Collect all unknown tags
  const allUnknownTags = new Set<string>();
  resolvedNotes.forEach(note => {
    note.unknown_tags.forEach(tag => allUnknownTags.add(tag));
  });

  // Auto-create unknown tags as top-level tags
  const createdTags: string[] = [];
  if (allUnknownTags.size > 0) {
    const now = getCurrentTimestamp();

    // Find the maximum rgt value to append new tags at the end
    const maxRgt = tags.length > 0 ? Math.max(...tags.map(t => t.rgt)) : 0;
    let counter = maxRgt + 1;

    const newTagsStmt = db.prepare(`
      INSERT INTO tags (user_id, project_id, name, lft, rgt, depth, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      RETURNING id, name
    `);

    for (const tagName of allUnknownTags) {
      const lft = counter++;
      const rgt = counter++;

      const result = await newTagsStmt
        .bind(user_id, projectId, tagName, lft, rgt, 0, now)
        .first<{ id: number, name: string }>();
      
      if (result) {
        tagMap.set(result.name, result.id);
        createdTags.push(result.name);
      }
    }

    // Re-resolve with updated tag map
    resolvedNotes = resolveNoteTags(parsedNotes, tagMap);
  }

  // Create warnings for auto-created tags
  const warnings: NoteWarning[] = [];
  if (createdTags.length > 0) {
    // Add a special warning for auto-created tags
    warnings.push({
      note_index: -1, // -1 indicates a global warning
      unknown_tags: createdTags,
    });
  }

  // Insert notes and note_tags
  const now = getCurrentTimestamp();
  const notes: Note[] = [];
  
  const insertNoteStmt = db.prepare(`
    INSERT INTO notes (user_id, project_id, article_id, content, "order", created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    RETURNING *
  `);

  const insertNoteTagStmt = db.prepare(`
    INSERT INTO note_tags (note_id, tag_id) VALUES (?, ?)
  `);

  // Create a map for quick tag lookup by ID
  const tagById = new Map<number, Tag>();
  // Fetch latest tags to ensure we have all (including newly created ones)
  if (createdTags.length > 0) {
      const latestTagsResult = await db.prepare('SELECT * FROM tags WHERE project_id = ? AND user_id = ?').bind(projectId, user_id).all<Tag>();
      latestTagsResult.results.forEach(t => tagById.set(t.id!, t));
  } else {
      tags.forEach(t => tagById.set(t.id!, t));
  }

  for (let i = 0; i < resolvedNotes.length; i++) {
    const noteData = resolvedNotes[i];
    
    const noteResult = await insertNoteStmt
      .bind(user_id, projectId, articleId, noteData.content, i, now, now)
      .first<Note>();
    
    if (noteResult) {
      const noteTags: Tag[] = [];
      // Insert tags for this note
      if (noteData.tag_ids.length > 0) {
        const tagPromises = noteData.tag_ids.map(tagId => {
           const tag = tagById.get(tagId);
           if (tag) noteTags.push(tag);
           return insertNoteTagStmt.bind(noteResult.id, tagId).run();
        });
        await Promise.all(tagPromises);
      }
      
      notes.push({
          ...noteResult,
          tags: noteTags
      });
    }
  }

  return { notes, warnings };
}
