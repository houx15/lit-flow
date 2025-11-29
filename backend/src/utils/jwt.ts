// JWT Token Utilities for Authentication

export interface TokenPayload {
  user_id: string;
  iat: number;
  exp: number;
}

/**
 * Generate a JWT token for a user
 * @param user_id - The user ID to encode in the token
 * @param secret - JWT secret key
 * @returns JWT token string
 */
export async function generateToken(user_id: string, secret: string): Promise<string> {
  const header = {
    alg: 'HS256',
    typ: 'JWT'
  };

  const payload: TokenPayload = {
    user_id,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7, // 7 days
  };

  const encodedHeader = btoa(JSON.stringify(header));
  const encodedPayload = btoa(JSON.stringify(payload));
  const unsignedToken = `${encodedHeader}.${encodedPayload}`;

  const signature = await sign(unsignedToken, secret);
  return `${unsignedToken}.${signature}`;
}

/**
 * Verify and decode a JWT token
 * @param token - JWT token to verify
 * @param secret - JWT secret key
 * @returns Token payload if valid, null otherwise
 */
export async function verifyToken(token: string, secret: string): Promise<TokenPayload | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return null;
    }

    const [encodedHeader, encodedPayload, signature] = parts;
    const unsignedToken = `${encodedHeader}.${encodedPayload}`;

    // Verify signature
    const expectedSignature = await sign(unsignedToken, secret);
    if (signature !== expectedSignature) {
      return null;
    }

    // Decode and validate payload
    const payload = JSON.parse(atob(encodedPayload)) as TokenPayload;

    // Check expiration
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
      return null; // Token expired
    }

    return payload;
  } catch (error) {
    console.error('Token verification error:', error);
    return null;
  }
}

/**
 * Sign data with HMAC-SHA256
 */
async function sign(data: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(data)
  );

  return btoa(String.fromCharCode(...new Uint8Array(signature)));
}
