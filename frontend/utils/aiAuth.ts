// AI Authentication Utility for Frontend
// Manages AI unlock tokens in sessionStorage

const AI_TOKEN_KEY = 'ai_unlock_token';
const AI_TOKEN_EXPIRY_KEY = 'ai_unlock_expiry';

/**
 * Store AI unlock token in sessionStorage
 */
export function storeAIToken(token: string, expiresAt: string): void {
  sessionStorage.setItem(AI_TOKEN_KEY, token);
  sessionStorage.setItem(AI_TOKEN_EXPIRY_KEY, expiresAt);
}

/**
 * Get AI unlock token from sessionStorage
 * Returns null if not found or expired
 */
export function getAIToken(): string | null {
  const token = sessionStorage.getItem(AI_TOKEN_KEY);
  const expiry = sessionStorage.getItem(AI_TOKEN_EXPIRY_KEY);

  if (!token || !expiry) {
    return null;
  }

  // Check if token is expired
  if (new Date(expiry) < new Date()) {
    clearAIToken();
    return null;
  }

  return token;
}

/**
 * Clear AI unlock token from sessionStorage
 */
export function clearAIToken(): void {
  sessionStorage.removeItem(AI_TOKEN_KEY);
  sessionStorage.removeItem(AI_TOKEN_EXPIRY_KEY);
}

/**
 * Check if AI is currently unlocked (valid token exists)
 */
export function isAIUnlocked(): boolean {
  return getAIToken() !== null;
}
