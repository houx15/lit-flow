export enum AppMode {
  READING = 'READING',
  WRITING = 'WRITING'
}

export interface Note {
  id: string;
  content: string;
  tags: string[]; // Stores tag names for UI display
  articleId?: string;
  articleCitation?: string; // Cache for writing view
  tag_ids?: string[]; // Backend tag IDs
}

export interface Article {
  id: string;
  title: string;
  url: string;
  authors: string[];
  year: string;
  journal: string;
  notes: Note[];
  rawContent?: string; // The text content used in Edit Mode
  _id?: string; // Backend MongoDB ID
}

export interface TagNode {
  name: string;
  children: TagNode[];
  notes?: Note[]; // Populated during runtime for Writing view
}

export interface Project {
  id: string;
  name: string;
  description: string;
  _id?: string; // Backend MongoDB ID
  created_at?: string;
  updated_at?: string;
}

export interface Writing {
  id: string;
  content: string;
  _id?: string; // Backend MongoDB ID
  project_id?: string;
}

// Simulated API Response types
export interface ParseResult {
  article: Article;
  notes: Note[];
}