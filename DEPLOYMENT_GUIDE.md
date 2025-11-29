# LitFlow Deployment Guide

Complete guide for local testing, Cloudflare deployment, and CI/CD setup.

---

## Table of Contents

1. [Local Development Setup](#local-development-setup)
2. [Testing Locally](#testing-locally)
3. [Cloudflare Deployment](#cloudflare-deployment)
4. [CI/CD Setup](#cicd-setup)
5. [Troubleshooting](#troubleshooting)

---

## Local Development Setup

### Prerequisites

Before you begin, ensure you have:

- **Node.js** 18+ installed ([Download](https://nodejs.org/))
- **npm** or **pnpm** package manager
- **Git** for version control
- **Cloudflare account** (free tier works)
- **MongoDB Atlas account** (free tier works)
- **OpenAI API key** (or compatible API)

### 1. Clone Repository

```bash
git clone <your-repo-url>
cd lit-flow
```

### 2. Backend Setup

```bash
cd backend

# Install dependencies
npm install

# Create .dev.vars file for local development secrets
touch .dev.vars
```

Edit `backend/.dev.vars`:

```env
# MongoDB Configuration
MONGODB_DATA_API_URL=https://data.mongodb-api.com/app/<your-app-id>/endpoint/data/v1
MONGODB_API_KEY=your-mongodb-api-key-here
MONGODB_DATA_SOURCE=Cluster0
MONGODB_DATABASE=litflow

# AI Configuration
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_API_KEY=sk-your-openai-api-key-here
OPENAI_MODEL=gpt-4
AI_ACCESS_PASSWORD=local-dev-password
```

**Important Notes:**
- `.dev.vars` is gitignored for security
- Never commit API keys to git
- Use different passwords for dev/production

### 3. Frontend Setup

```bash
cd ../frontend

# Install dependencies
npm install

# Create .env file
touch .env
```

Edit `frontend/.env`:

```env
# API Configuration
VITE_API_BASE_URL=http://localhost:8787

# Use mock data (true) or real API (false)
VITE_USE_MOCK_DATA=false
```

### 4. MongoDB Atlas Setup

#### Create MongoDB Cluster

1. Go to [MongoDB Atlas](https://cloud.mongodb.com/)
2. Create a free cluster (M0)
3. Create a database user with read/write permissions
4. Whitelist IP: `0.0.0.0/0` (for Cloudflare Workers)

#### Enable Data API

1. In Atlas, go to **App Services**
2. Click **Create a New App**
3. Link to your cluster
4. Enable **Data API**
5. Copy the **Data API URL** and **API Key**
6. Create the database `litflow` (it will be created automatically on first use)

Collections created automatically:
- `projects`
- `tags`
- `articles`
- `notes`
- `writings`
- `settings`

---

## Testing Locally

### Method 1: Full Stack (Backend + Frontend)

**Terminal 1 - Backend:**
```bash
cd backend
npm run dev

# Output:
# ⛅️ wrangler 3.x.x
# ------------------
# ⎔ Starting local server...
# [wrangler:inf] Ready on http://localhost:8787
```

**Terminal 2 - Frontend:**
```bash
cd frontend
npm run dev

# Output:
#   VITE v5.x.x  ready in 500 ms
#
#   ➜  Local:   http://localhost:5173/
#   ➜  Network: use --host to expose
```

**Access the app:**
- Frontend: http://localhost:5173
- Backend API: http://localhost:8787

### Method 2: Frontend Only (Mock Data)

If you want to test frontend without backend:

Edit `frontend/.env`:
```env
VITE_USE_MOCK_DATA=true
```

```bash
cd frontend
npm run dev
```

Frontend will use mock data from `frontend/constants.ts`.

### Testing Checklist

#### Backend Tests

```bash
cd backend

# Test health endpoint
curl http://localhost:8787
# Expected: {"name":"LitFlow API","version":"1.0.0","status":"healthy"}

# Test projects endpoint
curl http://localhost:8787/api/projects
# Expected: {"projects":[]}

# Test AI unlock (if password is "local-dev-password")
curl -X POST http://localhost:8787/api/ai/unlock \
  -H "Content-Type: application/json" \
  -d '{"password":"local-dev-password"}'
# Expected: {"token":"...","expires_at":"..."}
```

#### Frontend Tests

1. **Empty State**: Visit http://localhost:5173 with no projects
   - Should see "Welcome to LitFlow" screen
   - Click "Create Your First Project"
   - Enter project name
   - Should create project and load main interface

2. **Create Article**:
   - Click "+" button
   - Fill in article details
   - Save
   - Should appear in articles list

3. **Tag Management**:
   - Click "Tags" tab
   - Edit tag markdown
   - Save
   - Should update tag tree

4. **AI Features**:
   - Open Settings
   - Enter password to unlock AI
   - Go to Writing mode
   - Try "AI Polish" and "AI Compose"
   - Should work (if API key is valid)

5. **Writing Mode**:
   - Switch to Writing mode
   - Double-click notes to insert
   - Try AI draft generation
   - Save writing

---

## Cloudflare Deployment

### Prerequisites

1. **Cloudflare Account**: [Sign up](https://dash.cloudflare.com/sign-up)
2. **Wrangler CLI**: Already installed with backend dependencies

### Step 1: Login to Cloudflare

```bash
cd backend
npx wrangler login
```

This opens a browser for authentication.

### Step 2: Configure wrangler.toml

Edit `backend/wrangler.toml`:

```toml
name = "litflow-backend"
main = "src/index.ts"
compatibility_date = "2024-01-01"

# Production environment variables (non-secret)
[env.production.vars]
OPENAI_BASE_URL = "https://api.openai.com/v1"
OPENAI_MODEL = "gpt-4"

# For staging/testing
[env.staging.vars]
OPENAI_BASE_URL = "https://api.openai.com/v1"
OPENAI_MODEL = "gpt-4"
```

### Step 3: Set Production Secrets

**IMPORTANT**: Never put secrets in `wrangler.toml`! Use Wrangler CLI:

```bash
cd backend

# MongoDB Configuration
wrangler secret put MONGODB_DATA_API_URL
# Paste: https://data.mongodb-api.com/app/<your-app-id>/endpoint/data/v1

wrangler secret put MONGODB_API_KEY
# Paste: your-mongodb-api-key

wrangler secret put MONGODB_DATA_SOURCE
# Enter: Cluster0

wrangler secret put MONGODB_DATABASE
# Enter: litflow

# AI Configuration
wrangler secret put OPENAI_API_KEY
# Paste: sk-your-real-openai-api-key

wrangler secret put AI_ACCESS_PASSWORD
# Enter: your-strong-production-password
```

**Verify secrets:**
```bash
wrangler secret list

# Output:
# [
#   {
#     "name": "MONGODB_DATA_API_URL",
#     "type": "secret_text"
#   },
#   {
#     "name": "MONGODB_API_KEY",
#     "type": "secret_text"
#   },
#   ...
# ]
```

### Step 4: Deploy Backend

```bash
cd backend

# Deploy to production
npm run deploy

# Or manually:
npx wrangler deploy

# Output:
# ⛅️ wrangler 3.x.x
# ------------------
# Total Upload: xx.xx KiB / gzip: xx.xx KiB
# Uploaded litflow-backend (x.xx sec)
# Published litflow-backend (x.xx sec)
#   https://litflow-backend.your-subdomain.workers.dev
# Current Deployment ID: xxxx-xxxx-xxxx
```

**Copy the deployment URL!** You'll need it for the frontend.

### Step 5: Test Backend Deployment

```bash
# Replace with your actual URL
BACKEND_URL="https://litflow-backend.your-subdomain.workers.dev"

# Test health
curl $BACKEND_URL
# Expected: {"name":"LitFlow API","version":"1.0.0","status":"healthy"}

# Test projects
curl $BACKEND_URL/api/projects
# Expected: {"projects":[]}
```

### Step 6: Build Frontend

Update `frontend/.env` for production:

```env
VITE_API_BASE_URL=https://litflow-backend.your-subdomain.workers.dev
VITE_USE_MOCK_DATA=false
```

Build the frontend:

```bash
cd frontend

# Build for production
npm run build

# Output:
# vite v5.x.x building for production...
# ✓ xxxx modules transformed.
# dist/index.html                   x.xx kB │ gzip: x.xx kB
# dist/assets/index-xxxx.js       xxx.xx kB │ gzip: xx.xx kB
# ✓ built in x.xxs
```

### Step 7: Deploy Frontend to Cloudflare Pages

#### Option A: Via Wrangler (Command Line)

First, create a `wrangler.toml` in the frontend directory:

```bash
cd frontend
touch wrangler.toml
```

Edit `frontend/wrangler.toml`:

```toml
name = "litflow-frontend"
compatibility_date = "2024-01-01"
pages_build_output_dir = "./dist"
```

Deploy:

```bash
cd frontend
npx wrangler pages deploy dist --project-name=litflow-frontend

# Output:
# ✨ Success! Uploaded 15 files (x.xx sec)
# ✨ Deployment complete! Take a peek over at https://litflow-frontend.pages.dev
```

#### Option B: Via Cloudflare Dashboard (Recommended)

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com/)
2. Click **Pages** in the left sidebar
3. Click **Create a project**
4. Choose **Upload assets**
5. Drag and drop the `frontend/dist` folder
6. Click **Deploy**
7. Your site will be available at `https://<random-name>.pages.dev`

#### Option C: Connect to Git (Best for CI/CD)

1. In Cloudflare Pages, click **Create a project**
2. Choose **Connect to Git**
3. Authorize GitHub/GitLab
4. Select your repository
5. Configure build settings:
   - **Build command**: `cd frontend && npm install && npm run build`
   - **Build output directory**: `frontend/dist`
   - **Root directory**: `/` (or leave blank)
6. Add environment variable:
   - `VITE_API_BASE_URL` = `https://litflow-backend.your-subdomain.workers.dev`
   - `VITE_USE_MOCK_DATA` = `false`
7. Click **Save and Deploy**

### Step 8: Configure Custom Domain (Optional)

#### For Backend (Workers)

1. Go to **Workers & Pages** → Your worker
2. Click **Triggers** tab
3. Click **Add Custom Domain**
4. Enter your domain (e.g., `api.litflow.com`)
5. Follow DNS configuration instructions

#### For Frontend (Pages)

1. Go to **Pages** → Your project
2. Click **Custom domains**
3. Click **Set up a custom domain**
4. Enter your domain (e.g., `app.litflow.com`)
5. Add CNAME record as instructed

### Step 9: Verify Production Deployment

1. Visit your frontend URL
2. Create a project
3. Add an article
4. Test AI features (unlock with production password)
5. Verify data persists (reload page)

---

## CI/CD Setup

### GitHub Actions (Recommended)

#### Step 1: Get Cloudflare API Token

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com/profile/api-tokens)
2. Click **Create Token**
3. Use template **Edit Cloudflare Workers**
4. Or create custom token with permissions:
   - `Account.Cloudflare Workers Scripts:Edit`
   - `Account.Cloudflare Pages:Edit`
5. Copy the token (you won't see it again!)

#### Step 2: Add GitHub Secrets

1. Go to your GitHub repository
2. Click **Settings** → **Secrets and variables** → **Actions**
3. Add these secrets:
   - `CLOUDFLARE_API_TOKEN`: Your API token from Step 1
   - `CLOUDFLARE_ACCOUNT_ID`: Found in Cloudflare dashboard (right sidebar)
   - `MONGODB_DATA_API_URL`: Your MongoDB Data API URL
   - `MONGODB_API_KEY`: Your MongoDB API key
   - `MONGODB_DATA_SOURCE`: `Cluster0`
   - `MONGODB_DATABASE`: `litflow`
   - `OPENAI_API_KEY`: Your OpenAI API key
   - `AI_ACCESS_PASSWORD`: Your production password

#### Step 3: Create GitHub Actions Workflow

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to Cloudflare

on:
  push:
    branches:
      - main
  workflow_dispatch:

jobs:
  deploy-backend:
    name: Deploy Backend to Cloudflare Workers
    runs-on: ubuntu-latest
    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '18'
          cache: 'npm'
          cache-dependency-path: backend/package-lock.json

      - name: Install backend dependencies
        working-directory: backend
        run: npm ci

      - name: Deploy to Cloudflare Workers
        working-directory: backend
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
        run: |
          npx wrangler deploy

      - name: Set Cloudflare Worker secrets
        working-directory: backend
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
        run: |
          echo "${{ secrets.MONGODB_DATA_API_URL }}" | npx wrangler secret put MONGODB_DATA_API_URL
          echo "${{ secrets.MONGODB_API_KEY }}" | npx wrangler secret put MONGODB_API_KEY
          echo "${{ secrets.MONGODB_DATA_SOURCE }}" | npx wrangler secret put MONGODB_DATA_SOURCE
          echo "${{ secrets.MONGODB_DATABASE }}" | npx wrangler secret put MONGODB_DATABASE
          echo "${{ secrets.OPENAI_API_KEY }}" | npx wrangler secret put OPENAI_API_KEY
          echo "${{ secrets.AI_ACCESS_PASSWORD }}" | npx wrangler secret put AI_ACCESS_PASSWORD

  deploy-frontend:
    name: Deploy Frontend to Cloudflare Pages
    runs-on: ubuntu-latest
    needs: deploy-backend
    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '18'
          cache: 'npm'
          cache-dependency-path: frontend/package-lock.json

      - name: Install frontend dependencies
        working-directory: frontend
        run: npm ci

      - name: Build frontend
        working-directory: frontend
        env:
          VITE_API_BASE_URL: https://litflow-backend.your-subdomain.workers.dev
          VITE_USE_MOCK_DATA: false
        run: npm run build

      - name: Deploy to Cloudflare Pages
        uses: cloudflare/pages-action@v1
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          projectName: litflow-frontend
          directory: frontend/dist
          gitHubToken: ${{ secrets.GITHUB_TOKEN }}
```

**Important**: Replace `https://litflow-backend.your-subdomain.workers.dev` with your actual backend URL!

#### Step 4: Commit and Push

```bash
git add .github/workflows/deploy.yml
git commit -m "Add CI/CD workflow"
git push origin main
```

#### Step 5: Monitor Deployment

1. Go to GitHub repository → **Actions** tab
2. You'll see the workflow running
3. Click on the workflow to see logs
4. Green checkmark = success!

### Alternative: GitLab CI/CD

Create `.gitlab-ci.yml`:

```yaml
stages:
  - build
  - deploy

variables:
  NODE_VERSION: "18"

# Backend deployment
deploy-backend:
  stage: deploy
  image: node:${NODE_VERSION}
  only:
    - main
  script:
    - cd backend
    - npm ci
    - npm install -g wrangler
    - wrangler deploy
    - echo "$MONGODB_DATA_API_URL" | wrangler secret put MONGODB_DATA_API_URL
    - echo "$MONGODB_API_KEY" | wrangler secret put MONGODB_API_KEY
    - echo "$MONGODB_DATA_SOURCE" | wrangler secret put MONGODB_DATA_SOURCE
    - echo "$MONGODB_DATABASE" | wrangler secret put MONGODB_DATABASE
    - echo "$OPENAI_API_KEY" | wrangler secret put OPENAI_API_KEY
    - echo "$AI_ACCESS_PASSWORD" | wrangler secret put AI_ACCESS_PASSWORD
  variables:
    CLOUDFLARE_API_TOKEN: $CLOUDFLARE_API_TOKEN
    CLOUDFLARE_ACCOUNT_ID: $CLOUDFLARE_ACCOUNT_ID

# Frontend build
build-frontend:
  stage: build
  image: node:${NODE_VERSION}
  script:
    - cd frontend
    - npm ci
    - npm run build
  artifacts:
    paths:
      - frontend/dist
    expire_in: 1 hour

# Frontend deployment
deploy-frontend:
  stage: deploy
  image: node:${NODE_VERSION}
  dependencies:
    - build-frontend
  only:
    - main
  script:
    - cd frontend
    - npm install -g wrangler
    - npx wrangler pages deploy dist --project-name=litflow-frontend
  variables:
    CLOUDFLARE_API_TOKEN: $CLOUDFLARE_API_TOKEN
    CLOUDFLARE_ACCOUNT_ID: $CLOUDFLARE_ACCOUNT_ID
    VITE_API_BASE_URL: https://litflow-backend.your-subdomain.workers.dev
    VITE_USE_MOCK_DATA: "false"
```

### Environment-Specific Deployments

#### Staging Environment

**Backend:**
```bash
# Set staging secrets
wrangler secret put OPENAI_API_KEY --env staging
wrangler secret put AI_ACCESS_PASSWORD --env staging

# Deploy to staging
wrangler deploy --env staging
```

**Frontend:**
Create `frontend/.env.staging`:
```env
VITE_API_BASE_URL=https://litflow-backend-staging.your-subdomain.workers.dev
VITE_USE_MOCK_DATA=false
```

Build for staging:
```bash
cd frontend
npm run build -- --mode staging
```

#### Production vs Staging in CI/CD

Update `.github/workflows/deploy.yml`:

```yaml
on:
  push:
    branches:
      - main        # Production
      - staging     # Staging

jobs:
  deploy-backend:
    steps:
      # ... previous steps ...

      - name: Deploy to appropriate environment
        run: |
          if [ "${{ github.ref }}" = "refs/heads/main" ]; then
            npx wrangler deploy --env production
          else
            npx wrangler deploy --env staging
          fi
```

---

## Troubleshooting

### Local Development Issues

#### Issue: "Cannot connect to MongoDB"

**Symptoms:**
- API returns 500 errors
- Console shows MongoDB connection errors

**Solutions:**
1. Check `.dev.vars` has correct MongoDB credentials
2. Verify MongoDB cluster is running
3. Ensure IP `0.0.0.0/0` is whitelisted in MongoDB Atlas
4. Test MongoDB Data API directly:
   ```bash
   curl -X POST "YOUR_MONGODB_DATA_API_URL/action/find" \
     -H "Content-Type: application/json" \
     -H "api-key: YOUR_API_KEY" \
     -d '{
       "dataSource": "Cluster0",
       "database": "litflow",
       "collection": "projects"
     }'
   ```

#### Issue: "AI features not working locally"

**Symptoms:**
- AI polish/compose return errors
- "AI access password not configured"

**Solutions:**
1. Check `AI_ACCESS_PASSWORD` is in `.dev.vars`
2. Check `OPENAI_API_KEY` is valid
3. Test OpenAI API directly:
   ```bash
   curl https://api.openai.com/v1/models \
     -H "Authorization: Bearer YOUR_OPENAI_API_KEY"
   ```
4. Unlock AI in Settings with correct password

#### Issue: "Frontend shows loading forever"

**Symptoms:**
- Spinner shows indefinitely
- Network tab shows failed requests

**Solutions:**
1. Check backend is running: `curl http://localhost:8787`
2. Check `VITE_API_BASE_URL` in `.env` is correct
3. Check CORS headers allow localhost
4. Open browser console for errors

### Deployment Issues

#### Issue: "Wrangler deploy fails"

**Error**: `Authentication error`

**Solution:**
```bash
# Re-login to Cloudflare
npx wrangler logout
npx wrangler login
```

**Error**: `Missing required field: name`

**Solution:**
- Check `wrangler.toml` has `name` field
- Ensure you're in the `backend` directory

**Error**: `Script too large`

**Solution:**
- Check bundle size: `npx wrangler deploy --dry-run`
- Remove unused dependencies
- Workers have 1MB limit (after compression)

#### Issue: "Secrets not working in production"

**Symptoms:**
- Worker returns "AI not configured"
- MongoDB connection fails

**Solutions:**
```bash
# List current secrets
wrangler secret list

# Delete and re-create secret
wrangler secret delete OPENAI_API_KEY
wrangler secret put OPENAI_API_KEY

# Verify deployment picked up new secrets
# May need to redeploy:
wrangler deploy
```

#### Issue: "Frontend shows old version"

**Symptoms:**
- Changes not appearing
- Still seeing old code

**Solutions:**
1. **Clear Cloudflare Pages cache:**
   - Cloudflare Dashboard → Pages → Your project
   - Deployments tab → Force rebuild

2. **Clear browser cache:**
   - Hard refresh: Ctrl+Shift+R (Windows) or Cmd+Shift+R (Mac)
   - Or open in incognito mode

3. **Verify build is correct:**
   ```bash
   cd frontend
   npm run build
   ls -la dist/  # Check file timestamps
   ```

### CI/CD Issues

#### Issue: "GitHub Actions fails with authentication error"

**Error**: `Error: Authentication error [code: 10000]`

**Solutions:**
1. Verify `CLOUDFLARE_API_TOKEN` is correct
2. Token might have expired - generate new one
3. Check token has correct permissions

#### Issue: "Secrets not updating in CI/CD"

**Symptoms:**
- Workflow succeeds but secrets unchanged
- Still using old credentials

**Solution:**

The current workflow tries to set secrets, but this may not work in non-interactive mode. Instead:

**Option 1**: Set secrets manually once
```bash
# Do this manually after initial deployment
wrangler secret put MONGODB_DATA_API_URL
wrangler secret put MONGODB_API_KEY
# ... etc
```

Then remove the secret-setting step from CI/CD workflow.

**Option 2**: Use Cloudflare API to set secrets in workflow

Update workflow:
```yaml
- name: Set secrets via API
  run: |
    curl -X PUT "https://api.cloudflare.com/client/v4/accounts/${{ secrets.CLOUDFLARE_ACCOUNT_ID }}/workers/scripts/litflow-backend/secrets" \
      -H "Authorization: Bearer ${{ secrets.CLOUDFLARE_API_TOKEN }}" \
      -H "Content-Type: application/json" \
      -d '{
        "name": "OPENAI_API_KEY",
        "text": "${{ secrets.OPENAI_API_KEY }}",
        "type": "secret_text"
      }'
```

#### Issue: "Frontend build fails in CI/CD"

**Error**: `VITE_API_BASE_URL is not defined`

**Solution:**

Make sure environment variables are set in workflow:
```yaml
- name: Build frontend
  env:
    VITE_API_BASE_URL: ${{ secrets.BACKEND_URL }}
    VITE_USE_MOCK_DATA: false
  run: npm run build
```

Or add `BACKEND_URL` to GitHub secrets.

### Performance Issues

#### Issue: "API is slow"

**Solutions:**
1. Check MongoDB Atlas cluster region (use same as Cloudflare)
2. Use MongoDB indexes:
   ```javascript
   // In MongoDB Atlas, create indexes:
   db.articles.createIndex({ project_id: 1 })
   db.notes.createIndex({ article_id: 1 })
   db.tags.createIndex({ project_id: 1, lft: 1 })
   ```
3. Enable Cloudflare caching for static endpoints

#### Issue: "Workers hitting limits"

**Symptoms:**
- 429 errors
- "CPU time limit exceeded"

**Solutions:**
1. Upgrade to Workers Paid plan ($5/month)
2. Optimize database queries
3. Add caching layer

---

## Production Checklist

Before going live, ensure:

### Security
- [ ] All secrets set via `wrangler secret put` (not in code)
- [ ] Different passwords for dev/staging/prod
- [ ] MongoDB IP whitelist configured
- [ ] CORS configured to allow only your domain
- [ ] HTTPS enabled (automatic with Cloudflare)
- [ ] `.env` and `.dev.vars` in `.gitignore`

### Configuration
- [ ] `VITE_API_BASE_URL` points to production backend
- [ ] `VITE_USE_MOCK_DATA` is `false`
- [ ] MongoDB database name correct
- [ ] AI access password is strong
- [ ] Custom domain configured (optional)

### Testing
- [ ] Create a project
- [ ] Create an article
- [ ] Add tags
- [ ] Use AI features
- [ ] Test on mobile
- [ ] Test in different browsers
- [ ] Verify data persistence

### Monitoring
- [ ] Set up Cloudflare Workers analytics
- [ ] Monitor MongoDB usage
- [ ] Check OpenAI API usage
- [ ] Set up error alerting

---

## Quick Reference

### Common Commands

```bash
# Local development
cd backend && npm run dev              # Start backend locally
cd frontend && npm run dev             # Start frontend locally

# Deployment
cd backend && npm run deploy           # Deploy backend
cd frontend && npm run build           # Build frontend
cd frontend && npx wrangler pages deploy dist --project-name=litflow-frontend

# Secrets management
wrangler secret list                   # List all secrets
wrangler secret put SECRET_NAME        # Add/update secret
wrangler secret delete SECRET_NAME     # Remove secret

# Logs
wrangler tail                          # View live logs
wrangler tail --format pretty          # Formatted logs

# Cloudflare management
wrangler whoami                        # Check login status
wrangler login                         # Login to Cloudflare
wrangler logout                        # Logout
```

### Important URLs

- **Cloudflare Dashboard**: https://dash.cloudflare.com/
- **MongoDB Atlas**: https://cloud.mongodb.com/
- **GitHub Actions**: https://github.com/your-org/your-repo/actions
- **Wrangler Docs**: https://developers.cloudflare.com/workers/wrangler/

---

## Summary

**Local Testing:**
1. Set up `.dev.vars` and `.env`
2. Run `npm run dev` in backend and frontend
3. Test at http://localhost:5173

**Cloudflare Deployment:**
1. Set secrets with `wrangler secret put`
2. Deploy backend with `npm run deploy`
3. Build frontend with `npm run build`
4. Deploy frontend to Cloudflare Pages

**CI/CD:**
1. Add GitHub secrets
2. Create workflow file
3. Push to main branch
4. Auto-deploy on every commit

That's it! You now have a complete deployment pipeline for LitFlow.
