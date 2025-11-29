# AI Configuration Security - Recommendations

## Problem

Currently, AI configuration (including API keys) can be transferred over the network via the Settings API. This poses security risks:

❌ API keys transmitted in plain text
❌ Stored in database accessible via API
❌ Potential exposure in network logs
❌ Risk of interception (even with HTTPS)

## Recommended Solutions

### ⭐ Solution 1: Environment Variables (Best for Production)

**Store AI config in Cloudflare Workers environment variables, not in database.**

#### Implementation

**1. Backend Configuration**

Update `backend/wrangler.toml`:
```toml
[vars]
OPENAI_BASE_URL = "https://api.openai.com/v1"
OPENAI_MODEL = "gpt-4"

# Secrets (use wrangler secret put)
# OPENAI_API_KEY - set via: wrangler secret put OPENAI_API_KEY
```

**2. Set Secret via CLI:**
```bash
cd backend
wrangler secret put OPENAI_API_KEY
# Enter your API key when prompted
```

**3. Access in Code:**

```typescript
// backend/src/routes/ai.ts
app.post('/polish', async c => {
  try {
    const config: AIConfig = {
      base_url: c.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
      api_key: c.env.OPENAI_API_KEY,
      model: c.env.OPENAI_MODEL || 'gpt-4',
    };

    if (!config.api_key) {
      return c.json({ error: 'AI not configured' }, 500);
    }

    const result = await polishText(body, config);
    return c.json(result);
  } catch (error) {
    // ...
  }
});
```

**4. Remove Settings API for AI Config:**
- Remove `PUT /api/settings/ai` endpoint
- Remove AI config from database
- Remove Settings UI from frontend

**Benefits:**
✅ API key never transmitted over network
✅ Not stored in database
✅ Managed by Cloudflare (encrypted at rest)
✅ Can be different per environment (dev/prod)
✅ No risk of exposure via API

**Drawbacks:**
❌ Requires redeployment to change
❌ Admin must have access to Cloudflare
❌ Not suitable for multi-tenant (different API key per user)

---

### Solution 2: Backend-Only Storage (Moderate Security)

**Store config in database but never return API key via API.**

#### Implementation

**1. Mask API Key in GET Responses:**

```typescript
// backend/src/routes/settings.ts
app.get('/', async c => {
  const settings = await db.find<Settings>('settings', {});

  const settingsMap: Record<string, any> = {};
  for (const setting of settings) {
    if (setting.key === 'ai_config' && setting.value?.api_key) {
      // Mask the API key
      settingsMap[setting.key] = {
        ...setting.value,
        api_key: '***' + setting.value.api_key.slice(-4), // Show last 4 chars
      };
    } else {
      settingsMap[setting.key] = setting.value;
    }
  }

  return c.json({ settings: settingsMap });
});
```

**2. HTTPS Only:**

Ensure all traffic uses HTTPS (Cloudflare handles this automatically).

**3. Remove AI Config from Frontend:**

Don't show API key in Settings modal - only allow updating.

```typescript
// Frontend Settings Modal
<input
  type="password"
  placeholder="Enter new API key (or leave blank to keep current)"
/>
```

**Benefits:**
✅ API key masked in responses
✅ Admin can update via UI
✅ No deployment needed to change
✅ Supports multi-tenant

**Drawbacks:**
⚠️ API key still transmitted during PUT
⚠️ Stored in database (encrypted if MongoDB encryption enabled)
⚠️ Potential exposure during transmission

---

### Solution 3: Proxy Through Cloudflare (Advanced)

**Use Cloudflare's API Gateway or Edge Functions to proxy requests.**

#### Architecture

```
Frontend → Cloudflare Worker → OpenAI
            (with API key)
```

**API key stored in Worker environment, never exposed to client.**

#### Implementation

```typescript
// backend/src/routes/ai.ts
app.post('/polish', async c => {
  const body = await c.req.json();

  // Make request to OpenAI directly from worker
  const response = await fetch(
    `${c.env.OPENAI_BASE_URL}/chat/completions`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${c.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: c.env.OPENAI_MODEL,
        messages: [/* ... */],
      }),
    }
  );

  const data = await response.json();
  return c.json({ result: data.choices[0].message.content });
});
```

**Benefits:**
✅ API key never leaves server
✅ No database storage needed
✅ Full control over OpenAI requests
✅ Can add rate limiting, logging, etc.

**Drawbacks:**
❌ Requires code change to switch API key
❌ All requests go through worker (cost/latency)

---

### Solution 4: Encrypted Storage (If Database Required)

**Encrypt API key in database, decrypt only on server.**

#### Implementation

**1. Install Encryption Library:**
```bash
cd backend
npm install @cloudflare/workers-crypto
```

**2. Encrypt/Decrypt Functions:**

```typescript
// backend/src/utils/encryption.ts
const ENCRYPTION_KEY = 'your-encryption-key-from-env'; // Store in env

export async function encryptApiKey(apiKey: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(apiKey);

  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(ENCRYPTION_KEY),
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    data
  );

  // Combine IV and encrypted data
  const combined = new Uint8Array(iv.length + encrypted.byteLength);
  combined.set(iv);
  combined.set(new Uint8Array(encrypted), iv.length);

  return btoa(String.fromCharCode(...combined));
}

export async function decryptApiKey(encrypted: string): Promise<string> {
  // Reverse of encryption...
}
```

**3. Use in Routes:**

