// Writing Routes

import { Hono } from 'hono';
import { AppHonoContext } from '../types';
import { getCurrentTimestamp } from '../db';
import { Writing, UpdateWritingRequest } from '../models/types';
import { getUserId } from '../middleware/auth';

export function createWritingRoutes() {
  const app = new Hono<AppHonoContext>();

  // GET /api/projects/:pid/writing - Get writing content
  app.get('/:pid/writing', async c => {
    try {
      const db = c.env.DB;
      const projectId = Number(c.req.param('pid'));
      const user_id = getUserId(c);

      if (isNaN(projectId)) return c.json({ error: 'Invalid project ID' }, 400);

      const writing = await db.prepare(
        'SELECT * FROM writings WHERE project_id = ? AND user_id = ?'
      )
      .bind(projectId, user_id)
      .first<Writing>();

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
      const db = c.env.DB;
      const projectId = Number(c.req.param('pid'));
      const user_id = getUserId(c);
      const body = await c.req.json<UpdateWritingRequest>();

      if (isNaN(projectId)) return c.json({ error: 'Invalid project ID' }, 400);

      const existing = await db.prepare(
        'SELECT id FROM writings WHERE project_id = ? AND user_id = ?'
      )
      .bind(projectId, user_id)
      .first();

      const now = getCurrentTimestamp();
      let updated: Writing | null = null;

      if (existing) {
        // Update existing writing
        updated = await db.prepare(`
          UPDATE writings 
          SET content = ?, updated_at = ? 
          WHERE project_id = ? AND user_id = ?
          RETURNING *
        `)
        .bind(body.content, now, projectId, user_id)
        .first<Writing>();
      } else {
        // Create new writing
        updated = await db.prepare(`
          INSERT INTO writings (project_id, user_id, content, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?)
          RETURNING *
        `)
        .bind(projectId, user_id, body.content, now, now)
        .first<Writing>();
      }

      return c.json({ writing: updated });
    } catch (error) {
      console.error('Error saving writing:', error);
      return c.json({ error: 'Failed to save writing' }, 500);
    }
  });

  return app;
}
