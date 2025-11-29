// Project Routes

import { Hono } from 'hono';
import { getCurrentTimestamp } from '../db';
import { Project, CreateProjectRequest, UpdateProjectRequest } from '../models/types';
import { AppHonoContext } from '../types';
import { getUserId } from '../middleware/auth';

export function createProjectRoutes() {
  const app = new Hono<AppHonoContext>();

  // GET /api/projects - List all projects
  app.get('/', async c => {
    try {
      const db = c.env.DB;
      const user_id = getUserId(c);

      const result = await db.prepare(
        'SELECT * FROM projects WHERE user_id = ? ORDER BY created_at DESC'
      )
      .bind(user_id)
      .all<Project>();

      return c.json({ projects: result.results });
    } catch (error) {
      console.error('Error fetching projects:', error);
      return c.json({ error: 'Failed to fetch projects' }, 500);
    }
  });

  // POST /api/projects - Create new project
  app.post('/', async c => {
    try {
      const db = c.env.DB;
      const user_id = getUserId(c);
      const body = await c.req.json<CreateProjectRequest>();

      if (!body.name || !body.name.trim()) {
        return c.json({ error: 'Project name is required' }, 400);
      }

      const now = getCurrentTimestamp();
      
      const result = await db.prepare(
        'INSERT INTO projects (user_id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?) RETURNING *'
      )
      .bind(user_id, body.name.trim(), body.description || '', now, now)
      .first<Project>();

      if (!result) {
        throw new Error('Failed to create project');
      }

      return c.json({ project: result }, 201);
    } catch (error) {
      console.error('Error creating project:', error);
      return c.json({ error: 'Failed to create project' }, 500);
    }
  });

  // GET /api/projects/:id - Get project details
  app.get('/:id', async c => {
    try {
      const db = c.env.DB;
      const user_id = getUserId(c);
      const id = Number(c.req.param('id'));

      if (isNaN(id)) {
        return c.json({ error: 'Invalid project ID' }, 400);
      }

      const project = await db.prepare(
        'SELECT * FROM projects WHERE id = ? AND user_id = ?'
      )
      .bind(id, user_id)
      .first<Project>();

      if (!project) {
        return c.json({ error: 'Project not found' }, 404);
      }

      return c.json({ project });
    } catch (error) {
      console.error('Error fetching project:', error);
      return c.json({ error: 'Failed to fetch project' }, 500);
    }
  });

  // PUT /api/projects/:id - Update project
  app.put('/:id', async c => {
    try {
      const db = c.env.DB;
      const user_id = getUserId(c);
      const id = Number(c.req.param('id'));
      const body = await c.req.json<UpdateProjectRequest>();

      if (isNaN(id)) {
        return c.json({ error: 'Invalid project ID' }, 400);
      }

      // Check existence first
      const existing = await db.prepare(
        'SELECT id FROM projects WHERE id = ? AND user_id = ?'
      )
      .bind(id, user_id)
      .first();

      if (!existing) {
        return c.json({ error: 'Project not found' }, 404);
      }

      let query = 'UPDATE projects SET updated_at = ?';
      const params: any[] = [getCurrentTimestamp()];

      if (body.name !== undefined) {
        if (!body.name.trim()) {
          return c.json({ error: 'Project name cannot be empty' }, 400);
        }
        query += ', name = ?';
        params.push(body.name.trim());
      }

      if (body.description !== undefined) {
        query += ', description = ?';
        params.push(body.description);
      }

      query += ' WHERE id = ? AND user_id = ? RETURNING *';
      params.push(id, user_id);

      const updated = await db.prepare(query)
        .bind(...params)
        .first<Project>();

      return c.json({ project: updated });
    } catch (error) {
      console.error('Error updating project:', error);
      return c.json({ error: 'Failed to update project' }, 500);
    }
  });

  // DELETE /api/projects/:id - Delete project
  app.delete('/:id', async c => {
    try {
      const db = c.env.DB;
      const user_id = getUserId(c);
      const id = Number(c.req.param('id'));

      if (isNaN(id)) {
        return c.json({ error: 'Invalid project ID' }, 400);
      }

      const result = await db.prepare(
        'DELETE FROM projects WHERE id = ? AND user_id = ?'
      )
      .bind(id, user_id)
      .run();

      if (result.meta.changes === 0) {
        return c.json({ error: 'Project not found' }, 404);
      }

      // Related data is deleted automatically via ON DELETE CASCADE

      return c.json({ success: true });
    } catch (error) {
      console.error('Error deleting project:', error);
      return c.json({ error: 'Failed to delete project' }, 500);
    }
  });

  return app;
}
