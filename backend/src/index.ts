// Cloudflare Worker Entry Point

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { createProjectRoutes } from './routes/projects';
import { createTagRoutes } from './routes/tags';
import { createProjectArticleRoutes, createGlobalArticleRoutes } from './routes/articles';
import { createNoteRoutes } from './routes/notes';
import { createWritingRoutes } from './routes/writing';
import { createAIRoutes } from './routes/ai';
import { createSettingsRoutes } from './routes/settings';
import { createAuthRoutes } from './routes/auth';
import { authMiddleware } from './middleware/auth';
import { AppHonoContext } from './types';

// Environment variables interface
export interface Env {
  DB: D1Database;
  // AI Configuration
  OPENAI_BASE_URL?: string;
  OPENAI_API_KEY: string;
  OPENAI_MODEL?: string;
  AI_ACCESS_PASSWORD: string;
  // Authentication
  JWT_SECRET: string;
  AUTH_PASSWORD_HASH: string;
  AUTH_USER_ID: string;
}

const app = new Hono<AppHonoContext>();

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

// Initialize auth routes (public, no authentication required)
app.route('/api/auth', createAuthRoutes());

// Apply authentication middleware to all other API routes
app.use('/api/*', authMiddleware);

// Initialize protected routes
app.route('/api/projects', createProjectRoutes());
app.route('/api/projects', createTagRoutes());
app.route('/api/projects', createProjectArticleRoutes());
app.route('/api/articles', createGlobalArticleRoutes());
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
