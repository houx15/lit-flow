# LitFlow - Quick Start Guide

## Getting Started

### Option 1: Run with Mock Data (Fastest)

Perfect for testing the frontend UI without backend setup.

```bash
cd frontend
npm install
npm run dev
```

The app will run at `http://localhost:5173` using mock data from `constants.ts`.

### Option 2: Run with Backend

Test the full stack locally.

**Terminal 1 - Backend:**
```bash
cd backend
npm install
npm run dev
```

Backend runs at `http://localhost:8787`

**Terminal 2 - Frontend:**
```bash
cd frontend

# Edit .env file:
# VITE_USE_MOCK_DATA=false
# VITE_API_BASE_URL=http://localhost:8787

npm install
npm run dev
```

Frontend runs at `http://localhost:5173`

## Environment Configuration

### Frontend `.env` File

```env
# Backend API URL
VITE_API_BASE_URL=http://localhost:8787

# Use mock data (true) or real API (false)
VITE_USE_MOCK_DATA=true
```

### Backend `.env` File (or wrangler.toml)

```env
MONGODB_DATA_API_URL=https://data.mongodb-api.com/app/your-app-id/endpoint/data/v1
MONGODB_API_KEY=your-api-key
MONGODB_DATA_SOURCE=your-cluster-name
MONGODB_DATABASE=litflow
```

## Project Structure

```
lit-flow/
├── frontend/               # React + TypeScript frontend
│   ├── components/        # UI components
│   ├── hooks/            # Custom React hooks (NEW)
│   ├── utils/            # API client & converters (NEW)
│   ├── App.tsx           # Main app (UPDATED)
│   ├── .env              # Environment config
│   └── package.json
│
├── backend/              # Cloudflare Workers backend
│   ├── src/
│   │   ├── routes/      # API routes
│   │   ├── services/    # Business logic
│   │   ├── models/      # Data models
│   │   └── index.ts     # Entry point
│   ├── wrangler.toml    # Cloudflare config
│   └── package.json
│
├── plan.md              # Architecture plan
├── PRD.md               # Product requirements
├── INTEGRATION.md       # Integration guide
└── QUICK_START.md       # This file
```

## Available Scripts

### Frontend

```bash
npm run dev      # Start dev server
npm run build    # Build for production
npm run preview  # Preview production build
```

### Backend

```bash
npm run dev      # Start local dev server
npm run deploy   # Deploy to Cloudflare Workers
```

## Key Features Implemented

✅ **Full API Integration**
- Project CRUD operations
- Article management with notes
- Tag tree editing (nested set model)
- Writing content management

✅ **Dual Mode Support**
- Mock data mode for offline development
- Real API mode for production

✅ **Error Handling**
- Loading states
- Error screens
- Toast notifications

✅ **Data Sync**
- Auto-save on edits
- Automatic tag detection
- Backend synchronization

## Common Tasks

### Create a New Project

1. Click the project dropdown in the header
2. Click "Create New Project"
3. Enter project name and description

### Add a Literature Source

1. Click "New Source" button
2. Fill in the metadata section:
   ```
   Title: Your Article Title
   URL: https://doi.org/...
   Authors: Smith, J., Doe, A.
   Year: 2023
   Journal: Nature
   ```
3. Add notes below the `---` separator:
   ```
   Your note content here.
   > Tag Name One
   > Tag Name Two
   ```

### Organize with Tags

1. Click "Structure" tab in left sidebar
2. Edit the tag tree using markdown:
   ```
   - Main Topic
     - Subtopic 1
     - Subtopic 2
   - Another Topic
   ```
3. Click Save

### Write Your Review

1. Switch to "Writing" mode
2. View notes organized by tags
3. Edit your document
4. Auto-saves as you type

## Troubleshooting

### Frontend won't start

```bash
cd frontend
rm -rf node_modules package-lock.json
npm install
npm run dev
```

### Backend connection errors

1. Check backend is running: `curl http://localhost:8787`
2. Verify `.env` has correct `VITE_API_BASE_URL`
3. Check CORS settings in `backend/src/index.ts`

### "Cannot find module" errors

```bash
# Frontend
cd frontend && npm install

# Backend
cd backend && npm install
```

## Deployment

### Deploy Backend (Cloudflare Workers)

```bash
cd backend
npm run deploy
```

Note the Worker URL: `https://your-worker.your-subdomain.workers.dev`

### Deploy Frontend (Cloudflare Pages)

```bash
cd frontend
npm run build
```

Upload `dist/` folder to Cloudflare Pages.

Set environment variables in Pages dashboard:
- `VITE_API_BASE_URL`: Your Worker URL
- `VITE_USE_MOCK_DATA`: `false`

## Need Help?

- Check `INTEGRATION.md` for detailed integration docs
- Check `IMPLEMENTATION_SUMMARY.md` for technical details
- Check `plan.md` for architecture overview
- Check `PRD.md` for product requirements

## What's Next?

Now that data interaction is complete, you can:

1. Test the full flow with your backend
2. Deploy to production
3. Add more features (see Future Improvements in IMPLEMENTATION_SUMMARY.md)
4. Customize the UI/UX
5. Add more AI features

Happy coding! 🚀
