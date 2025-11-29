# Frontend-Backend Integration Guide

This document explains how the LitFlow frontend integrates with the backend API.

## Overview

The frontend has been updated to support both:
1. **Mock Data Mode** - Uses local data from `constants.ts` (for development/testing)
2. **API Mode** - Connects to the real Cloudflare Workers backend

## Configuration

### Environment Variables

Copy `.env.example` to `.env` and configure:

```bash
cp .env.example .env
```

**`.env` file:**
```env
# Backend API URL
VITE_API_BASE_URL=http://localhost:8787

# Use mock data (true) or real API (false)
VITE_USE_MOCK_DATA=true
```

### Switching Modes

- **Development with Mock Data**: Set `VITE_USE_MOCK_DATA=true`
- **Development with Backend**: Set `VITE_USE_MOCK_DATA=false` and ensure backend is running
- **Production**: Set `VITE_USE_MOCK_DATA=false` and update `VITE_API_BASE_URL` to your deployed Worker URL

## Architecture

### Key Files

```
frontend/
├── utils/
│   ├── api.ts           # API client functions for all endpoints
│   ├── converters.ts    # Convert between backend and frontend data formats
│   └── parsers.ts       # Parse markdown and raw content
├── hooks/
│   └── useProject.ts    # Custom hook managing project state & API calls
├── App.tsx              # Main component with API integration
└── .env.example         # Environment configuration template
```

### Data Flow

```
User Action
    ↓
App Component Handler
    ↓
useProject Hook (if API mode)
    ↓
API Client (api.ts)
    ↓
Backend API (Cloudflare Worker)
    ↓
MongoDB (via Data API)
```

### API Endpoints Used

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/projects` | GET | List all projects |
| `/api/projects` | POST | Create new project |
| `/api/projects/:id` | GET | Get project details |
| `/api/projects/:id/tags` | GET | Get tag tree as markdown |
| `/api/projects/:id/tags` | PUT | Update tag tree |
| `/api/projects/:id/articles` | GET | List articles with notes |
| `/api/projects/:id/articles` | POST | Create article with notes |
| `/api/articles/:id` | PUT | Update article |
| `/api/articles/:id` | DELETE | Delete article |
| `/api/projects/:id/writing` | GET | Get writing content |
| `/api/projects/:id/writing` | PUT | Update writing content |
| `/api/ai/polish` | POST | Polish text with AI |
| `/api/settings` | GET/PUT | Manage settings |

## Custom Hook: `useProject`

The `useProject` hook provides a clean interface for managing project data:

```typescript
const {
  project,          // Current project
  tagMarkdown,      // Tag tree as markdown
  articles,         // List of articles with notes
  writing,          // Writing content
  loading,          // Loading state
  error,            // Error message
  loadProject,      // Load a project by ID
  loadProjects,     // Get list of all projects
  createArticle,    // Create new article
  updateArticle,    // Update existing article
  deleteArticle,    // Delete article
  updateTagMarkdown,// Update tag tree
  updateWriting,    // Update writing content
} = useProject();
```

## Data Conversion

The `converters.ts` file handles conversion between backend MongoDB documents and frontend data structures:

### Backend → Frontend

```typescript
// Backend Article (from MongoDB)
{
  _id: "507f1f77bcf86cd799439011",
  project_id: "...",
  title: "Example Article",
  authors: ["Smith, J."],
  year: 2023,
  notes: [{ _id: "...", tag_ids: [...], content: "..." }]
}

// Converted to Frontend Article
{
  id: "507f1f77bcf86cd799439011",
  title: "Example Article",
  authors: ["Smith, J."],
  year: "2023",
  notes: [{ id: "...", tags: ["Tag Name"], content: "..." }],
  rawContent: "Title: Example Article\n---\nNote content\n> Tag Name"
}
```

### Raw Content Parsing

When editing an article, users work with "raw content" format:

```
Title: Example Article
URL: https://doi.org/...
Authors: Smith, J., Doe, A.
Year: 2023
Journal: Nature
---
This is the first note content.
> Tag One
> Tag Two
---
This is the second note.
> Tag Three
```

This is parsed and sent to the backend as structured data.

## Error Handling

### Loading States

- **Initial Load**: Shows loading spinner while fetching project data
- **Operations**: Silent background updates with error toasts on failure

### Error Display

```typescript
// Full-screen error (critical failures)
if (!USE_MOCK_DATA && apiError && !project) {
  return <ErrorScreen />
}

// Toast notification (operation errors)
{apiError && project && (
  <ErrorToast message={apiError} />
)}
```

## Testing the Integration

### 1. Test with Mock Data

```bash
# In .env
VITE_USE_MOCK_DATA=true

# Run frontend
npm run dev
```

This uses the data from `constants.ts` - no backend needed.

### 2. Test with Backend

```bash
# Terminal 1 - Start Backend
cd backend
npm run dev

# Terminal 2 - Configure & Start Frontend
cd frontend
# In .env: VITE_USE_MOCK_DATA=false
npm run dev
```

**Test Checklist:**
- [ ] Load projects list
- [ ] Switch between projects
- [ ] Create new article
- [ ] Update article content
- [ ] Add/edit tags in tag tree
- [ ] Delete article
- [ ] Update writing content
- [ ] Check error handling (stop backend and try operations)

## Deployment

### Frontend (Cloudflare Pages)

```bash
cd frontend
npm run build

# Deploy build/ directory to Cloudflare Pages
# Set environment variables in Pages dashboard:
# VITE_API_BASE_URL=https://your-worker.workers.dev
# VITE_USE_MOCK_DATA=false
```

### Backend (Cloudflare Workers)

See `backend/README.md` for deployment instructions.

## Troubleshooting

### CORS Errors

Ensure backend has CORS properly configured in `backend/src/index.ts`:

```typescript
app.use('/*', cors({
  origin: 'https://your-frontend.pages.dev',
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE'],
}))
```

### API Not Responding

1. Check backend is running: `curl http://localhost:8787`
2. Check `VITE_API_BASE_URL` in `.env`
3. Check browser console for network errors
4. Verify MongoDB connection in backend

### Data Not Showing

1. Check `VITE_USE_MOCK_DATA` setting
2. Check browser console for errors
3. Verify backend has data in MongoDB
4. Check network tab for API responses

## Future Improvements

- [ ] Implement optimistic updates for better UX
- [ ] Add request caching/deduplication
- [ ] Implement real-time sync (WebSockets/SSE)
- [ ] Add offline support with local storage
- [ ] Implement retry logic for failed requests
- [ ] Add request cancellation for navigation
