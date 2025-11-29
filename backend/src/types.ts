// Hono context types

import { Context } from 'hono';
import { MongoDBClient } from './db';

export interface AppContext {
  Variables: {
    db: MongoDBClient;
  };
}

export type AppHonoContext = Context<AppContext>;
