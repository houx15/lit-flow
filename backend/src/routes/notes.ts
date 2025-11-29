// Note Routes

import { Hono } from 'hono';
import { AppHonoContext } from '../types';
import { getCurrentTimestamp } from '../db';
import { getUserId } from '../middleware/auth';
import {
  Note,
  Article,
  Tag,
  NoteWithArticle,
  TagTreeNode,
  NotesByTagsResponse,
} from '../models/types';

export function createNoteRoutes() {
  const app = new Hono<AppHonoContext>();

  // GET /api/projects/:pid/notes - Get all notes (optionally filtered by tag)
  app.get('/:pid/notes', async c => {
    try {
      const db = c.env.DB;
      const user_id = getUserId(c);
      const projectId = Number(c.req.param('pid'));
      const tagIdParam = c.req.query('tag_id');
      const tagId = tagIdParam ? Number(tagIdParam) : undefined;

      if (isNaN(projectId)) return c.json({ error: 'Invalid project ID' }, 400);

      let query = 'SELECT * FROM notes WHERE project_id = ? AND user_id = ?';
      const params: any[] = [projectId, user_id];

      if (tagId && !isNaN(tagId)) {
        // Filter by tag using subquery or join
        query = `
          SELECT n.* FROM notes n
          JOIN note_tags nt ON n.id = nt.note_id
          WHERE n.project_id = ? AND n.user_id = ? AND nt.tag_id = ?
        `;
        params.push(tagId);
      }
      
      query += ' ORDER BY "order" ASC';

      const notesResult = await db.prepare(query).bind(...params).all<Note>();
      let notes = notesResult.results;

      // Enrich with articles and tags
      const enrichedNotes = await enrichNotes(db, notes, user_id);

      return c.json({ notes: enrichedNotes });
    } catch (error) {
      console.error('Error fetching notes:', error);
      return c.json({ error: 'Failed to fetch notes' }, 500);
    }
  });

  // GET /api/projects/:pid/notes/by-tags - Get notes organized by tag tree
  app.get('/:pid/notes/by-tags', async c => {
    try {
      const db = c.env.DB;
      const user_id = getUserId(c);
      const projectId = Number(c.req.param('pid'));

      if (isNaN(projectId)) return c.json({ error: 'Invalid project ID' }, 400);

      // Get all tags sorted by lft (tree order)
      const tagsResult = await db.prepare(
        'SELECT * FROM tags WHERE project_id = ? AND user_id = ? ORDER BY lft ASC'
      )
      .bind(projectId, user_id)
      .all<Tag>();
      const tags = tagsResult.results;

      // Get all notes
      const notesResult = await db.prepare(
        'SELECT * FROM notes WHERE project_id = ? AND user_id = ? ORDER BY "order" ASC'
      )
      .bind(projectId, user_id)
      .all<Note>();
      
      // Enrich notes with article info and tags
      const enrichedNotes = await enrichNotes(db, notesResult.results, user_id);

      // Build tag tree with notes
      const tree = buildTagTree(tags, enrichedNotes);

      // Find uncategorized notes (no tags)
      const uncategorized = enrichedNotes.filter(note => !note.tags || note.tags.length === 0);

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
      const db = c.env.DB;
      const user_id = getUserId(c);
      const id = Number(c.req.param('id'));
      const body = await c.req.json<{ tag_ids: number[] }>();

      if (isNaN(id)) return c.json({ error: 'Invalid note ID' }, 400);

      // Verify note ownership
      const note = await db.prepare('SELECT id FROM notes WHERE id = ? AND user_id = ?')
        .bind(id, user_id)
        .first();

      if (!note) {
        return c.json({ error: 'Note not found' }, 404);
      }

      // Update updated_at
      await db.prepare('UPDATE notes SET updated_at = ? WHERE id = ?')
        .bind(getCurrentTimestamp(), id)
        .run();

      // Update tags: Delete old, Insert new
      await db.prepare('DELETE FROM note_tags WHERE note_id = ?')
        .bind(id)
        .run();

      if (body.tag_ids && body.tag_ids.length > 0) {
        const insertStmt = db.prepare('INSERT INTO note_tags (note_id, tag_id) VALUES (?, ?)');
        const batch = body.tag_ids.map(tagId => insertStmt.bind(id, tagId));
        await db.batch(batch);
      }

      // Fetch updated note
      const updatedNoteResult = await db.prepare('SELECT * FROM notes WHERE id = ?').bind(id).first<Note>();
      if (!updatedNoteResult) return c.json({ error: 'Error fetching updated note' }, 500);
      
      const [enriched] = await enrichNotes(db, [updatedNoteResult], user_id);

      return c.json({ note: enriched });
    } catch (error) {
      console.error('Error updating note tags:', error);
      return c.json({ error: 'Failed to update note tags' }, 500);
    }
  });

  return app;
}

