// Cloudflare Worker Entry Point

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { MongoDBClient } from './db';
import { createProjectRoutes } from './routes/projects';
import { createTagRoutes } from './routes/tags';
import { createArticleRoutes } from './routes/articles';
import { createNoteRoutes } from './routes/notes';
import { createWritingRoutes } from './routes/writing';
import { createAIRoutes } from './routes/ai';
import { createSettingsRoutes } from './routes/settings';

// Environment variables interface
export interface Env {
  MONGODB_DATA_API_URL: string;
  MONGODB_API_KEY: string;
  MONGODB_DATA_SOURCE: string;
  MONGODB_DATABASE: string;
  // AI Configuration
  OPENAI_BASE_URL?: string;
  OPENAI_API_KEY: string;
  OPENAI_MODEL?: string;
  AI_ACCESS_PASSWORD: string;
}

const app = new Hono<{ Bindings: Env }>();

// CORS middleware
app.use(
  '/*',
  cors({
    origin: '*', // In production, restrict this to your frontend domain
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'X-AI-Token'],
  })
);

// Health check
app.get('/', c => {
  return c.json({
    name: 'LitFlow API',
    version: '1.0.0',
    status: 'healthy',
  });
});

// Middleware to attach DB client to context
app.use('*', async (c, next) => {
  const db = new MongoDBClient({
    apiUrl: c.env.MONGODB_DATA_API_URL,
    apiKey: c.env.MONGODB_API_KEY,
    dataSource: c.env.MONGODB_DATA_SOURCE,
    database: c.env.MONGODB_DATABASE,
  });

  c.set('db', db);
  await next();
});

// Initialize routes
app.route('/api/projects', createProjectRoutes());
app.route('/api/projects', createTagRoutes());
app.route('/api/projects', createArticleRoutes());
app.route('/api/projects', createNoteRoutes());
app.route('/api/projects', createWritingRoutes());
app.route('/api/ai', createAIRoutes());
app.route('/api/settings', createSettingsRoutes());

// Error handler
app.onError((err, c) => {
  console.error('Server error:', err);
  return c.json(
    {
      error: 'Internal server error',
      message: err.message,
    },
    500
  );
});

// 404 handler
app.notFound(c => {
  return c.json(
    {
      error: 'Not found',
      path: c.req.path,
    },
    404
  );
});

export default app;
