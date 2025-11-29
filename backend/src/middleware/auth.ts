// Authentication Middleware for Cloudflare Workers

import { Next } from 'hono';
import { verifyToken } from '../utils/jwt';
import { AppHonoContext } from '../types';

/**
 * Authentication middleware
 * Validates JWT token and adds user_id to context
 */
export async function authMiddleware(c: AppHonoContext, next: Next) {
  const authHeader = c.req.header('Authorization');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'Unauthorized: No token provided' }, 401);
  }

  const token = authHeader.substring(7); // Remove 'Bearer ' prefix
  const secret = c.env.JWT_SECRET;

  if (!secret) {
    console.error('JWT_SECRET not configured');
    return c.json({ error: 'Server configuration error' }, 500);
  }

  const payload = await verifyToken(token, secret);

  if (!payload) {
    return c.json({ error: 'Unauthorized: Invalid or expired token' }, 401);
  }

  // Add user_id to context for use in route handlers
  c.set('user_id', payload.user_id); // payload.user_id is string

  await next();
}

/**
 * Get user_id from context (set by auth middleware)
 */
export function getUserId(c: AppHonoContext): string {
  const user_id = c.get('user_id');
  if (!user_id) {
    throw new Error('User ID not found in context. Auth middleware may not be applied.');
  }
  return user_id;
}
