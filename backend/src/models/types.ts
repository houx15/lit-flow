// Database Models & TypeScript Interfaces

export interface Project {
  id?: number;
  user_id: string;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface Tag {
  id?: number;
  user_id: string;
  project_id: number;
  name: string;
  lft: number;
  rgt: number;
  depth: number;
  created_at: string;
}

export interface Article {
  id?: number;
  user_id: string;
  project_id: number;
  url: string;
  title: string;
  authors: string[]; // Stored as JSON string in DB
  year?: number;
  journal?: string;
  doi?: string;
  created_at: string;
  updated_at: string;
}

export interface Note {
  id?: number;
  user_id: string;
  project_id: number;
  article_id: number;
  content: string;
  order: number;
  created_at: string;
  updated_at: string;
  tags?: Tag[]; // Populated for API responses
}

export interface NoteTag {
  note_id: number;
  tag_id: number;
}

export interface Writing {
  id?: number;
  user_id: string;
  project_id: number;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface Settings {
  id?: number;
  user_id: string;
  key: string;
  value: any; // Stored as JSON string in DB
}

// API Request/Response Types

export interface CreateProjectRequest {
  name: string;
  description: string;
}

export interface UpdateProjectRequest {
  name?: string;
  description?: string;
}

export interface UpdateTagsRequest {
  markdown: string;
}

export interface UpdateTagsResponse {
  success: boolean;
  warnings: TagWarning[];
}

export interface TagWarning {
  tag: string;
  note_count: number;
  message: string;
}

export interface CreateArticleRequest {
  url: string;
  title: string;
  authors: string[];
  year?: number;
  journal?: string;
  doi?: string;
  notes_raw: string;
}

export interface UpdateArticleRequest {
  url?: string;
  title?: string;
  authors?: string[];
  year?: number;
  journal?: string;
  doi?: string;
  notes_raw?: string;
}

export interface ArticleResponse {
  article: Article;
  notes: Note[];
  warnings: NoteWarning[];
}

export interface NoteWarning {
  note_index: number;
  unknown_tags: string[];
}

export interface NoteWithArticle extends Note {
  article: {
    id: number;
    title: string;
    authors: string[];
    year?: number;
  };
  tags?: Tag[]; // Populated for frontend
}

export interface TagTreeNode {
  tag: {
    id: number;
    name: string;
    depth: number;
  };
  notes: NoteWithArticle[];
  children: TagTreeNode[];
}

export interface NotesByTagsResponse {
  tree: TagTreeNode[];
  uncategorized: NoteWithArticle[];
}

export interface UpdateWritingRequest {
  content: string;
  project_id: number; // Added project_id
}

export interface AIPolishRequest {
  text: string;
  instruction: string;
}

export interface AIPolishResponse {
  result: string;
}

export interface AIComposeRequest {
  tag_id: number;
  project_id: number;
}

export interface AIComposeResponse {
  result: string;
  notes_used: number;
}

export interface AIConfigRequest {
  base_url: string;
  api_key: string;
  model: string;
}

export interface MetadataFetchRequest {
  url: string;
}

export interface MetadataFetchResponse {
  title?: string;
  authors?: string[];
  year?: number;
  journal?: string;
  doi?: string;
}

// Internal Types

export interface ParsedNote {
  content: string;
  tag_names: string[];
}

export interface TagNode {
  name: string;
  children: TagNode[];
}

export interface NestedSetTag {
  name: string;
  lft: number;
  rgt: number;
  depth: number;
}