// Writing Routes

import { Hono } from 'hono';
import { AppContext } from '../types';
import { generateId, getCurrentTimestamp } from '../db';
import { Writing, UpdateWritingRequest } from '../models/types';

export function createWritingRoutes() {
  const app = new Hono<AppContext>();

  // GET /api/projects/:pid/writing - Get writing content
  app.get('/:pid/writing', async c => {
    try {
      const db = c.get('db');
      const projectId = c.req.param('pid');

      const writing = await db.findOne<Writing>('writings', { project_id: projectId });

      if (!writing) {
        // Return null if not found
        return c.json({ writing: null });
      }

      return c.json({ writing });
    } catch (error) {
      console.error('Error fetching writing:', error);
      return c.json({ error: 'Failed to fetch writing' }, 500);
    }
  });

  // PUT /api/projects/:pid/writing - Save writing content
  app.put('/:pid/writing', async c => {
    try {
      const db = c.get('db');
      const projectId = c.req.param('pid');
      const body = await c.req.json<UpdateWritingRequest>();

      const existing = await db.findOne<Writing>('writings', { project_id: projectId });

      const now = getCurrentTimestamp();

      if (existing) {
        // Update existing writing
        await db.updateOne('writings', {
          filter: { project_id: projectId },
          update: {
            $set: {
              content: body.content,
              updated_at: now,
            },
          },
        });

        const updated = await db.findOne<Writing>('writings', { project_id: projectId });
        return c.json({ writing: updated });
      } else {
        // Create new writing
        const writing: Writing = {
          _id: generateId(),
          project_id: projectId,
          content: body.content,
          created_at: now,
          updated_at: now,
        };

        await db.insertOne('writings', writing);
        return c.json({ writing });
      }
    } catch (error) {
      console.error('Error saving writing:', error);
      return c.json({ error: 'Failed to save writing' }, 500);
    }
  });

  return app;
}
