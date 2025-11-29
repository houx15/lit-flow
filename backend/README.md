# LitFlow Backend

Backend API for LitFlow literature review system, built with **Cloudflare Workers** and **Hono**.

## Architecture

- **Framework**: Hono (lightweight web framework for Cloudflare Workers)
- **Database**: **Cloudflare D1** (SQLite-based SQL database)
- **Deployment**: Cloudflare Workers
- **Language**: TypeScript
- **Authentication**: Multi-user (PBKDF2 password hashing + JWT)

## Project Structure

```
backend/
├── src/
│   ├── index.ts              # Main entry point
│   ├── types.ts              # Hono context types
│   ├── middleware/
│   │   └── auth.ts           # JWT Authentication middleware
│   ├── models/
│   │   └── types.ts          # TypeScript Interfaces
│   ├── routes/               # API route handlers
│   │   ├── auth.ts           # Login/Register
│   │   ├── projects.ts       # Project management
│   │   ├── tags.ts           # Tag tree management
│   │   ├── articles.ts       # Article & Note creation
│   │   ├── notes.ts          # Note querying & organization
│   │   ├── writing.ts        # Writing editor storage
│   │   ├── ai.ts             # AI services (Polish/Compose)
│   │   └── settings.ts       # User settings
│   ├── services/             # Business logic
│   │   ├── tagParser.ts      # Markdown <-> Tree parser (Nested Set)
│   │   ├── noteParser.ts     # Note text parser
│   │   ├── metadataFetcher.ts # Academic metadata fetcher
│   │   └── aiService.ts      # OpenAI/Gemini integration
│   └── utils/
│       ├── jwt.ts            # JWT generation/verification
│       ├── passwords.ts      # PBKDF2 password hashing
│       └── aiAuth.ts         # AI Access Token logic
├── schema.sql                # D1 Database Schema
├── wrangler.toml             # Cloudflare configuration
└── package.json
```

## Database Schema (D1)

The system uses a relational schema with the following key tables:

- **users**: Stores email and password hashes.
- **projects**: Root container for all data.
- **tags**: Hierarchical tags using the **Nested Set Model** (`lft`, `rgt`, `depth`).
- **articles**: Literature sources (PDFs, URLs).
- **notes**: Individual insights extracted from articles.
- **note_tags**: Many-to-many join table between notes and tags.
- **writings**: The draft document content.
- **settings**: User preferences (e.g., AI API keys).

All tables (except `users`) have a `user_id` foreign key and use `ON DELETE CASCADE` for strict data isolation.

## Setup & Development

### 1. Install Dependencies

```bash
npm install
```

### 2. Setup Cloudflare D1 (Local)

Initialize the local database with the schema:

```bash
npx wrangler d1 execute litflow-db --local --file=schema.sql
```

### 3. Run Development Server

```bash
npm run dev
```

The API will be available at `http://localhost:8787`.

### 4. Authentication

The system supports multi-user registration.
- **Register**: `POST /api/auth/register` `{ email, password }`
- **Login**: `POST /api/auth/login` `{ email, password }`

## API Endpoints Summary

| Resource | Method | Endpoint | Description |
|----------|--------|----------|-------------|
| **Auth** | POST | `/api/auth/register` | Create account |
| | POST | `/api/auth/login` | Get JWT token |
| **Projects** | GET | `/api/projects` | List projects |
| | POST | `/api/projects` | Create project |
| **Tags** | GET | `/api/projects/:pid/tags` | Get tag tree (Markdown) |
| | PUT | `/api/projects/:pid/tags` | Update tree (Wipe & Reconnect) |
| **Articles** | GET | `/api/projects/:pid/articles` | List articles & notes |
| | POST | `/api/projects/:pid/articles` | Add article & parse notes |
| **Notes** | GET | `/api/projects/:pid/notes/by-tags` | Get notes organized by tree |
| **AI** | POST | `/api/ai/polish` | Polish text |
| | POST | `/api/ai/compose` | Compose from tags |
| **Settings** | PUT | `/api/settings/ai` | Configure AI provider |

## Key Features Implementation

### Tag Management (Wipe & Reconnect)
The tag system uses a "Wipe and Reconnect" strategy to handle the text-based tree editor.
1. When the user saves the tag tree (Markdown), the backend parses the new hierarchy.
2. It detects deleted tags to warn the user.
3. It deletes **all** tags for the project.
4. It inserts the new tag structure.
5. It **reconnects** existing notes to the new tags based on tag names (preserving relationships).

### Note Parsing
Notes are parsed from raw text blocks:
```
This is a note content.
> Tag1, Tag2
---
Next note content.
> Tag3
```
The backend automatically creates new tags if they don't exist.

### AI Security
AI features can be password-protected. The API supports an `X-AI-Token` header validated against a daily rotating hash of the admin password.

## License

MIT