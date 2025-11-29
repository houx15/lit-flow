// Data Converters between Backend API format and Frontend format

import { Article, Note, Project, Writing } from '../types';

// Backend types (matching backend API responses)
interface BackendProject {
  id: number;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
}

interface BackendArticle {
  id: number;
  project_id: number;
  url: string;
  title: string;
  authors: string[];
  year?: number;
  journal?: string;
  created_at: string;
  updated_at: string;
}

interface BackendTag {
  id: number;
  name: string;
}

interface BackendNote {
  id: number;
  project_id: number;
  article_id: number;
  content: string;
  tags?: BackendTag[];
  order: number;
  created_at: string;
  updated_at: string;
}

interface BackendWriting {
  id: number;
  project_id: number;
  content: string;
  created_at: string;
  updated_at: string;
}

// Tag name lookup map
interface TagMap {
  [tagId: string]: string;
}

// Convert Backend Project to Frontend Project
export function convertProject(backendProject: BackendProject): Project {
  return {
    id: backendProject.id.toString(),
    name: backendProject.name,
    description: backendProject.description,
    created_at: backendProject.created_at,
    updated_at: backendProject.updated_at,
  };
}

// Convert Backend Note to Frontend Note
export function convertNote(
  backendNote: BackendNote,
  tagMap: TagMap, // Kept for compatibility but might be less used if tags are populated
  articleId?: string
): Note {
  // Use populated tags if available, otherwise fallback (though tags should be populated)
  const tags = backendNote.tags 
    ? backendNote.tags.map(t => t.name) 
    : [];

  return {
    id: backendNote.id.toString(),
    content: backendNote.content,
    tags: tags,
    articleId: articleId || backendNote.article_id.toString(),
  };
}

// Convert Backend Article to Frontend Article (with notes)
export function convertArticle(
  backendArticle: BackendArticle,
  backendNotes: BackendNote[],
  tagMap: TagMap
): Article {
  const notes = backendNotes
    .sort((a, b) => a.order - b.order)
    .map(note => convertNote(note, tagMap, backendArticle.id.toString()));

  return {
    id: backendArticle.id.toString(),
    title: backendArticle.title,
    url: backendArticle.url,
    authors: backendArticle.authors,
    year: backendArticle.year?.toString() || '',
    journal: backendArticle.journal || '',
    notes,
    // rawContent will be generated from article metadata + notes
  };
}

// Convert Backend Writing to Frontend Writing
export function convertWriting(backendWriting: BackendWriting | null): Writing {
  if (!backendWriting) {
    return {
      id: 'new',
      content: '',
    };
  }

  return {
    id: backendWriting.id.toString(),
    content: backendWriting.content,
    project_id: backendWriting.project_id.toString(),
  };
}

// Build tag map from tag tree markdown and backend tags
export function buildTagMap(backendTags: Array<{ id: number; name: string }>): TagMap {
  const map: TagMap = {};
  backendTags.forEach(tag => {
    map[tag.id.toString()] = tag.name;
  });
  return map;
}

// Generate raw content for article editing
export function articleToRaw(article: Article): string {
  const metadata = [
    `Title: ${article.title}`,
    `URL: ${article.url}`,
    article.authors.length > 0 ? `Authors: ${article.authors.join(', ')}` : '',
    article.year ? `Year: ${article.year}` : '',
    article.journal ? `Journal: ${article.journal}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  if (article.notes.length === 0) {
    return `${metadata}\n---\nWrite your first note here...\n> `;
  }

  const notesText = article.notes
    .map(note => {
      const tagLines = note.tags.map(tag => `> ${tag}`).join('\n');
      return `${note.content}\n${tagLines}`;
    })
    .join('\n---\n');

  return `${metadata}\n---\n${notesText}`;
}

// Parse raw content to extract metadata and notes text
export function parseRawContent(raw: string): {
  metadata: {
    title: string;
    url: string;
    authors: string[];
    year: string;
    journal: string;
  };
  notesRaw: string;
} {
  const sections = raw.split(/^---$/m);
  const metadataSection = sections[0] || '';
  const notesRaw = sections.slice(1).join('---');

  const metadata = {
    title: '',
    url: '',
    authors: [] as string[],
    year: '',
    journal: '',
  };

  const lines = metadataSection.split('\n');
  lines.forEach(line => {
    const titleMatch = line.match(/^Title:\s*(.+)$/i);
    if (titleMatch) metadata.title = titleMatch[1].trim();

    const urlMatch = line.match(/^URL:\s*(.+)$/i);
    if (urlMatch) metadata.url = urlMatch[1].trim();

    const authorsMatch = line.match(/^Authors?:\s*(.+)$/i);
    if (authorsMatch) {
      metadata.authors = authorsMatch[1]
        .split(',')
        .map(a => a.trim())
        .filter(Boolean);
    }

    const yearMatch = line.match(/^Year:\s*(.+)$/i);
    if (yearMatch) metadata.year = yearMatch[1].trim();

    const journalMatch = line.match(/^Journal:\s*(.+)$/i);
    if (journalMatch) metadata.journal = journalMatch[1].trim();
  });

  return { metadata, notesRaw };
}
