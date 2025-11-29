# AI Access Control - Password Protection

## Concept

**Problem:** AI config stored in environment variables, but multiple users can access the app.

**Solution:** Password-protected AI access
- Admin sets a password in environment variables
- Users must enter password to "unlock" AI features
- Password verified by backend, session stored in frontend
- AI features disabled until unlocked

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Environment Variables                 │
│  OPENAI_API_KEY=sk-...  (secret)                            │
│  OPENAI_BASE_URL=https://api.openai.com/v1                  │
│  OPENAI_MODEL=gpt-4                                          │
│  AI_ACCESS_PASSWORD=your-secure-password  (secret)           │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│                         Backend API                          │
│  POST /api/ai/unlock                                         │
│    { password: "user-input" }                                │
│    → Verify against AI_ACCESS_PASSWORD                       │
│    → Return { success: true, token: "session-token" }        │
│                                                               │
│  POST /api/ai/polish                                         │
│    Header: X-AI-Token: "session-token"                       │
│    → Verify token                                            │
│    → If valid: Process AI request                            │
│    → If invalid: Return 403 Forbidden                        │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│                         Frontend                             │
│  Settings Modal:                                             │
│    [Password Input] [Unlock AI] ← User enters password      │
│                                                               │
│  AI Buttons:                                                 │
│    If unlocked: Work normally                                │
│    If locked: Alert "Please unlock AI in Settings first"    │
│                                                               │
│  Session Storage:                                            │
│    aiToken: "session-token" (persists until logout/refresh) │
└─────────────────────────────────────────────────────────────┘
```

## Implementation

### Backend

#### 1. Environment Variables

**`backend/wrangler.toml`:**
```toml
[vars]
OPENAI_BASE_URL = "https://api.openai.com/v1"
OPENAI_MODEL = "gpt-4"

# Secrets (set via wrangler secret put)
# OPENAI_API_KEY
# AI_ACCESS_PASSWORD
```

**Set secrets:**
```bash
cd backend
wrangler secret put OPENAI_API_KEY
# Enter: sk-...

wrangler secret put AI_ACCESS_PASSWORD
# Enter: your-secure-password
```

#### 2. Simple Token System

**`backend/src/utils/aiAuth.ts`:**
```typescript
import { createHash } from 'crypto';

// Generate a simple token from password + timestamp
export function generateAIToken(password: string): string {
  const timestamp = Date.now();
  const hash = createHash('sha256')
    .update(`${password}:${timestamp}`)
    .digest('hex');

  // Token format: timestamp:hash
  return `${timestamp}:${hash}`;
}

// Verify token (valid for 24 hours)
export function verifyAIToken(token: string, correctPassword: string): boolean {
  try {
    const [timestampStr, providedHash] = token.split(':');
    const timestamp = parseInt(timestampStr);

    // Check if token expired (24 hours)
    const now = Date.now();
    const twentyFourHours = 24 * 60 * 60 * 1000;
    if (now - timestamp > twentyFourHours) {
      return false;
    }

    // Verify hash
    const expectedHash = createHash('sha256')
      .update(`${correctPassword}:${timestamp}`)
      .digest('hex');

    return expectedHash === providedHash;
  } catch {
    return false;
  }
}

// Verify password
export function verifyPassword(input: string, correct: string): boolean {
  return input === correct;
}
```

#### 3. Unlock Endpoint

**`backend/src/routes/ai.ts`:**
```typescript
import { verifyPassword, generateAIToken, verifyAIToken } from '../utils/aiAuth';

// POST /api/ai/unlock - Unlock AI access with password
app.post('/unlock', async c => {
  try {
    const body = await c.req.json<{ password: string }>();

    if (!body.password) {
      return c.json({ error: 'Password is required' }, 400);
    }

    const correctPassword = c.env.AI_ACCESS_PASSWORD;

    if (!correctPassword) {
      return c.json({ error: 'AI access not configured' }, 500);
    }

    // Verify password
    if (!verifyPassword(body.password, correctPassword)) {
      return c.json({ error: 'Invalid password' }, 401);
    }

    // Generate token
    const token = generateAIToken(correctPassword);

    return c.json({
      success: true,
      token,
      expiresIn: 24 * 60 * 60 // 24 hours in seconds
    });
  } catch (error) {
    console.error('Error unlocking AI:', error);
    return c.json({ error: 'Failed to unlock AI' }, 500);
  }
});

// Middleware to verify AI token
async function verifyAIAccess(c: Context, next: Next) {
  const token = c.req.header('X-AI-Token');

  if (!token) {
    return c.json({ error: 'AI access locked. Please unlock in Settings.' }, 403);
  }

  const correctPassword = c.env.AI_ACCESS_PASSWORD;
  if (!correctPassword) {
    return c.json({ error: 'AI not configured' }, 500);
  }

  if (!verifyAIToken(token, correctPassword)) {
    return c.json({ error: 'AI access expired or invalid. Please unlock again.' }, 403);
  }

  await next();
}

