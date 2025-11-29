// AI Authentication Utility
// Handles token generation and verification for password-protected AI access

/**
 * Generate a session token from password
 * Simple approach: SHA256 hash of password + timestamp salt
 */
export async function generateAIToken(password: string): Promise<string> {
  const timestamp = Math.floor(Date.now() / (1000 * 60 * 60 * 24)); // Daily salt
  const data = `${password}-${timestamp}`;

  // Use Web Crypto API (available in Cloudflare Workers)
  const encoder = new TextEncoder();
  const dataBuffer = encoder.encode(data);
  const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);

  // Convert to hex string
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

  return hashHex;
}

/**
 * Verify if a password matches the configured password
 */
export function verifyPassword(inputPassword: string, correctPassword: string): boolean {
  return inputPassword === correctPassword;
}

/**
 * Verify if a token is valid (matches password token for today)
 */
export async function verifyAIToken(token: string, correctPassword: string): Promise<boolean> {
  const expectedToken = await generateAIToken(correctPassword);
  return token === expectedToken;
}
