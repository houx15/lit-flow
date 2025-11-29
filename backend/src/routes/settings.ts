// Settings Routes

import { Hono } from 'hono';
import { AppContext } from '../types';
import { generateId } from '../db';
import { Settings, AIConfigRequest } from '../models/types';

export function createSettingsRoutes() {
  const app = new Hono<AppContext>();

  // GET /api/settings - Get all settings
  app.get('/', async c => {
    try {
      const db = c.get('db');
      const settings = await db.find<Settings>('settings', {});

      const settingsMap: Record<string, any> = {};
      for (const setting of settings) {
        settingsMap[setting.key] = setting.value;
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
      const db = c.get('db');
      const body = await c.req.json<AIConfigRequest>();

      if (!body.base_url || !body.api_key || !body.model) {
        return c.json(
          {
            error: 'base_url, api_key, and model are required',
          },
          400
        );
      }

      const existing = await db.findOne<Settings>('settings', { key: 'ai_config' });

      if (existing) {
        // Update existing
        await db.updateOne('settings', {
          filter: { key: 'ai_config' },
          update: {
            $set: {
              value: {
                base_url: body.base_url,
                api_key: body.api_key,
                model: body.model,
              },
            },
          },
        });
      } else {
        // Create new
        const setting: Settings = {
          _id: generateId(),
          key: 'ai_config',
          value: {
            base_url: body.base_url,
            api_key: body.api_key,
            model: body.model,
          },
        };

        await db.insertOne('settings', setting);
      }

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