// Apply middleware to AI endpoints
app.post('/polish', verifyAIAccess, async c => {
  // ... existing polish logic
});

app.post('/compose', verifyAIAccess, async c => {
  // ... existing compose logic
});
```

#### 4. Update Env Interface

**`backend/src/index.ts`:**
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
  AI_ACCESS_PASSWORD: string; // ← New
}
```

### Frontend

#### 1. AI Auth Service

**`frontend/utils/aiAuth.ts`:**
```typescript
const AI_TOKEN_KEY = 'litflow_ai_token';

export function saveAIToken(token: string): void {
  sessionStorage.setItem(AI_TOKEN_KEY, token);
}

export function getAIToken(): string | null {
  return sessionStorage.getItem(AI_TOKEN_KEY);
}

export function clearAIToken(): void {
  sessionStorage.removeItem(AI_TOKEN_KEY);
}

export function isAIUnlocked(): boolean {
  return !!getAIToken();
}
```

#### 2. Update API Client

**`frontend/utils/api.ts`:**
```typescript
import { getAIToken } from './aiAuth';

// AI API
export const aiApi = {
  // POST /api/ai/unlock
  unlock: async (password: string): Promise<{ success: boolean; token: string; expiresIn: number }> => {
    return apiCall('/api/ai/unlock', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  },

  // POST /api/ai/polish
  polish: async (text: string, instruction: string = 'polish'): Promise<{ result: string }> => {
    const token = getAIToken();
    if (!token) {
      throw new Error('AI not unlocked');
    }

    return apiCall('/api/ai/polish', {
      method: 'POST',
      headers: {
        'X-AI-Token': token,
      },
      body: JSON.stringify({ text, instruction }),
    });
  },

  // POST /api/ai/compose
  compose: async (tagId: string, projectId: string): Promise<{ result: string; notes_used: number }> => {
    const token = getAIToken();
    if (!token) {
      throw new Error('AI not unlocked');
    }

    return apiCall('/api/ai/compose', {
      method: 'POST',
      headers: {
        'X-AI-Token': token,
      },
      body: JSON.stringify({ tag_id: tagId, project_id: projectId }),
    });
  },
};
```

#### 3. Settings Modal with AI Unlock

**`frontend/components/SettingsModal.tsx`:**
```typescript
import { useState } from 'react';
import { Lock, Unlock, AlertCircle, Check } from 'lucide-react';
import { aiApi } from '../utils/api';
import { saveAIToken, isAIUnlocked, clearAIToken } from '../utils/aiAuth';

const SettingsModal = ({ isOpen, onClose }) => {
  const [aiPassword, setAiPassword] = useState('');
  const [aiUnlocked, setAiUnlocked] = useState(isAIUnlocked());
  const [unlockError, setUnlockError] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  const handleUnlockAI = async () => {
    if (!aiPassword.trim()) {
      setUnlockError('Please enter password');
      return;
    }

    setUnlocking(true);
    setUnlockError('');

    try {
      const result = await aiApi.unlock(aiPassword);
      saveAIToken(result.token);
      setAiUnlocked(true);
      setAiPassword('');
      alert('AI features unlocked successfully!');
    } catch (error: any) {
      setUnlockError(error.message || 'Invalid password');
      setAiUnlocked(false);
    } finally {
      setUnlocking(false);
    }
  };

  const handleLockAI = () => {
    clearAIToken();
    setAiUnlocked(false);
    setAiPassword('');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
        <h2 className="text-xl font-bold mb-4">Settings</h2>

        {/* AI Access Control Section */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-sm uppercase text-slate-600">
              AI Features
            </h3>
            {aiUnlocked ? (
              <span className="flex items-center text-green-600 text-sm">
                <Check className="w-4 h-4 mr-1" />
                Unlocked
              </span>
            ) : (
              <span className="flex items-center text-slate-400 text-sm">
                <Lock className="w-4 h-4 mr-1" />
                Locked
              </span>
            )}
          </div>

          {aiUnlocked ? (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <p className="text-sm text-green-800 mb-3">
                AI features are currently unlocked. You can use AI Polish and AI Compose.
              </p>
              <button
                onClick={handleLockAI}
                className="text-sm text-green-700 hover:text-green-900 font-medium flex items-center"
              >
                <Lock className="w-4 h-4 mr-1" />
                Lock AI Features
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Access Password
                </label>
                <input
                  type="password"
                  value={aiPassword}
                  onChange={(e) => setAiPassword(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleUnlockAI()}
                  placeholder="Enter password to unlock AI"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {unlockError && (
                <div className="flex items-center gap-2 text-red-600 text-sm bg-red-50 border border-red-200 rounded p-2">
                  <AlertCircle className="w-4 h-4" />
                  {unlockError}
                </div>
              )}

              <button
                onClick={handleUnlockAI}
                disabled={unlocking}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded-lg font-medium flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {unlocking ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                    Unlocking...
                  </>
                ) : (
                  <>
                    <Unlock className="w-4 h-4 mr-2" />
                    Unlock AI Features
                  </>
                )}
              </button>

              <p className="text-xs text-slate-500">
                Contact your administrator for the AI access password.
              </p>
            </div>
          )}
        </div>

        <button
          onClick={onClose}
          className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 py-2 px-4 rounded-lg font-medium"
        >
          Close
        </button>
      </div>
    </div>
  );
};

export default SettingsModal;
```

