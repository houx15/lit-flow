// Note Routes

import { Hono } from 'hono';
import { AppContext } from '../types';
import { getCurrentTimestamp } from '../db';
import {
  Note,
  Article,
  Tag,
  NoteWithArticle,
  TagTreeNode,
  NotesByTagsResponse,
} from '../models/types';

export function createNoteRoutes() {
  const app = new Hono<AppContext>();

  // GET /api/projects/:pid/notes - Get all notes (optionally filtered by tag)
  app.get('/:pid/notes', async c => {
    try {
      const db = c.get('db');
      const projectId = c.req.param('pid');
      const tagId = c.req.query('tag_id');

      let filter: any = { project_id: projectId };

      if (tagId) {
        filter.tag_ids = tagId;
      }

      const notes = await db.find<Note>('notes', { filter });

      // Enrich with article info
      const enrichedNotes = await enrichNotesWithArticles(db, notes);

      return c.json({ notes: enrichedNotes });
    } catch (error) {
      console.error('Error fetching notes:', error);
      return c.json({ error: 'Failed to fetch notes' }, 500);
    }
  });

  // GET /api/projects/:pid/notes/by-tags - Get notes organized by tag tree
  app.get('/:pid/notes/by-tags', async c => {
    try {
      const db = c.get('db');
      const projectId = c.req.param('pid');

      // Get all tags sorted by lft (tree order)
      const tags = await db.find<Tag>('tags', {
        filter: { project_id: projectId },
        sort: { lft: 1 },
      });

      // Get all notes
      const notes = await db.find<Note>('notes', {
        filter: { project_id: projectId },
      });

      // Enrich notes with article info
      const enrichedNotes = await enrichNotesWithArticles(db, notes);

      // Build tag tree with notes
      const tree = buildTagTree(tags, enrichedNotes);

      // Find uncategorized notes (no tags)
      const uncategorized = enrichedNotes.filter(note => note.tag_ids.length === 0);

      const response: NotesByTagsResponse = {
        tree,
        uncategorized,
      };

      return c.json(response);
    } catch (error) {
      console.error('Error fetching notes by tags:', error);
      return c.json({ error: 'Failed to fetch notes' }, 500);
    }
  });

  // PUT /api/notes/:id/tags - Update note's tags
  app.put('/:id/tags', async c => {
    try {
      const db = c.get('db');
      const id = c.req.param('id');
      const body = await c.req.json<{ tag_ids: string[] }>();

      const note = await db.findOne<Note>('notes', { _id: id });

      if (!note) {
        return c.json({ error: 'Note not found' }, 404);
      }

      await db.updateOne('notes', {
        filter: { _id: id },
        update: {
          $set: {
            tag_ids: body.tag_ids || [],
            updated_at: getCurrentTimestamp(),
          },
        },
      });

      const updated = await db.findOne<Note>('notes', { _id: id });

      return c.json({ note: updated });
    } catch (error) {
      console.error('Error updating note tags:', error);
      return c.json({ error: 'Failed to update note tags' }, 500);
    }
  });

  return app;
}

// Helper: Enrich notes with article information
async function enrichNotesWithArticles(
  db: MongoDBClient,
  notes: Note[]
): Promise<NoteWithArticle[]> {
  const articleIds = [...new Set(notes.map(n => n.article_id))];

  const articles = await db.find<Article>('articles', {
    filter: { _id: { $in: articleIds } },
  });

  const articleMap = new Map(articles.map(a => [a._id!, a]));

  return notes.map(note => {
    const article = articleMap.get(note.article_id);

    return {
      ...note,
      article: {
        _id: article?._id || '',
        title: article?.title || '',
        authors: article?.authors || [],
        year: article?.year,
      },
    };
  });
}

// Helper: Build tag tree with notes
function buildTagTree(tags: Tag[], notes: NoteWithArticle[]): TagTreeNode[] {
  if (tags.length === 0) return [];

  const tagMap = new Map(tags.map(t => [t._id!, t]));
  const notesByTag = new Map<string, NoteWithArticle[]>();

  // Group notes by tag
  for (const note of notes) {
    for (const tagId of note.tag_ids) {
      if (!notesByTag.has(tagId)) {
        notesByTag.set(tagId, []);
      }
      notesByTag.get(tagId)!.push(note);
    }
  }

  // Build tree structure
  const rootNodes: TagTreeNode[] = [];
  const nodeMap = new Map<string, TagTreeNode>();

  // Create nodes for all tags
  for (const tag of tags) {
    const node: TagTreeNode = {
      tag: {
        _id: tag._id!,
        name: tag.name,
        depth: tag.depth,
      },
      notes: notesByTag.get(tag._id!) || [],
      children: [],
    };

    nodeMap.set(tag._id!, node);
  }

  // Build parent-child relationships using nested set model
  for (const tag of tags) {
    const node = nodeMap.get(tag._id!);
    if (!node) continue;

    if (tag.depth === 0) {
      // Root level tag
      rootNodes.push(node);
    } else {
      // Find parent (closest tag with smaller lft and larger rgt)
      const parent = tags.find(
        t => t.lft < tag.lft && t.rgt > tag.rgt && t.depth === tag.depth - 1
      );

      if (parent) {
        const parentNode = nodeMap.get(parent._id!);
        if (parentNode) {
          parentNode.children.push(node);
        }
      }
    }
  }

  return rootNodes;
}
