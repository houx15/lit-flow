// Metadata Fetcher: Extract article metadata from URLs
// Supports: DOI, arXiv, Crossref API

import { MetadataFetchResponse } from '../models/types';

/**
 * Extracts DOI from URL
 * Supports: doi.org, dx.doi.org, and DOI in URL path
 */
export function extractDOI(url: string): string | null {
  try {
    const urlObj = new URL(url);

    // Direct DOI URLs
    if (urlObj.hostname === 'doi.org' || urlObj.hostname === 'dx.doi.org') {
      return urlObj.pathname.substring(1); // Remove leading /
    }

    // DOI in path (e.g., /doi/10.1234/example)
    const doiMatch = url.match(/\/doi\/(10\.\d{4,}\/[^\s]+)/);
    if (doiMatch) {
      return doiMatch[1];
    }

    // DOI pattern in URL
    const doiPattern = url.match(/10\.\d{4,}\/[^\s]+/);
    if (doiPattern) {
      return doiPattern[0];
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Extracts arXiv ID from URL
 */
export function extractArxivId(url: string): string | null {
  const match = url.match(/arxiv\.org\/(?:abs|pdf)\/(\d+\.\d+)/);
  return match ? match[1] : null;
}

/**
 * Fetches metadata from Crossref API using DOI
 */
export async function fetchCrossrefMetadata(doi: string): Promise<MetadataFetchResponse> {
  try {
    const response = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
      headers: {
        'User-Agent': 'LitFlow/1.0 (mailto:support@litflow.app)',
      },
    });

    if (!response.ok) {
      throw new Error(`Crossref API error: ${response.status}`);
    }

    const data = await response.json();
    const work = data.message;

    return {
      title: work.title?.[0] || undefined,
      authors:
        work.author?.map((a: any) => `${a.given || ''} ${a.family || ''}`.trim()) || undefined,
      year: work.published?.['date-parts']?.[0]?.[0] || undefined,
      journal: work['container-title']?.[0] || undefined,
      doi: work.DOI || doi,
    };
  } catch (error) {
    console.error('Crossref fetch error:', error);
    return {};
  }
}

/**
 * Fetches metadata from arXiv API
 */
export async function fetchArxivMetadata(arxivId: string): Promise<MetadataFetchResponse> {
  try {
    const response = await fetch(`http://export.arxiv.org/api/query?id_list=${arxivId}`);

    if (!response.ok) {
      throw new Error(`arXiv API error: ${response.status}`);
    }

    const xml = await response.text();

    // Parse XML (simple extraction, may need improvement)
    const titleMatch = xml.match(/<title>([^<]+)<\/title>/);
    const yearMatch = xml.match(/<published>(\d{4})/);

    // Extract authors (simplified)
    const authorMatches = xml.matchAll(/<name>([^<]+)<\/name>/g);
    const authors = Array.from(authorMatches, m => m[1]).slice(1); // Skip first (feed title)

    return {
      title: titleMatch?.[1]?.trim(),
      authors: authors.length > 0 ? authors : undefined,
      year: yearMatch ? parseInt(yearMatch[1]) : undefined,
      journal: 'arXiv',
    };
  } catch (error) {
    console.error('arXiv fetch error:', error);
    return {};
  }
}

/**
 * Main metadata fetcher
 * Priority: DOI -> Crossref -> arXiv -> Empty
 */
export async function fetchMetadata(url: string): Promise<MetadataFetchResponse> {
  // Try DOI first
  const doi = extractDOI(url);
  if (doi) {
    const metadata = await fetchCrossrefMetadata(doi);
    if (metadata.title) {
      return metadata;
    }
  }

  // Try arXiv
  if (url.includes('arxiv.org')) {
    const arxivId = extractArxivId(url);
    if (arxivId) {
      const metadata = await fetchArxivMetadata(arxivId);
      if (metadata.title) {
        return metadata;
      }
    }
  }

  // No metadata found
  return {};
}
