// Data Converters between Backend API format and Frontend format

import { Article, Note, Project, Writing } from '../types';

// Backend types (matching backend API responses)
interface BackendProject {
  _id: string;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
}

interface BackendArticle {
  _id: string;
  project_id: string;
  url: string;
  title: string;
  authors: string[];
  year?: number;
  journal?: string;
  created_at: string;
  updated_at: string;
}

interface BackendNote {
  _id: string;
  project_id: string;
  article_id: string;
  content: string;
  tag_ids: string[];
  order: number;
  created_at: string;
  updated_at: string;
}

interface BackendWriting {
  _id: string;
  project_id: string;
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
    id: backendProject._id,
    name: backendProject.name,
    description: backendProject.description,
    _id: backendProject._id,
    created_at: backendProject.created_at,
    updated_at: backendProject.updated_at,
  };
}

// Convert Backend Note to Frontend Note
export function convertNote(
  backendNote: BackendNote,
  tagMap: TagMap,
  articleId?: string
): Note {
  return {
    id: backendNote._id,
    content: backendNote.content,
    tags: backendNote.tag_ids.map(id => tagMap[id] || 'Unknown Tag'),
    tag_ids: backendNote.tag_ids,
    articleId: articleId || backendNote.article_id,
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
    .map(note => convertNote(note, tagMap, backendArticle._id));

  return {
    id: backendArticle._id,
    _id: backendArticle._id,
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
    id: backendWriting._id,
    _id: backendWriting._id,
    content: backendWriting.content,
    project_id: backendWriting.project_id,
  };
}

// Build tag map from tag tree markdown and backend tags
export function buildTagMap(backendTags: Array<{ _id: string; name: string }>): TagMap {
  const map: TagMap = {};
  backendTags.forEach(tag => {
    map[tag._id] = tag.name;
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
