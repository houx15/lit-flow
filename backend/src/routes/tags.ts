// Tag Routes

import { Hono } from 'hono';
import { generateId, getCurrentTimestamp } from '../db';
import { Tag, Note, UpdateTagsRequest, UpdateTagsResponse, TagWarning } from '../models/types';
import {
  parseMarkdownToNestedSet,
  nestedSetToMarkdown,
  diffTags,
} from '../services/tagParser';
import { AppContext } from '../types';

export function createTagRoutes() {
  const app = new Hono<AppContext>();

  // GET /api/projects/:pid/tags - Get tag tree as markdown
  app.get('/:pid/tags', async c => {
    try {
      const db = c.get('db');
      const projectId = c.req.param('pid');

      const tags = await db.find<Tag>('tags', {
        filter: { project_id: projectId },
        sort: { lft: 1 },
      });

      const markdown = nestedSetToMarkdown(tags);

      return c.json({ markdown });
    } catch (error) {
      console.error('Error fetching tags:', error);
      return c.json({ error: 'Failed to fetch tags' }, 500);
    }
  });

  // GET /api/projects/:pid/tags/list - Get tags list with IDs
  app.get('/:pid/tags/list', async c => {
    try {
      const db = c.get('db');
      const projectId = c.req.param('pid');

      const tags = await db.find<Tag>('tags', {
        filter: { project_id: projectId },
        sort: { lft: 1 },
      });

      return c.json({ tags });
    } catch (error) {
      console.error('Error fetching tags list:', error);
      return c.json({ error: 'Failed to fetch tags list' }, 500);
    }
  });

  // PUT /api/projects/:pid/tags - Update entire tag tree
  app.put('/:pid/tags', async c => {
    try {
      const db = c.get('db');
      const projectId = c.req.param('pid');
      const body = await c.req.json<UpdateTagsRequest>();

      // Parse new tag structure
      const newTags = parseMarkdownToNestedSet(body.markdown);

      // Get existing tags
      const oldTags = await db.find<Tag>('tags', {
        filter: { project_id: projectId },
      });

      // Detect changes
      const diff = diffTags(oldTags, newTags);
      const warnings: TagWarning[] = [];

      // Handle deleted tags - remove them from notes
      if (diff.deleted.length > 0) {
        const deletedTagIds = oldTags
          .filter(t => diff.deleted.includes(t.name))
          .map(t => t._id!);

        // Count notes affected by each deleted tag
        for (const tagName of diff.deleted) {
          const tagId = oldTags.find(t => t.name === tagName)?._id;
          if (!tagId) continue;

          const affectedNotes = await db.find<Note>('notes', {
            filter: { project_id: projectId, tag_ids: tagId },
          });

          if (affectedNotes.length > 0) {
            warnings.push({
              tag: tagName,
              note_count: affectedNotes.length,
              message: `该标签已删除，${affectedNotes.length}条笔记将变为未分类`,
            });

            // Remove tag_id from all affected notes
            for (const note of affectedNotes) {
              const newTagIds = note.tag_ids.filter(id => id !== tagId);
              await db.updateOne('notes', {
                filter: { _id: note._id },
                update: { $set: { tag_ids: newTagIds, updated_at: getCurrentTimestamp() } },
              });
            }
          }
        }
      }

      // Delete all old tags
      await db.deleteMany('tags', { project_id: projectId });

      // Insert new tags
      const now = getCurrentTimestamp();
      const tagsToInsert: Tag[] = newTags.map(tag => ({
        _id: generateId(),
        project_id: projectId,
        name: tag.name,
        lft: tag.lft,
        rgt: tag.rgt,
        depth: tag.depth,
        created_at: now,
      }));

      if (tagsToInsert.length > 0) {
        await db.insertMany('tags', tagsToInsert);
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
