// Authentication Routes

import { Hono } from 'hono';
import { generateToken, verifyToken } from '../utils/jwt';
import { hashPassword, verifyPassword } from '../utils/passwords';
import { AppHonoContext } from '../types';

const router = new Hono<AppHonoContext>();

/**
 * Register endpoint
 * POST /api/auth/register
 * Body: { email, password }
 */
router.post('/register', async (c) => {
  try {
    const { email, password } = await c.req.json();

    if (!email || !password) {
      return c.json({ error: 'Email and password are required' }, 400);
    }

    if (password.length < 6) {
      return c.json({ error: 'Password must be at least 6 characters' }, 400);
    }

    const db = c.env.DB;

    // Check if user exists
    const existingUser = await db.prepare('SELECT id FROM users WHERE email = ?')
      .bind(email)
      .first();

    if (existingUser) {
      return c.json({ error: 'Email already registered' }, 400);
    }

    // Hash password
    const hashedPassword = await hashPassword(password);

    // Create user
    const result = await db.prepare(
      'INSERT INTO users (email, password_hash) VALUES (?, ?) RETURNING id, email'
    )
    .bind(email, hashedPassword)
    .first<{ id: number, email: string }>();

    if (!result) {
      return c.json({ error: 'Failed to create user' }, 500);
    }

    // Generate JWT token
    const token = await generateToken(result.id.toString(), c.env.JWT_SECRET);

    return c.json({
      success: true,
      token,
      user_id: result.id.toString(),
      email: result.email
    }, 201);

  } catch (error) {
    console.error('Register error:', error);
    return c.json({ error: 'Registration failed' }, 500);
  }
});

/**
 * Login endpoint
 * POST /api/auth/login
 * Body: { email, password }
 */
router.post('/login', async (c) => {
  try {
    const { email, password } = await c.req.json();

    if (!email || !password) {
      return c.json({ error: 'Email and password are required' }, 400);
    }

    const db = c.env.DB;

    // Find user
    const user = await db.prepare('SELECT * FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: number, email: string, password_hash: string }>();

    if (!user) {
      return c.json({ error: 'Invalid email or password' }, 401);
    }

    // Verify password
    const isValid = await verifyPassword(password, user.password_hash);

    if (!isValid) {
      return c.json({ error: 'Invalid email or password' }, 401);
    }

    // Generate JWT token
    const token = await generateToken(user.id.toString(), c.env.JWT_SECRET);

    return c.json({
      success: true,
      token,
      user_id: user.id.toString(),
      email: user.email
    });

  } catch (error) {
    console.error('Login error:', error);
    return c.json({ error: 'Login failed' }, 500);
  }
});

/**
 * Verify token endpoint
 * POST /api/auth/verify
 * Headers: Authorization: Bearer <token>
 */
router.post('/verify', async (c) => {
  try {
    const authHeader = c.req.header('Authorization');

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ valid: false, error: 'No token provided' }, 401);
    }

    const token = authHeader.substring(7);
    const JWT_SECRET = c.env.JWT_SECRET;

    if (!JWT_SECRET) {
      return c.json({ valid: false, error: 'Server configuration error' }, 500);
    }

    const payload = await verifyToken(token, JWT_SECRET);

    if (!payload) {
      return c.json({ valid: false, error: 'Invalid or expired token' }, 401);
    }

    return c.json({
      valid: true,
      user_id: payload.user_id,
      exp: payload.exp
    });
  } catch (error) {
    console.error('Verify error:', error);
    return c.json({ valid: false, error: 'Verification failed' }, 500);
  }
});

/**
 * Logout endpoint (client-side only - removes token)
 * POST /api/auth/logout
 */
router.post('/logout', async (c) => {
  // JWT is stateless, logout happens client-side by removing token
  return c.json({ success: true, message: 'Logged out successfully' });
});

export function createAuthRoutes() {
  return router;
}

export default router;
