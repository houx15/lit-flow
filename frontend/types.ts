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
}

export interface TagNode {
  id?: string;
  name: string;
  children: TagNode[];
  notes?: Note[]; // Populated during runtime for Writing view
}

export interface Project {
  id: string;
  name: string;
  description: string;
  created_at?: string;
  updated_at?: string;
}

export interface Writing {
  id: string;
  content: string;
  project_id?: string;
}

// Simulated API Response types
export interface ParseResult {
  article: Article;
  notes: Note[];
}