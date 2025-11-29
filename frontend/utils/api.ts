// API Service for LitFlow Backend

import { Article, Project, Writing, Note } from '../types';
import { getAIToken } from './aiAuth';
import { getToken, removeToken } from './auth';

// API Configuration
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8787';

// Helper function for API calls
async function apiCall<T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;

  // Get authentication token
  const authToken = getToken();

  // Get AI token
  const aiToken = getAIToken();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...options?.headers as Record<string, string>,
  };

  // Add authentication token if available
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  // Add AI token if available
  if (aiToken) {
    headers['X-AI-Token'] = aiToken;
  }

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    // Handle 401 Unauthorized - token is invalid or expired
    if (response.status === 401) {
      removeToken(); // Clear invalid token
      window.location.href = '/'; // Redirect to login
      throw new Error('Unauthorized - Please login again');
    }

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(error.error || `HTTP ${response.status}: ${response.statusText}`);
    }

    return await response.json();
  } catch (error) {
    console.error(`API Error [${endpoint}]:`, error);
    throw error;
  }
}

// Project API
export const projectApi = {
  // GET /api/projects
  list: async (): Promise<{ projects: Project[] }> => {
    return apiCall('/api/projects');
  },

  // POST /api/projects
  create: async (data: { name: string; description?: string }): Promise<{ project: Project }> => {
    return apiCall('/api/projects', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // GET /api/projects/:id
  get: async (id: string): Promise<{ project: Project }> => {
    return apiCall(`/api/projects/${id}`);
  },

  // PUT /api/projects/:id
  update: async (id: string, data: { name?: string; description?: string }): Promise<{ project: Project }> => {
    return apiCall(`/api/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // DELETE /api/projects/:id
  delete: async (id: string): Promise<{ success: boolean }> => {
    return apiCall(`/api/projects/${id}`, {
      method: 'DELETE',
    });
  },
};

// Tag API
export const tagApi = {
  // GET /api/projects/:pid/tags
  get: async (projectId: string): Promise<{ markdown: string }> => {
    return apiCall(`/api/projects/${projectId}/tags`);
  },

  // GET /api/projects/:pid/tags/list - Get tags with IDs
  list: async (projectId: string): Promise<{ tags: Array<{ _id: string; name: string; lft: number; rgt: number; depth: number }> }> => {
    return apiCall(`/api/projects/${projectId}/tags/list`);
  },

  // PUT /api/projects/:pid/tags
  update: async (projectId: string, markdown: string): Promise<{ success: boolean; tags: any[] }> => {
    return apiCall(`/api/projects/${projectId}/tags`, {
      method: 'PUT',
      body: JSON.stringify({ markdown }),
    });
  },
};

// Article API
export const articleApi = {
  // GET /api/projects/:pid/articles
  list: async (projectId: string): Promise<{ articles: any[] }> => {
    return apiCall(`/api/projects/${projectId}/articles`);
  },

  // POST /api/projects/:pid/articles
  create: async (projectId: string, data: {
    title: string;
    url: string;
    authors: string[];
    year?: number;
    journal?: string;
    notes_raw: string;
  }): Promise<{ article: any; notes: any[]; warnings?: any[] }> => {
    return apiCall(`/api/projects/${projectId}/articles`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // GET /api/articles/:id
  get: async (id: string): Promise<{ article: any; notes: any[] }> => {
    return apiCall(`/api/articles/${id}`);
  },

  // PUT /api/articles/:id
  update: async (id: string, data: {
    title?: string;
    url?: string;
    authors?: string[];
    year?: number;
    journal?: string;
    notes_raw?: string;
  }): Promise<{ article: any; notes: any[]; warnings?: any[] }> => {
    return apiCall(`/api/articles/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // DELETE /api/articles/:id
  delete: async (id: string): Promise<{ success: boolean }> => {
    return apiCall(`/api/articles/${id}`, {
      method: 'DELETE',
    });
  },

  // POST /api/articles/metadata
  fetchMetadata: async (url: string): Promise<{
    title?: string;
    authors?: string[];
    year?: number;
    journal?: string;
  }> => {
    return apiCall('/api/articles/metadata', {
      method: 'POST',
      body: JSON.stringify({ url }),
    });
  },
};

// Writing API
export const writingApi = {
  // GET /api/projects/:pid/writing
  get: async (projectId: string): Promise<{ writing: Writing | null }> => {
    return apiCall(`/api/projects/${projectId}/writing`);
  },

  // PUT /api/projects/:pid/writing
  update: async (projectId: string, content: string): Promise<{ writing: Writing }> => {
    return apiCall(`/api/projects/${projectId}/writing`, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    });
  },
};

// AI API
export const aiApi = {
  // POST /api/ai/unlock
  unlock: async (password: string): Promise<{ token: string; expires_at: string }> => {
    return apiCall('/api/ai/unlock', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  },

  // POST /api/ai/polish
  polish: async (text: string, instruction: string = 'polish'): Promise<{ result: string }> => {
    return apiCall('/api/ai/polish', {
      method: 'POST',
      body: JSON.stringify({ text, instruction }),
    });
  },

  // POST /api/ai/compose
  compose: async (tagId: string, projectId: string): Promise<{ result: string; notes_used: number }> => {
    return apiCall('/api/ai/compose', {
      method: 'POST',
      body: JSON.stringify({ tag_id: tagId, project_id: projectId }),
    });
  },
};

// Settings API
export const settingsApi = {
  // GET /api/settings
  get: async (): Promise<{
    openai_api_key?: string;
    openai_base_url?: string;
    openai_model?: string;
  }> => {
    return apiCall('/api/settings');
  },

  // PUT /api/settings
  update: async (settings: {
    openai_api_key?: string;
    openai_base_url?: string;
    openai_model?: string;
  }): Promise<{ success: boolean }> => {
    return apiCall('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  },
};

// Combined data fetcher for initial load
export const fetchProjectData = async (projectId: string) => {
  try {
    const [projectRes, tagsRes, articlesRes, writingRes] = await Promise.all([
      projectApi.get(projectId),
      tagApi.get(projectId),
      articleApi.list(projectId),
      writingApi.get(projectId),
    ]);

    return {
      project: projectRes.project,
      tags: tagsRes.markdown,
      articles: articlesRes.articles,
      writing: writingRes.writing || {
        id: 'new',
        title: 'Untitled',
        content: '',
      },
    };
  } catch (error) {
    console.error('Error fetching project data:', error);
    throw error;
  }
};
