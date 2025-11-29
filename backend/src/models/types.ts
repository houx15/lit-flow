// Database Models & TypeScript Interfaces

export interface Project {
  _id?: string;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface Tag {
  _id?: string;
  project_id: string;
  name: string;
  lft: number;
  rgt: number;
  depth: number;
  created_at: string;
}

export interface Article {
  _id?: string;
  project_id: string;
  url: string;
  title: string;
  authors: string[];
  year?: number;
  journal?: string;
  doi?: string;
  created_at: string;
  updated_at: string;
}

export interface Note {
  _id?: string;
  project_id: string;
  article_id: string;
  content: string;
  tag_ids: string[];
  order: number;
  created_at: string;
  updated_at: string;
}

export interface Writing {
  _id?: string;
  project_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface Settings {
  _id?: string;
  key: string;
  value: any;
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
    _id: string;
    title: string;
    authors: string[];
    year?: number;
  };
}

export interface TagTreeNode {
  tag: {
    _id: string;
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
}

export interface AIPolishRequest {
  text: string;
  instruction: string;
}

export interface AIPolishResponse {
  result: string;
}

export interface AIComposeRequest {
  tag_id: string;
  project_id: string;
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
