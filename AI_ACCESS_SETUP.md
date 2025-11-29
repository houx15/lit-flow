# AI Access Control - Setup Guide

## Overview

LitFlow now features **password-protected AI access control** to secure AI features and prevent unauthorized usage. This guide explains how to set up and use this feature.

## Security Features

✅ **API keys stored in environment variables** - Never transmitted over network
✅ **Password-protected access** - Only authorized users can use AI features
✅ **Session-based tokens** - 24-hour expiry, automatically cleared on browser close
✅ **Visual lock indicators** - Clear UI feedback on lock status
✅ **Middleware protection** - Backend validates tokens on all AI endpoints

## Architecture

```
User enters password → Backend verifies → Returns session token →
Token stored in sessionStorage → Sent with AI requests (X-AI-Token header) →
Middleware verifies token → AI features work
```

## Backend Setup

### 1. Configure Environment Variables

Add the following to your Cloudflare Workers environment:

#### Option A: Using `wrangler.toml` (for development)

```toml
# backend/wrangler.toml
[vars]
OPENAI_BASE_URL = "https://api.openai.com/v1"
OPENAI_MODEL = "gpt-4"

# Note: Secrets should be set via wrangler secret put command
# DO NOT add OPENAI_API_KEY or AI_ACCESS_PASSWORD here
```

#### Option B: Using Wrangler CLI (recommended for production)

```bash
cd backend

# Set OpenAI API Key (required)
wrangler secret put OPENAI_API_KEY
# Enter your OpenAI API key when prompted (e.g., sk-...)

# Set AI Access Password (required)
wrangler secret put AI_ACCESS_PASSWORD
# Enter your desired password when prompted

# Optional: Set custom base URL and model
wrangler secret put OPENAI_BASE_URL
# Enter custom URL if not using OpenAI (e.g., Azure OpenAI endpoint)

wrangler secret put OPENAI_MODEL
# Enter model name (default: gpt-4)
```

### 2. Verify Secrets

List configured secrets:
```bash
wrangler secret list
```

### 3. Deploy Backend

```bash
cd backend
wrangler deploy
```

## Frontend Setup

No additional setup required! The frontend automatically:
- Checks AI unlock status
- Displays lock indicators on AI buttons
- Stores tokens in sessionStorage
- Clears tokens when browser closes

## Usage Guide

### For End Users

#### 1. Open Settings

Click the Settings button (⚙️) in the top navigation.

#### 2. Unlock AI Features

In the Settings modal, you'll see:
- **Locked state**: Amber warning showing "AI features are locked"
- Enter the password configured by your administrator
- Click "Unlock AI Features"
- Success message: "AI features unlocked successfully!"

#### 3. Use AI Features

Once unlocked, you can:
- **AI Polish**: Click the "AI Polish" button in Writing mode to polish selected text or entire document
- **AI Compose**: Click the Bot icon (🤖) next to any tag to generate a paragraph from notes

Visual indicators:
- **Unlocked**: Purple icons (✨ Sparkles for Polish, 🤖 Bot for Compose)
- **Locked**: Gray lock icons (🔒)

#### 4. Lock AI Features (Optional)

To lock AI features again:
- Open Settings
- Click "Lock AI Features"
- Confirmation: "AI features locked"

#### 5. Session Expiry

- Sessions expire after **24 hours**
- Sessions are automatically cleared when you close the browser
- If your session expires, you'll need to unlock again

### For Administrators

#### Setting the Password

The AI access password is set via environment variable:

```bash
wrangler secret put AI_ACCESS_PASSWORD
# Enter: your-secure-password-here
```

**Password Best Practices:**
- Use a strong, unique password
- Share password securely with authorized users
- Rotate password regularly
- Use different passwords for dev/staging/production

#### Rotating the Password

To change the password:

```bash
# Update the password
wrangler secret put AI_ACCESS_PASSWORD
# Enter new password

# Redeploy
wrangler deploy

# All existing sessions will be invalidated
# Users must unlock again with new password
```

#### Monitoring Usage

Check Cloudflare Workers logs for AI access:
```bash
wrangler tail
```

Look for:
- `POST /api/ai/unlock` - Unlock attempts
- `POST /api/ai/polish` - Polish requests
- `POST /api/ai/compose` - Compose requests
- 401 errors - Failed authentication attempts

## API Reference

### Unlock Endpoint

**POST** `/api/ai/unlock`

