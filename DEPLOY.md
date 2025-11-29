# Deployment Guide

This guide covers how to deploy the full LitFlow stack (Cloudflare Workers Backend + React Frontend) to production.

## Prerequisites

1.  **Cloudflare Account**: [Sign up here](https://dash.cloudflare.com/sign-up).
2.  **Node.js & NPM**: Installed locally.
3.  **Wrangler CLI**: Authenticated with your account.
    ```bash
    npm install -g wrangler
    wrangler login
    ```

---

## Part 1: Backend (Cloudflare Workers + D1)

### 1. Create the D1 Database

Run this command to create your production database on Cloudflare's edge:

```bash
npx wrangler d1 create litflow-db
```

**Copy the `database_id`** from the output.

### 2. Configure `wrangler.toml`

Open `backend/wrangler.toml` and update the `database_id` fields for both production and development environments:

```toml
[[d1_databases]]
binding = "DB"
database_name = "litflow-db"
database_id = "YOUR-GENERATED-ID-HERE"
```

### 3. Initialize the Database Schema

Apply the SQL schema to your **remote production** database:

```bash
cd backend
npx wrangler d1 execute litflow-db --file=schema.sql
```

### 4. Set Production Secrets

Set the required secrets for JWT signing and (optionally) AI access:

```bash
# Essential for Auth
wrangler secret put JWT_SECRET

# Optional: For AI Features
wrangler secret put OPENAI_API_KEY
wrangler secret put AI_ACCESS_PASSWORD
```

### 5. Deploy the Worker

Publish your API to the edge:

```bash
npm run deploy
```

Your API will be live at `https://litflow-backend.<your-subdomain>.workers.dev`.

---

## Part 2: Frontend (Cloudflare Pages or Vercel)

You can deploy the frontend to **Cloudflare Pages**, **Vercel**, or **Netlify**.

### Option A: Cloudflare Pages (Recommended)

1.  **Build the Frontend:**
    ```bash
    cd frontend
    npm install
    npm run build
    ```

2.  **Deploy via Wrangler:**
    ```bash
    wrangler pages deploy dist --project-name litflow-frontend
    ```

3.  **Configure Environment Variables:**
    *   Go to the Cloudflare Dashboard > Pages > `litflow-frontend` > Settings > Environment variables.
    *   Add `VITE_API_URL` with the URL of your deployed backend (e.g., `https://litflow-backend.<your-subdomain>.workers.dev`).

### Option B: Vercel

1.  Install Vercel CLI: `npm i -g vercel`
2.  Run `vercel` in the `frontend` folder.
3.  When asked for build settings:
    *   Output Directory: `dist`
4.  In the Vercel Dashboard for the project, add the Environment Variable:
    *   `VITE_API_URL`: Your backend Worker URL.

---

## Part 3: Verification

1.  Open your deployed frontend URL.
2.  Go to the **Register** tab.
3.  Create a new account.
4.  If successful, you will be logged in immediately.
5.  Try creating a project to verify database connectivity.

## Troubleshooting

-   **CORS Errors**: If the frontend cannot talk to the backend, ensure the backend's `index.ts` has the correct CORS configuration allowing your frontend domain.
    ```typescript
    app.use('/*', cors({ origin: 'https://your-frontend-domain.com' ... }))
    ```
    *(The default configuration allows `*` which is fine for testing but should be locked down for production).*

-   **Database Errors**: Check the Cloudflare Workers logs using:
    ```bash
    wrangler tail
    ```
