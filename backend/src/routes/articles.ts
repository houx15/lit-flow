// Article Routes

import { Hono } from 'hono';
import { generateId, getCurrentTimestamp } from '../db';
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
import { AppContext } from '../types';

export function createArticleRoutes() {
  const app = new Hono<AppContext>();

  // GET /api/projects/:pid/articles - List articles with notes
  app.get('/:pid/articles', async c => {
    try {
      const db = c.get('db');
      const db = c.get('db');
      const projectId = c.req.param('pid');

      const articles = await db.find<Article>('articles', {
        filter: { project_id: projectId },
        sort: { created_at: -1 },
      });

      // Fetch notes for all articles
      const articlesWithNotes = await Promise.all(
        articles.map(async article => {
          const notes = await db.find<Note>('notes', {
            filter: { article_id: article._id },
            sort: { order: 1 },
          });

          return {
            ...article,
            notes,
          };
        })
      );

      return c.json({ articles: articlesWithNotes });
    } catch (error) {
      console.error('Error fetching articles:', error);
      return c.json({ error: 'Failed to fetch articles' }, 500);
    }
  });

  // POST /api/projects/:pid/articles - Create article with notes
  app.post('/:pid/articles', async c => {
    try {
      const db = c.get('db');
      const projectId = c.req.param('pid');
      const body = await c.req.json<CreateArticleRequest>();

      if (!body.url || !body.url.trim()) {
        return c.json({ error: 'URL is required' }, 400);
      }

      if (!body.title || !body.title.trim()) {
        return c.json({ error: 'Title is required' }, 400);
      }

      const now = getCurrentTimestamp();

      // Create article
      const article: Article = {
        _id: generateId(),
        project_id: projectId,
        url: body.url.trim(),
        title: body.title.trim(),
        authors: body.authors || [],
        year: body.year,
        journal: body.journal,
        doi: body.doi,
        created_at: now,
        updated_at: now,
      };

      await db.insertOne('articles', article);

      // Parse and create notes
      const { notes, warnings } = await createNotesForArticle(
        db,
        projectId,
        article._id!,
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

  // GET /api/articles/:id - Get article details
  app.get('/:id', async c => {
    try {
      const db = c.get('db');
      const id = c.req.param('id');

      const article = await db.findOne<Article>('articles', { _id: id });

      if (!article) {
        return c.json({ error: 'Article not found' }, 404);
      }

      const notes = await db.find<Note>('notes', {
        filter: { article_id: id },
        sort: { order: 1 },
      });

      return c.json({ article, notes });
    } catch (error) {
      console.error('Error fetching article:', error);
      return c.json({ error: 'Failed to fetch article' }, 500);
    }
  });

  // PUT /api/articles/:id - Update article
  app.put('/:id', async c => {
    try {
      const db = c.get('db');
      const id = c.req.param('id');
      const body = await c.req.json<UpdateArticleRequest>();

      const article = await db.findOne<Article>('articles', { _id: id });

      if (!article) {
        return c.json({ error: 'Article not found' }, 404);
      }

      const update: any = {
        updated_at: getCurrentTimestamp(),
      };

      if (body.url !== undefined) update.url = body.url.trim();
      if (body.title !== undefined) update.title = body.title.trim();
      if (body.authors !== undefined) update.authors = body.authors;
      if (body.year !== undefined) update.year = body.year;
      if (body.journal !== undefined) update.journal = body.journal;
      if (body.doi !== undefined) update.doi = body.doi;

      await db.updateOne('articles', {
        filter: { _id: id },
        update: { $set: update },
      });

      let notes: Note[] = [];
      let warnings: NoteWarning[] = [];

      // Re-parse notes if notes_raw is provided
      if (body.notes_raw !== undefined) {
        // Delete old notes
        await db.deleteMany('notes', { article_id: id });

        // Create new notes
        const result = await createNotesForArticle(
          db,
          article.project_id,
          id,
          body.notes_raw
        );
        notes = result.notes;
        warnings = result.warnings;
      } else {
        notes = await db.find<Note>('notes', {
          filter: { article_id: id },
          sort: { order: 1 },
        });
      }

      const updated = await db.findOne<Article>('articles', { _id: id });

      const response: ArticleResponse = {
        article: updated!,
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
      const db = c.get('db');
      const id = c.req.param('id');

      const article = await db.findOne<Article>('articles', { _id: id });

      if (!article) {
        return c.json({ error: 'Article not found' }, 404);
      }

      // Delete article and notes
      await Promise.all([
        db.deleteOne('articles', { _id: id }),
        db.deleteMany('notes', { article_id: id }),
      ]);

      return c.json({ success: true });
    } catch (error) {
      console.error('Error deleting article:', error);
      return c.json({ error: 'Failed to delete article' }, 500);
    }
  });

  // POST /api/metadata/fetch - Fetch metadata from URL
  app.post('/metadata/fetch', async c => {
    try {
      const db = c.get('db');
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
  db: MongoDBClient,
  projectId: string,
  articleId: string,
  notesRaw: string
): Promise<{ notes: Note[]; warnings: NoteWarning[] }> {
  const parsedNotes = parseNotes(notesRaw);

  // Get existing tags
  let tags = await db.find<Tag>('tags', {
    filter: { project_id: projectId },
    sort: { lft: 1 },
  });

  let tagMap = new Map(tags.map(tag => [tag.name, tag._id!]));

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

    const newTags: Tag[] = [];
    for (const tagName of allUnknownTags) {
      const lft = counter++;
      const rgt = counter++;

      const newTag: Tag = {
        _id: generateId(),
        project_id: projectId,
        name: tagName,
        lft,
        rgt,
        depth: 0, // Top-level tag
        created_at: now,
      };

      newTags.push(newTag);
      createdTags.push(tagName);
    }

    // Insert new tags
    if (newTags.length > 0) {
      await db.insertMany('tags', newTags);

      // Refresh tag map
      tags = await db.find<Tag>('tags', {
        filter: { project_id: projectId },
      });
      tagMap = new Map(tags.map(tag => [tag.name, tag._id!]));

      // Re-resolve with updated tag map
      resolvedNotes = resolveNoteTags(parsedNotes, tagMap);
    }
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

  // Insert notes
  const now = getCurrentTimestamp();
  const notes: Note[] = [];

  for (let i = 0; i < resolvedNotes.length; i++) {
    const note: Note = {
      _id: generateId(),
      project_id: projectId,
      article_id: articleId,
      content: resolvedNotes[i].content,
      tag_ids: resolvedNotes[i].tag_ids,
      order: i,
      created_at: now,
      updated_at: now,
    };

    notes.push(note);
  }

  if (notes.length > 0) {
    await db.insertMany('notes', notes);
  }

  return { notes, warnings };
}