```typescript
// On save
const encrypted = await encryptApiKey(body.api_key);
await db.updateOne('settings', {
  filter: { key: 'ai_config' },
  update: { $set: { value: { ...config, api_key: encrypted } } },
});

// On use
const config = await db.findOne<Settings>('settings', { key: 'ai_config' });
const apiKey = await decryptApiKey(config.value.api_key);
```

**Benefits:**
✅ API key encrypted at rest
✅ Can update via UI
✅ Multi-tenant support

**Drawbacks:**
⚠️ Still transmitted during PUT (use HTTPS!)
⚠️ Encryption key management needed
⚠️ Complexity increases

---

## Recommended Approach

### For Single Deployment (Recommended)

**Use Solution 1: Environment Variables**

1. Remove Settings API for AI config
2. Configure via `wrangler.toml` and secrets
3. Simplify frontend (no AI settings UI)

### For Multi-Tenant / SaaS

**Use Solution 2 + 4: Masked Responses + Encrypted Storage**

1. Encrypt API keys in database
2. Mask in GET responses
3. Use HTTPS only
4. Add audit logging

### Current Implementation Fix (Quick Win)

**Minimal changes to improve security:**

```typescript
// 1. Mask API key in GET responses
app.get('/', async c => {
  const settings = /* ... */;

  if (settings.ai_config?.api_key) {
    settings.ai_config.api_key = '***' +
      settings.ai_config.api_key.slice(-4);
  }

  return c.json({ settings });
});

// 2. Don't return API key after PUT
app.put('/ai', async c => {
  // ... save config ...

  return c.json({
    success: true,
    config: {
      base_url: body.base_url,
      api_key: '***',  // Already doing this!
      model: body.model,
    },
  });
});

// 3. Frontend: Password input
<input type="password" name="api_key" />
```

---

## Implementation Plan

### Phase 1: Quick Fixes (Immediate)

✅ Already masking API key in PUT response
🔧 **TODO: Mask in GET response**
🔧 **TODO: Use password input in frontend**

### Phase 2: Environment Variables (Recommended)

**Steps:**

1. **Update Env Type** (`backend/src/index.ts`):
```typescript
export interface Env {
  MONGODB_DATA_API_URL: string;
  MONGODB_API_KEY: string;
  MONGODB_DATA_SOURCE: string;
  MONGODB_DATABASE: string;
  // AI Config
  OPENAI_BASE_URL: string;
  OPENAI_API_KEY: string;
  OPENAI_MODEL: string;
}
```

2. **Update AI Routes** to use `c.env` instead of database

3. **Update `wrangler.toml`**:
```toml
[vars]
OPENAI_BASE_URL = "https://api.openai.com/v1"
OPENAI_MODEL = "gpt-4"
```

4. **Set Secret**:
```bash
wrangler secret put OPENAI_API_KEY
```

5. **Remove Settings API** for AI config

6. **Remove Frontend Settings UI** for AI config

### Phase 3: Encryption (If Multi-Tenant Needed)

Implement encrypted storage solution.

---

## Security Best Practices

### General
✅ Always use HTTPS (Cloudflare provides this)
✅ Never log API keys
✅ Never commit API keys to git
✅ Rotate keys regularly
✅ Use different keys for dev/prod

### Cloudflare Specific
✅ Use Wrangler Secrets for sensitive data
✅ Limit who has access to Cloudflare dashboard
✅ Enable audit logging
✅ Use separate API keys per environment

### MongoDB
✅ Enable MongoDB encryption at rest
✅ Use IP allowlisting
✅ Rotate MongoDB API keys
✅ Use read-only keys where possible

---

## Migration Guide

### Migrating to Environment Variables

**1. Export Current Config:**
```bash
# Get current config from database
curl https://your-api/api/settings | jq '.settings.ai_config'
```

**2. Set in Cloudflare:**
```bash
cd backend
wrangler secret put OPENAI_API_KEY
# Paste the API key
```

**3. Update Code:**
```typescript
// Remove database lookup
// const config = await db.findOne('settings', { key: 'ai_config' });

// Use environment
const config = {
  base_url: c.env.OPENAI_BASE_URL,
  api_key: c.env.OPENAI_API_KEY,
  model: c.env.OPENAI_MODEL,
};
```

**4. Remove from Database:**
```bash
# Optional cleanup
db.settings.deleteOne({ key: 'ai_config' })
```

**5. Remove Frontend UI:**
- Delete Settings modal AI config section

---

## Comparison Table

| Solution | Security | Flexibility | Complexity | Multi-Tenant |
|----------|----------|-------------|------------|--------------|
| Env Variables | ⭐⭐⭐⭐⭐ | ⭐⭐ | ⭐⭐ | ❌ |
| Masked Storage | ⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐ | ✅ |
| Proxy Pattern | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐⭐ | ❌ |
| Encrypted Storage | ⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ✅ |

---

## Recommendation Summary

**For your use case (single deployment), I recommend:**

### Use Environment Variables (Solution 1)

**Why:**
- Highest security - API key never transmitted
- Simplest for single deployment
- Cloudflare best practice
- Zero database overhead
- Easy to manage

**Implementation:**
1. Add secrets to `wrangler.toml`
2. Update AI routes to use `c.env`
3. Remove Settings API for AI
4. Remove frontend Settings UI for AI

**Deployment:**
```bash
cd backend
wrangler secret put OPENAI_API_KEY
wrangler deploy
```

This completely eliminates the network transfer risk!

Would you like me to implement this solution?
