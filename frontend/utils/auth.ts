// Authentication utilities for frontend

const TOKEN_KEY = 'litflow_auth_token';
const USER_ID_KEY = 'litflow_user_id';

/**
 * Get stored authentication token
 */
export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

/**
 * Store authentication token
 */
export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

/**
 * Remove authentication token
 */
export function removeToken(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_ID_KEY);
}

/**
 * Get stored user ID
 */
export function getUserId(): string | null {
  return localStorage.getItem(USER_ID_KEY);
}

/**
 * Store user ID
 */
export function setUserId(userId: string): void {
  localStorage.setItem(USER_ID_KEY, userId);
}

/**
 * Check if user is authenticated
 */
export function isAuthenticated(): boolean {
  return !!getToken();
}

/**
 * Login with email and password
 */
export async function login(email: string, password: string): Promise<{ success: boolean; error?: string }> {
  try {
    const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8787';
    const response = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({ error: 'Login failed' }));
      return { success: false, error: data.error || 'Invalid credentials' };
    }

    const data = await response.json();
    setToken(data.token);
    setUserId(data.user_id);

    return { success: true };
  } catch (error) {
    console.error('Login error:', error);
    return { success: false, error: 'Network error. Please try again.' };
  }
}

/**
 * Register new user
 */
export async function register(email: string, password: string): Promise<{ success: boolean; error?: string }> {
  try {
    const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8787';
    const response = await fetch(`${API_URL}/api/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({ error: 'Registration failed' }));
      return { success: false, error: data.error || 'Registration failed' };
    }

    const data = await response.json();
    setToken(data.token);
    setUserId(data.user_id);

    return { success: true };
  } catch (error) {
    console.error('Register error:', error);
    return { success: false, error: 'Network error. Please try again.' };
  }
}

/**
 * Logout (remove token from storage)
 */
export function logout(): void {
  removeToken();
}

/**
 * Verify if current token is still valid
 */
export async function verifyToken(): Promise<boolean> {
  const token = getToken();
  if (!token) {
    return false;
  }

  try {
    const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8787';
    const response = await fetch(`${API_URL}/api/auth/verify`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      removeToken();
      return false;
    }

    const data = await response.json();
    return data.valid === true;
  } catch (error) {
    console.error('Token verification error:', error);
    removeToken();
    return false;
  }
}