#### 4. Update WritingPane with Lock Check

**`frontend/components/WritingPane.tsx`:**
```typescript
import { isAIUnlocked } from '../utils/aiAuth';

const WritingPane = ({ ... }) => {
  // ... existing code ...

  const handlePolishText = async () => {
    // Check if AI is unlocked
    if (!isAIUnlocked()) {
      alert('AI features are locked. Please unlock in Settings first.');
      return;
    }

    // ... existing polish logic ...
  };

  const handleAIDraft = async (tagName: string, notes: EnrichedNote[]) => {
    if (notes.length === 0) return;

    // Check if AI is unlocked
    if (!isAIUnlocked()) {
      alert('AI features are locked. Please unlock in Settings first.');
      return;
    }

    // ... existing compose logic ...
  };

  // ... rest of component ...
};
```

#### 5. Visual Lock Indicator

Update AI buttons to show lock icon when locked:

```typescript
// Polish button
<button
  onClick={handlePolishText}
  disabled={aiLoading === 'polish'}
  className={`flex items-center px-3 py-1 text-xs font-medium ${
    isAIUnlocked()
      ? 'text-purple-600 bg-purple-50 hover:bg-purple-100'
      : 'text-slate-400 bg-slate-100 cursor-not-allowed'
  } rounded-full transition-colors`}
>
  {isAIUnlocked() ? (
    <Sparkles className="w-3 h-3 mr-1" />
  ) : (
    <Lock className="w-3 h-3 mr-1" />
  )}
  AI Polish
</button>

// Compose button (in TreeItem)
{notes.length > 0 && (
  <button
    onClick={(e) => {
      e.stopPropagation();
      handleAIDraft(node.name, notes);
    }}
    disabled={!isAIUnlocked() || aiLoading === `compose-${node.name}`}
    className={`ml-1 p-0.5 ${
      isAIUnlocked()
        ? 'text-purple-400 hover:text-purple-600 hover:bg-purple-50'
        : 'text-slate-300 cursor-not-allowed'
    } rounded transition-all`}
    title={
      isAIUnlocked()
        ? `Generate AI Draft for ${node.name}`
        : 'Unlock AI in Settings first'
    }
  >
    {isAIUnlocked() ? (
      <Bot className="w-3.5 h-3.5" />
    ) : (
      <Lock className="w-3.5 h-3.5" />
    )}
  </button>
)}
```

## Setup Instructions

### 1. Deploy Backend with Secrets

```bash
cd backend

# Set AI access password
wrangler secret put AI_ACCESS_PASSWORD
# Enter: your-secure-password-123

# Set OpenAI API key
wrangler secret put OPENAI_API_KEY
# Enter: sk-...

# Deploy
wrangler deploy
```

### 2. Update wrangler.toml

```toml
[vars]
OPENAI_BASE_URL = "https://api.openai.com/v1"
OPENAI_MODEL = "gpt-4"
```

### 3. Share Password

Give the AI access password only to authorized users.

## Security Benefits

✅ **API Key Protected**: Stored in environment, never transmitted
✅ **Access Controlled**: Only users with password can use AI
✅ **Session-Based**: Token expires after 24 hours
✅ **No Database**: No sensitive data in database
✅ **Simple**: Easy to understand and maintain
✅ **Flexible**: Can change password anytime via wrangler

## User Experience

### First Time User
1. Opens app → AI buttons show lock icons
2. Clicks AI button → Alert: "Please unlock AI in Settings first"
3. Goes to Settings → Enters password
4. AI unlocked → Can use AI features
5. Token stored in session → Persists until browser closed

### Authorized User
1. Opens app → Unlocks AI once in Settings
2. Uses AI features freely
3. Token expires after 24 hours → Must unlock again

### Unauthorized User
- No password → Cannot use AI features
- AI buttons show locked state
- No cost to admin

## Comparison with Other Solutions

| Aspect | This Solution | Settings API | No Protection |
|--------|--------------|--------------|---------------|
| API Key Security | ⭐⭐⭐⭐⭐ | ⭐⭐ | ⭐⭐⭐⭐⭐ |
| Access Control | ⭐⭐⭐⭐⭐ | ❌ | ❌ |
| Cost Protection | ⭐⭐⭐⭐⭐ | ❌ | ❌ |
| Setup Complexity | ⭐⭐⭐ | ⭐⭐ | ⭐⭐⭐⭐⭐ |
| User Experience | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ |

## Summary

✅ **Best of both worlds**: Environment variable security + access control
✅ **Simple implementation**: One password protects AI access
✅ **Cost control**: Only authorized users can use (and cost you) AI
✅ **No network transfer**: API key never leaves server
✅ **Session-based**: Convenient for authorized users

This is the perfect solution for your use case!