Request:
```json
{
  "password": "your-password-here"
}
```

Success Response (200):
```json
{
  "token": "abc123...xyz",
  "expires_at": "2025-11-29T12:00:00.000Z"
}
```

Error Responses:
- `400` - Missing password
- `401` - Incorrect password
- `500` - AI access password not configured

### Protected AI Endpoints

All AI endpoints require `X-AI-Token` header:

**POST** `/api/ai/polish`
**POST** `/api/ai/compose`

Request Headers:
```
Content-Type: application/json
X-AI-Token: abc123...xyz
```

Error Responses:
- `401` - Token missing, invalid, or expired

## Implementation Details

### Backend Components

#### 1. AI Authentication Utility (`backend/src/utils/aiAuth.ts`)

```typescript
// Generate session token from password
export async function generateAIToken(password: string): Promise<string>

// Verify password matches configured password
export function verifyPassword(inputPassword: string, correctPassword: string): boolean

// Verify token is valid for today
export async function verifyAIToken(token: string, correctPassword: string): Promise<boolean>
```

**Token Generation Algorithm:**
- Combines password with daily salt (timestamp)
- Uses SHA-256 hash
- Tokens are valid for 24 hours
- Different tokens generated each day

#### 2. AI Routes (`backend/src/routes/ai.ts`)

**Middleware:**
```typescript
async function requireAIAuth(c: any, next: any)
```
- Checks for `X-AI-Token` header
- Validates token against configured password
- Returns 401 if invalid

**Endpoints:**
- `POST /api/ai/unlock` - Password verification and token generation
- `POST /api/ai/polish` - Protected by middleware
- `POST /api/ai/compose` - Protected by middleware

#### 3. Environment Interface (`backend/src/index.ts`)

```typescript
export interface Env {
  // ... existing MongoDB config
  OPENAI_BASE_URL?: string;
  OPENAI_API_KEY: string;
  OPENAI_MODEL?: string;
  AI_ACCESS_PASSWORD: string;
}
```

### Frontend Components

#### 1. AI Auth Utility (`frontend/utils/aiAuth.ts`)

```typescript
// Store token in sessionStorage
export function storeAIToken(token: string, expiresAt: string): void

// Get token from sessionStorage (null if expired)
export function getAIToken(): string | null

// Clear token from sessionStorage
export function clearAIToken(): void

// Check if AI is unlocked
export function isAIUnlocked(): boolean
```

#### 2. API Client (`frontend/utils/api.ts`)

- Automatically adds `X-AI-Token` header to all requests
- Calls `getAIToken()` before each API call
- No manual token management needed

#### 3. Settings Modal (`frontend/components/SettingsModal.tsx`)

**Locked State:**
- Amber warning badge
- Password input field
- "Unlock AI Features" button
- Error display for incorrect password

**Unlocked State:**
- Green success badge
- "Lock AI Features" button
- Session expiry information

#### 4. Writing Pane (`frontend/components/WritingPane.tsx`)

**AI Polish Button:**
- Purple when unlocked, gray when locked
- Sparkles icon (✨) when unlocked, lock icon (🔒) when locked
- Shows alert if clicked while locked

**AI Compose Buttons (per tag):**
- Purple bot icon (🤖) when unlocked
- Gray lock icon (🔒) when locked
- Shows alert if clicked while locked

## Security Considerations

### What's Secured

✅ **API Key Protection**
- Stored in Cloudflare Workers environment (encrypted at rest)
- Never transmitted to client
- Never exposed in responses
- Only used server-side

✅ **Access Control**
- Password required to generate token
- Tokens expire after 24 hours
- Tokens cleared when browser closes
- Invalid tokens rejected by middleware

✅ **Network Security**
- All traffic over HTTPS (Cloudflare)
- Tokens sent via headers, not URL params
- CORS configured to allow only necessary headers

### What's NOT Secured Against

⚠️ **Shared Sessions**
- If multiple users share the same browser session, they can all use AI
- Solution: Lock AI when done, or use separate browser profiles

⚠️ **Browser Extensions**
- Malicious extensions could read sessionStorage
- Solution: Use trusted browser, disable untrusted extensions

⚠️ **Local Network Attacks**
- If attacker has access to your computer, they could steal token
- Solution: Lock screen when away, use device encryption

⚠️ **Brute Force Password Attacks**
- No rate limiting on unlock endpoint
- Solution: Use strong password, monitor logs for suspicious activity