// Helper: Enrich notes with article information and tags
async function enrichNotes(
  db: D1Database,
  notes: Note[],
  user_id: string
): Promise<NoteWithArticle[]> {
  if (notes.length === 0) return [];

  // 1. Fetch Articles
  const articleIds = [...new Set(notes.map(n => n.article_id))];
  let articleMap = new Map<number, any>();
  
  if (articleIds.length > 0) {
     // D1 doesn't support "WHERE id IN (...)" directly with array binding easily
     // We can loop or construct query string. For safety and simplicity with D1 limitations:
     // We will fetch needed articles.
     
     // Construct placeholder string ?,?,?
     const placeholders = articleIds.map(() => '?').join(',');
     const articlesResult = await db.prepare(
       `SELECT * FROM articles WHERE id IN (${placeholders})`
     )
     .bind(...articleIds)
     .all<any>();
     
     articlesResult.results.forEach(a => {
       articleMap.set(a.id, {
         ...a,
         authors: JSON.parse(a.authors || '[]')
       });
     });
  }

  // 2. Fetch Tags for all notes
  const noteIds = notes.map(n => n.id!);
  // Again, IN clause
  const notePlaceholders = noteIds.map(() => '?').join(',');
  const tagsResult = await db.prepare(`
    SELECT nt.note_id, t.* 
    FROM note_tags nt
    JOIN tags t ON nt.tag_id = t.id
    WHERE nt.note_id IN (${notePlaceholders})
  `)
  .bind(...noteIds)
  .all<{ note_id: number } & Tag>();

  const tagsByNote = new Map<number, Tag[]>();
  tagsResult.results.forEach(row => {
    if (!tagsByNote.has(row.note_id)) {
      tagsByNote.set(row.note_id, []);
    }
    // Remove note_id from tag object if desired, but it's fine
    tagsByNote.get(row.note_id)!.push(row);
  });

  return notes.map(note => {
    const article = articleMap.get(note.article_id);

    return {
      ...note,
      article: {
        id: article?.id || 0,
        title: article?.title || '',
        authors: article?.authors || [],
        year: article?.year,
      },
      tags: tagsByNote.get(note.id!) || []
    };
  });
}

// Helper: Build tag tree with notes
function buildTagTree(tags: Tag[], notes: NoteWithArticle[]): TagTreeNode[] {
  if (tags.length === 0) return [];

  const tagMap = new Map(tags.map(t => [t.id!, t]));
  const notesByTag = new Map<number, NoteWithArticle[]>();

  // Group notes by tag
  for (const note of notes) {
    if (note.tags) {
      for (const tag of note.tags) {
        if (!notesByTag.has(tag.id!)) {
          notesByTag.set(tag.id!, []);
        }
        notesByTag.get(tag.id!)!.push(note);
      }
    }
  }

  // Build tree structure
  const rootNodes: TagTreeNode[] = [];
  const nodeMap = new Map<number, TagTreeNode>();

  // Create nodes for all tags
  for (const tag of tags) {
    const node: TagTreeNode = {
      tag: {
        id: tag.id!,
        name: tag.name,
        depth: tag.depth,
      },
      notes: notesByTag.get(tag.id!) || [],
      children: [],
    };

    nodeMap.set(tag.id!, node);
  }

  // Build parent-child relationships using nested set model
  for (const tag of tags) {
    const node = nodeMap.get(tag.id!);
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
        const parentNode = nodeMap.get(parent.id!);
        if (parentNode) {
          parentNode.children.push(node);
        }
      }
    }
  }

  return rootNodes;
}
