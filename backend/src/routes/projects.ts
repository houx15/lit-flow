// Project Routes

import { Hono } from 'hono';
import { generateId, getCurrentTimestamp } from '../db';
import { Project, CreateProjectRequest, UpdateProjectRequest } from '../models/types';
import { AppContext } from '../types';

export function createProjectRoutes() {
  const app = new Hono<AppContext>();

  // GET /api/projects - List all projects
  app.get('/', async c => {
    try {
      const db = c.get('db');
      const projects = await db.find<Project>('projects', {
        sort: { created_at: -1 },
      });

      return c.json({ projects });
    } catch (error) {
      console.error('Error fetching projects:', error);
      return c.json({ error: 'Failed to fetch projects' }, 500);
    }
  });

  // POST /api/projects - Create new project
  app.post('/', async c => {
    try {
      const db = c.get('db');
      const body = await c.req.json<CreateProjectRequest>();

      if (!body.name || !body.name.trim()) {
        return c.json({ error: 'Project name is required' }, 400);
      }

      const now = getCurrentTimestamp();
      const project: Project = {
        _id: generateId(),
        name: body.name.trim(),
        description: body.description || '',
        created_at: now,
        updated_at: now,
      };

      await db.insertOne('projects', project);

      return c.json({ project }, 201);
    } catch (error) {
      console.error('Error creating project:', error);
      return c.json({ error: 'Failed to create project' }, 500);
    }
  });

  // GET /api/projects/:id - Get project details
  app.get('/:id', async c => {
    try {
      const db = c.get('db');
      const id = c.req.param('id');

      const project = await db.findOne<Project>('projects', { _id: id });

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
      const db = c.get('db');
      const id = c.req.param('id');
      const body = await c.req.json<UpdateProjectRequest>();

      const project = await db.findOne<Project>('projects', { _id: id });

      if (!project) {
        return c.json({ error: 'Project not found' }, 404);
      }

      const update: any = {
        updated_at: getCurrentTimestamp(),
      };

      if (body.name !== undefined) {
        if (!body.name.trim()) {
          return c.json({ error: 'Project name cannot be empty' }, 400);
        }
        update.name = body.name.trim();
      }

      if (body.description !== undefined) {
        update.description = body.description;
      }

      await db.updateOne('projects', {
        filter: { _id: id },
        update: { $set: update },
      });

      const updated = await db.findOne<Project>('projects', { _id: id });

      return c.json({ project: updated });
    } catch (error) {
      console.error('Error updating project:', error);
      return c.json({ error: 'Failed to update project' }, 500);
    }
  });

  // DELETE /api/projects/:id - Delete project
  app.delete('/:id', async c => {
    try {
      const db = c.get('db');
      const id = c.req.param('id');

      const project = await db.findOne<Project>('projects', { _id: id });

      if (!project) {
        return c.json({ error: 'Project not found' }, 404);
      }

      // Delete project and all related data
      await Promise.all([
        db.deleteOne('projects', { _id: id }),
        db.deleteMany('tags', { project_id: id }),
        db.deleteMany('articles', { project_id: id }),
        db.deleteMany('notes', { project_id: id }),
        db.deleteMany('writings', { project_id: id }),
      ]);

      return c.json({ success: true });
    } catch (error) {
      console.error('Error deleting project:', error);
      return c.json({ error: 'Failed to delete project' }, 500);
    }
  });

  return app;
}
