# LitFlow Backend

Backend API for LitFlow literature review system, built with Cloudflare Workers and Hono framework.

## Architecture

- **Framework**: Hono (lightweight web framework for Cloudflare Workers)
- **Database**: MongoDB Atlas (accessed via MongoDB Data API)
- **Deployment**: Cloudflare Workers
- **Language**: TypeScript

## Project Structure

```
backend/
├── src/
│   ├── index.ts              # Main entry point
│   ├── db.ts                 # MongoDB Data API client
│   ├── types.ts              # Hono context types
│   ├── models/
│   │   └── types.ts          # Data models and interfaces
│   ├── routes/               # API route handlers
│   │   ├── projects.ts
│   │   ├── tags.ts
│   │   ├── articles.ts
│   │   ├── notes.ts
│   │   ├── writing.ts
│   │   ├── ai.ts
│   │   └── settings.ts
│   └── services/             # Business logic
│       ├── tagParser.ts      # Tag tree & Nested Set parser
│       ├── noteParser.ts     # Note text parser
│       ├── metadataFetcher.ts # Article metadata fetcher
│       └── aiService.ts      # OpenAI API integration
├── package.json
├── tsconfig.json
└── wrangler.toml             # Cloudflare configuration
```

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure MongoDB Atlas

1. Create a MongoDB Atlas account and cluster
2. Enable the MongoDB Data API:
   - Go to Data API in Atlas dashboard
   - Create an API key
   - Note the Data API URL

### 3. Set Environment Variables

Create a `.dev.vars` file in the backend directory:

```env
MONGODB_DATA_API_URL=https://data.mongodb-api.com/app/YOUR-APP-ID/endpoint/data/v1
MONGODB_API_KEY=your-api-key-here
MONGODB_DATA_SOURCE=Cluster0
MONGODB_DATABASE=litflow
```

For production, use Cloudflare Workers secrets:

```bash
wrangler secret put MONGODB_DATA_API_URL
wrangler secret put MONGODB_API_KEY
wrangler secret put MONGODB_DATA_SOURCE
wrangler secret put MONGODB_DATABASE
```

### 4. Database Indexes

Create the following indexes in MongoDB Atlas for optimal performance:

**tags collection:**
```javascript
{ project_id: 1, lft: 1 }
{ project_id: 1, name: 1 }
```

**articles collection:**
```javascript
{ project_id: 1, created_at: -1 }
```

**notes collection:**
```javascript
{ article_id: 1, order: 1 }
{ tag_ids: 1 }
{ project_id: 1, tag_ids: 1 }
```

**writings collection:**
```javascript
{ project_id: 1 }
```

**settings collection:**
```javascript
{ key: 1 }
```

## Development

Start the development server:

```bash
npm run dev
```

The API will be available at `http://localhost:8787`

## Testing

Run tests:

```bash
npm test
```

Run tests in watch mode:

```bash
npm run test:watch
```

## Deployment

### Deploy to Cloudflare Workers

```bash
npm run deploy
```

### Environment Setup

Before deploying, ensure all secrets are set:

```bash
wrangler secret put MONGODB_DATA_API_URL
wrangler secret put MONGODB_API_KEY
wrangler secret put MONGODB_DATA_SOURCE
wrangler secret put MONGODB_DATABASE
```

## API Endpoints

### Projects
- `GET /api/projects` - List projects
- `POST /api/projects` - Create project
- `GET /api/projects/:id` - Get project
- `PUT /api/projects/:id` - Update project
- `DELETE /api/projects/:id` - Delete project

### Tags
- `GET /api/projects/:pid/tags` - Get tag tree (markdown)
- `PUT /api/projects/:pid/tags` - Update tag tree

### Articles
- `GET /api/projects/:pid/articles` - List articles
- `POST /api/projects/:pid/articles` - Create article
- `GET /api/articles/:id` - Get article
- `PUT /api/articles/:id` - Update article
- `DELETE /api/articles/:id` - Delete article
- `POST /api/metadata/fetch` - Fetch metadata from URL

### Notes
- `GET /api/projects/:pid/notes` - Get notes
- `GET /api/projects/:pid/notes?tag_id=xxx` - Filter by tag
- `GET /api/projects/:pid/notes/by-tags` - Get notes organized by tags
- `PUT /api/notes/:id/tags` - Update note tags

### Writing
- `GET /api/projects/:pid/writing` - Get writing
- `PUT /api/projects/:pid/writing` - Save writing

### AI
- `POST /api/ai/polish` - Polish text with AI

### Settings
- `GET /api/settings` - Get settings
- `PUT /api/settings/ai` - Update AI config

## Key Features

### Nested Set Model for Tags
Tags are stored using the Nested Set model for efficient hierarchical queries. This allows:
- Fast retrieval of entire subtrees
- Easy ancestor/descendant queries
- Efficient tree restructuring

### Note Parsing
Notes are parsed from a simple markdown-like format:
```
Note content here...
> Tag1, Tag2
---
Another note
> Tag3
```

### Metadata Fetching
Automatically fetches article metadata from:
- DOI/Crossref
- arXiv
- Other academic sources

### AI Integration
Supports OpenAI-compatible APIs for text polishing with configurable:
- Base URL
- API key
- Model selection

## License

MIT
