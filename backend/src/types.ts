// Hono context types

import { Context } from 'hono';
// import { D1Database } from '@cloudflare/workers-types'; // Implicitly available

export interface AppContext {
  Bindings: {
    DB: D1Database;
    OPENAI_API_KEY: string;
  };
  Variables: {
    // Add any custom variables here if needed
  };
}

export type AppHonoContext = Context<AppContext>;