## Troubleshooting

### Issue: "AI access password not configured"

**Cause:** `AI_ACCESS_PASSWORD` environment variable not set

**Solution:**
```bash
cd backend
wrangler secret put AI_ACCESS_PASSWORD
wrangler deploy
```

### Issue: "Incorrect password"

**Cause:** Wrong password entered

**Solution:**
- Verify password with administrator
- Check for typos (passwords are case-sensitive)
- Ensure password was set correctly in Cloudflare

### Issue: "Invalid or expired AI token"

**Cause:** Token expired (24 hours passed) or browser was closed

**Solution:**
- Unlock AI again in Settings
- Token is automatically refreshed

### Issue: "AI not configured" / "Failed to polish text"

**Cause:** `OPENAI_API_KEY` environment variable not set

**Solution:**
```bash
cd backend
wrangler secret put OPENAI_API_KEY
wrangler deploy
```

### Issue: AI buttons show lock icon but I unlocked

**Cause:** Frontend state not updated

**Solution:**
- Close and reopen Settings modal
- Refresh the page
- Check browser console for errors

## Migration from Old Settings API

### Old Approach (Insecure)

Before this update:
- API keys stored in database
- Retrieved via `GET /api/settings`
- Transmitted over network (even with HTTPS)
- Could be accessed by anyone with API access

### New Approach (Secure)

After this update:
- API keys stored in environment variables
- Never transmitted over network
- Password-protected access control
- Session-based tokens

### Migration Steps

1. **Export existing AI config** (if you had it configured):
   ```bash
   # Get current config from database
   curl https://your-api.com/api/settings
   # Save the api_key, base_url, model values
   ```

2. **Set in Cloudflare Workers**:
   ```bash
   wrangler secret put OPENAI_API_KEY
   # Enter the api_key value

   wrangler secret put OPENAI_BASE_URL
   # Enter the base_url value (or use default)

   wrangler secret put OPENAI_MODEL
   # Enter the model value (or use default)

   wrangler secret put AI_ACCESS_PASSWORD
   # Set your new password
   ```

3. **Optional: Clean up database** (old AI config no longer used):
   ```bash
   # MongoDB Atlas Data API or MongoDB Shell
   db.settings.deleteOne({ key: 'ai_config' })
   ```

4. **Deploy and test**:
   ```bash
   wrangler deploy
   ```

## Development vs Production

### Development Setup

Use `.dev.vars` for local development:

```bash
# backend/.dev.vars
MONGODB_DATA_API_URL=...
MONGODB_API_KEY=...
MONGODB_DATA_SOURCE=...
MONGODB_DATABASE=...

# AI Configuration
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_API_KEY=sk-...your-dev-key...
OPENAI_MODEL=gpt-4
AI_ACCESS_PASSWORD=dev-password-123

```

**Run locally:**
```bash
cd backend
wrangler dev
```

### Production Setup

Use secrets for production:

```bash
# Set all secrets
wrangler secret put OPENAI_API_KEY
wrangler secret put AI_ACCESS_PASSWORD

# Deploy
wrangler deploy
```

**Use different passwords for dev/staging/prod!**

## Comparison with Other Solutions

| Approach | Security | Flexibility | Complexity |
|----------|----------|-------------|------------|
| **Environment Variables + Password** (Current) | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐ |
| Database Storage + Masked Responses | ⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐ |
| Environment Variables Only | ⭐⭐⭐⭐⭐ | ⭐⭐ | ⭐⭐ |
| Encrypted Database Storage | ⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ |

**Why this approach:**
- Maximum security: API key never leaves server
- Access control: Only authorized users via password
- Simple setup: Just environment variables
- No database overhead: Stateless token validation
- Perfect for single-deployment use case

## Summary

✅ **Secure API Key Storage** - Environment variables, never transmitted
✅ **Password Protection** - Only authorized users can access AI
✅ **Session Management** - 24-hour expiry, browser-session-based
✅ **Visual Feedback** - Lock indicators on all AI buttons
✅ **Easy Setup** - Just set two secrets in Cloudflare Workers

**Setup in 3 steps:**
1. `wrangler secret put OPENAI_API_KEY`
2. `wrangler secret put AI_ACCESS_PASSWORD`
3. `wrangler deploy`

**Use in 2 steps:**
1. Open Settings → Enter password → Unlock
2. Use AI features (polish, compose)

That's it! Your AI features are now secure and password-protected.
