// Settings Routes

import { Hono } from 'hono';
import { AppHonoContext } from '../types';
import { Settings, AIConfigRequest } from '../models/types';
import { getUserId } from '../middleware/auth';

export function createSettingsRoutes() {
  const app = new Hono<AppHonoContext>();

  // GET /api/settings - Get all settings
  app.get('/', async c => {
    try {
      const db = c.env.DB;
      const user_id = getUserId(c);
      
      const settingsResult = await db.prepare(
        'SELECT * FROM settings WHERE user_id = ?'
      )
      .bind(user_id)
      .all<any>();

      const settingsMap: Record<string, any> = {};
      for (const setting of settingsResult.results) {
        try {
          settingsMap[setting.key] = JSON.parse(setting.value);
        } catch (e) {
          settingsMap[setting.key] = setting.value;
        }
      }

      return c.json({ settings: settingsMap });
    } catch (error) {
      console.error('Error fetching settings:', error);
      return c.json({ error: 'Failed to fetch settings' }, 500);
    }
  });

  // PUT /api/settings/ai - Update AI configuration
  app.put('/ai', async c => {
    try {
      const db = c.env.DB;
      const user_id = getUserId(c);
      const body = await c.req.json<AIConfigRequest>();

      if (!body.base_url || !body.api_key || !body.model) {
        return c.json(
          {
            error: 'base_url, api_key, and model are required',
          },
          400
        );
      }

      const value = JSON.stringify({
        base_url: body.base_url,
        api_key: body.api_key,
        model: body.model,
      });

      // UPSERT using ON CONFLICT
      // Requires UNIQUE(user_id, key) constraint in schema
      await db.prepare(`
        INSERT INTO settings (user_id, key, value)
        VALUES (?, 'ai_config', ?)
        ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value
      `)
      .bind(user_id, value)
      .run();

      return c.json({
        success: true,
        config: {
          base_url: body.base_url,
          api_key: '***', // Hide API key in response
          model: body.model,
        },
      });
    } catch (error) {
      console.error('Error updating AI settings:', error);
      return c.json({ error: 'Failed to update AI settings' }, 500);
    }
  });

  return app;
}
