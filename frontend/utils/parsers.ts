import { Article, Note, TagNode } from '../types';

/**
 * Parses the Markdown List structure into a Tree
 */
export const parseTagTree = (markdown: string): TagNode[] => {
  const lines = markdown.split('\n').filter(line => line.trim().length > 0);
  const root: TagNode[] = [];
  const stack: { node: TagNode; level: number }[] = [];

  lines.forEach(line => {
    const match = line.match(/^(\s*)-\s+(.+)$/);
    if (!match) return;

    const indent = match[1].length; // 2 spaces per level usually
    const name = match[2].trim();
    const level = indent / 2; // Assuming 2-space indentation

    const newNode: TagNode = { name, children: [] };

    if (level === 0) {
      root.push(newNode);
      stack.length = 0; // Clear stack for new root
      stack.push({ node: newNode, level });
    } else {
      // Find parent
      while (stack.length > 0 && stack[stack.length - 1].level >= level) {
        stack.pop();
      }
      if (stack.length > 0) {
        stack[stack.length - 1].node.children.push(newNode);
        stack.push({ node: newNode, level });
      } else {
        // Fallback if indentation is weird, treat as root
        root.push(newNode);
        stack.push({ node: newNode, level });
      }
    }
  });

  return root;
};

/**
 * Parses the "Article Block" raw text into metadata and notes
 * Simulates the backend logic described in PRD
 */
export const parseArticleRaw = (rawText: string, existingId: string): Article => {
  const lines = rawText.split('\n');
  const metadata: any = {
    title: 'Untitled',
    authors: [],
    year: '',
    journal: '',
    url: ''
  };

  let contentStartIndex = 0;

  // 1. Extract Metadata (Simple Key-Value parsing until first separator)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line === '---') {
      contentStartIndex = i; // Separator found
      break;
    }
    
    if (line.toLowerCase().startsWith('title:')) metadata.title = line.substring(6).trim();
    else if (line.toLowerCase().startsWith('url:')) metadata.url = line.substring(4).trim();
    else if (line.toLowerCase().startsWith('authors:')) metadata.authors = line.substring(8).split(',').map(s => s.trim());
    else if (line.toLowerCase().startsWith('year:')) metadata.year = line.substring(5).trim();
    else if (line.toLowerCase().startsWith('journal:')) metadata.journal = line.substring(8).trim();
  }

  // If no separator found, assume all text is notes or metadata parsing failed slightly
  // But for this specific PRD, we assume the user follows the format or just enters notes
  
  const notesSection = lines.slice(contentStartIndex).join('\n');
  
  // 2. Split Notes by '---'
  const noteBlocks = notesSection.split(/^---$/m).map(b => b.trim()).filter(b => b.length > 0);

  const notes: Note[] = noteBlocks.map((block, index) => {
    // 3. Extract Tags using '> Tag1, Tag2' syntax at end of block
    const blockLines = block.split('\n');
    let content = block;
    let tags: string[] = [];

    // Check last non-empty line for tag indicator
    for (let j = blockLines.length - 1; j >= 0; j--) {
        const l = blockLines[j].trim();
        if (l === '') continue;
        if (l.startsWith('>')) {
            tags = l.substring(1).split(',').map(t => t.trim()).filter(t => t.length > 0);
            // Remove the tag line from content
            content = blockLines.slice(0, j).join('\n').trim();
            break;
        } else {
            // No tag line found at end
            break;
        }
    }

    return {
      id: `${existingId}-note-${Date.now()}-${index}`,
      content: content,
      tags: tags,
      articleId: existingId
    };
  });

  return {
    id: existingId,
    title: metadata.title,
    url: metadata.url,
    authors: metadata.authors.length > 0 ? metadata.authors : ['Unknown'],
    year: metadata.year || '2024',
    journal: metadata.journal,
    notes: notes,
    rawContent: rawText
  };
};

/**
 * Converts an Article object back to Raw Text for editing
 */

export const articleToRaw = (article: Article): string => {
  let raw = `Title: ${article.title}\n`;
  if (article.url) raw += `URL: ${article.url}\n`;
  if (article.authors.length) raw += `Authors: ${article.authors.join(', ')}\n`;
  if (article.year) raw += `Year: ${article.year}\n`;
  if (article.journal) raw += `Journal: ${article.journal}\n`;
  
  raw += '\n';         // 空行
  raw += '---\n\n';    // 👈 新增：metadata 与第一条 note 的分界线

  article.notes.forEach((note, index) => {
    if (index > 0) raw += '\n---\n\n'; // note 之间的分界
    raw += note.content;
    if (note.tags.length > 0) {
      raw += `\n> ${note.tags.join(', ')}`;
    }
  });

  return raw;
};