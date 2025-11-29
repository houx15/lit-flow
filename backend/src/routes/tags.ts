// Tag Routes

import { Hono } from 'hono';
import { getCurrentTimestamp } from '../db';
import { Tag, UpdateTagsRequest, UpdateTagsResponse, TagWarning } from '../models/types';
import {
  parseMarkdownToNestedSet,
  nestedSetToMarkdown,
  diffTags,
} from '../services/tagParser';
import { AppHonoContext } from '../types';
import { getUserId } from '../middleware/auth';

export function createTagRoutes() {
  const app = new Hono<AppHonoContext>();

  // GET /api/projects/:pid/tags - Get tag tree as markdown
  app.get('/:pid/tags', async c => {
    try {
      const db = c.env.DB;
      const projectId = Number(c.req.param('pid'));
      const user_id = getUserId(c);

      if (isNaN(projectId)) return c.json({ error: 'Invalid project ID' }, 400);

      const tags = await db.prepare(
        'SELECT * FROM tags WHERE project_id = ? AND user_id = ? ORDER BY lft ASC'
      )
      .bind(projectId, user_id)
      .all<Tag>();

      const markdown = nestedSetToMarkdown(tags.results);

      return c.json({ markdown });
    } catch (error) {
      console.error('Error fetching tags:', error);
      return c.json({ error: 'Failed to fetch tags' }, 500);
    }
  });

  // GET /api/projects/:pid/tags/list - Get tags list with IDs
  app.get('/:pid/tags/list', async c => {
    try {
      const db = c.env.DB;
      const projectId = Number(c.req.param('pid'));
      const user_id = getUserId(c);

      if (isNaN(projectId)) return c.json({ error: 'Invalid project ID' }, 400);

      const tags = await db.prepare(
        'SELECT * FROM tags WHERE project_id = ? AND user_id = ? ORDER BY lft ASC'
      )
      .bind(projectId, user_id)
      .all<Tag>();

      return c.json({ tags: tags.results });
    } catch (error) {
      console.error('Error fetching tags list:', error);
      return c.json({ error: 'Failed to fetch tags list' }, 500);
    }
  });

  // PUT /api/projects/:pid/tags - Update entire tag tree
  app.put('/:pid/tags', async c => {
    try {
      const db = c.env.DB;
      const projectId = Number(c.req.param('pid'));
      const user_id = getUserId(c);
      const body = await c.req.json<UpdateTagsRequest>();

      if (isNaN(projectId)) return c.json({ error: 'Invalid project ID' }, 400);

      // 1. Parse new tag structure
      const newTagsData = parseMarkdownToNestedSet(body.markdown);

      // 2. Get existing tags
      const oldTagsResult = await db.prepare(
        'SELECT * FROM tags WHERE project_id = ? AND user_id = ?'
      )
      .bind(projectId, user_id)
      .all<Tag>();
      const oldTags = oldTagsResult.results;

      // 3. Get existing note associations (Note ID -> Tag Name) to preserve them
      // We join note_tags with tags to get the tag name
      const noteAssociationsResult = await db.prepare(`
        SELECT nt.note_id, t.name as tag_name 
        FROM note_tags nt
        JOIN tags t ON nt.tag_id = t.id
        WHERE t.project_id = ? AND t.user_id = ?
      `)
      .bind(projectId, user_id)
      .all<{ note_id: number, tag_name: string }>();
      
      const noteAssociations = noteAssociationsResult.results;

      // 4. Detect changes for warnings
      const diff = diffTags(oldTags, newTagsData);
      const warnings: TagWarning[] = [];

      // Handle deleted tags - generate warnings
      if (diff.deleted.length > 0) {
        for (const tagName of diff.deleted) {
          // Count notes that had this tag
          const affectedCount = noteAssociations.filter(a => a.tag_name === tagName).length;

          if (affectedCount > 0) {
            warnings.push({
              tag: tagName,
              note_count: affectedCount,
              message: `该标签已删除，${affectedCount}条笔记将变为未分类`,
            });
          }
        }
      }

      // 5. Delete all old tags (cascades to note_tags)
      await db.prepare('DELETE FROM tags WHERE project_id = ? AND user_id = ?')
        .bind(projectId, user_id)
        .run();

      // 6. Insert new tags and track their new IDs
      const now = getCurrentTimestamp();
      const tagNameIdMap = new Map<string, number>();

      // Prepare insert statement
      const insertStmt = db.prepare(`
        INSERT INTO tags (user_id, project_id, name, lft, rgt, depth, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        RETURNING id
      `);

      // Execute inserts sequentially to get IDs reliably
      for (const tag of newTagsData) {
        const result = await insertStmt
          .bind(user_id, projectId, tag.name, tag.lft, tag.rgt, tag.depth, now)
          .first<{ id: number }>();
        
        if (result) {
          tagNameIdMap.set(tag.name, result.id);
        }
      }

      // 7. Reconnect notes to tags (for unchanged/kept tags)
      const reconnectStmt = db.prepare(`
        INSERT INTO note_tags (note_id, tag_id) VALUES (?, ?)
      `);
      
      const batchedReconnects: Promise<any>[] = [];

      for (const assoc of noteAssociations) {
        const newTagId = tagNameIdMap.get(assoc.tag_name);
        if (newTagId) {
          // Tag still exists (or was re-added), reconnect it
          batchedReconnects.push(reconnectStmt.bind(assoc.note_id, newTagId).run());
        }
      }

      if (batchedReconnects.length > 0) {
        await Promise.all(batchedReconnects);
      }

      const response: UpdateTagsResponse = {
        success: true,
        warnings,
      };

      return c.json(response);
    } catch (error) {
      console.error('Error updating tags:', error);
      return c.json({ error: 'Failed to update tags' }, 500);
    }
  });

  return app;
}
