#!/bin/bash

# Update articles.ts
sed -i '' '1,8s/export function createArticleRoutes(db: MongoDBClient) {/import { AppContext } from '\''..\/types'\'';\n\nexport function createArticleRoutes() {\n  const app = new Hono<AppContext>();/' /Users/houyuxin/08Coding/lit-flow/backend/src/routes/articles.ts

# Update notes.ts  
sed -i '' 's/export function createNoteRoutes(db: MongoDBClient) {/export function createNoteRoutes() {\n  const app = new Hono<AppContext>();/' /Users/houyuxin/08Coding/lit-flow/backend/src/routes/notes.ts

# Update writing.ts
sed -i '' 's/export function createWritingRoutes(db: MongoDBClient) {/export function createWritingRoutes() {\n  const app = new Hono<AppContext>();/' /Users/houyuxin/08Coding/lit-flow/backend/src/routes/writing.ts

# Update ai.ts
sed -i '' 's/export function createAIRoutes(db: MongoDBClient) {/export function createAIRoutes() {\n  const app = new Hono<AppContext>();/' /Users/houyuxin/08Coding/lit-flow/backend/src/routes/ai.ts

# Update settings.ts
sed -i '' 's/export function createSettingsRoutes(db: MongoDBClient) {/export function createSettingsRoutes() {\n  const app = new Hono<AppContext>();/' /Users/houyuxin/08Coding/lit-flow/backend/src/routes/settings.ts

