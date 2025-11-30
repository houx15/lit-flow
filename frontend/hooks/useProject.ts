// Custom hook for managing project data with backend API

import { useState, useEffect, useCallback } from 'react';
import { Article, Project, Writing } from '../types';
import {
  projectApi,
  tagApi,
  articleApi,
  writingApi,
} from '../utils/api';
import { convertProject, convertArticle, convertWriting, buildTagMap, articleToRaw, parseRawContent } from '../utils/converters';

export interface UseProjectResult {
  // Data
  project: Project | null;
  tagMarkdown: string;
  articles: Article[];
  writing: Writing | null;
  tagMapping: Map<string, string> | null; // tag name -> tag id

  // Loading states
  loading: boolean;
  error: string | null;

  // Actions
  loadProject: (projectId: string) => Promise<void>;
  loadProjects: () => Promise<Project[]>;
  createProject: (name: string, description?: string) => Promise<Project>;
  updateTagMarkdown: (markdown: string) => Promise<void>;
  createArticle: (article: Partial<Article>) => Promise<Article>;
  updateArticle: (article: Article) => Promise<Article>;
  deleteArticle: (id: string) => Promise<void>;
  updateWriting: (content: string) => Promise<void>;
}

export function useProject(): UseProjectResult {
  const [project, setProject] = useState<Project | null>(null);
  const [tagMarkdown, setTagMarkdown] = useState<string>('');
  const [articles, setArticles] = useState<Article[]>([]);
  const [writing, setWriting] = useState<Writing | null>(null);
  const [tagMapping, setTagMapping] = useState<Map<string, string> | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Load all data for a project
  const loadProject = useCallback(async (projectId: string) => {
    setLoading(true);
    setError(null);

    try {
      // Fetch project data
      const [projectRes, tagsRes, tagsListRes] = await Promise.all([
        projectApi.get(projectId),
        tagApi.get(projectId),
        tagApi.list(projectId),
      ]);

      setProject(convertProject(projectRes.project));
      setTagMarkdown(tagsRes.markdown);

      // Build tag name -> ID mapping
      const mapping = new Map<string, string>();
      const idToNameMap = new Map<string, string>();
      tagsListRes.tags.forEach(tag => {
        mapping.set(tag.name, tag._id);
        idToNameMap.set(tag._id, tag.name);
      });
      setTagMapping(mapping);

      // Parse tags to build cache
      // We need to fetch the actual tag records to get IDs
      // For now, we'll use the articles endpoint which includes notes with resolved tags

      // Fetch articles with notes
      const articlesRes = await articleApi.list(projectId);

      // Build tag map from the backend tags (we need to get this from somewhere)
      // The articles response includes notes, but we need the tag list
      // Let's assume we can extract tags from the markdown or we need another endpoint

      // For now, convert articles directly
      const convertedArticles = articlesRes.articles.map((art: any) => {

        const notes = (art.notes || []).map((note: any) => ({
          id: note.id,
          content: note.content,
          tags: note.tags.map((t: any) => t.name),  // ✔ use backend tags
          tag_ids: note.tags.map((t: any) => t.id), // ✔ if needed
          articleId: art.id,
        }));
      
        const article: Article = {
          id: art.id,
          _id: art.id,
          title: art.title,
          url: art.url,
          authors: art.authors || [],
          year: art.year?.toString() || '',
          journal: art.journal || '',
          notes,
        };
      
        article.rawContent = articleToRaw(article);
      
        return article;
      });
      
      setArticles(convertedArticles);

      // Fetch writing
      const writingRes = await writingApi.get(projectId);
      setWriting(convertWriting(writingRes.writing));

    } catch (err: any) {
      console.error('Error loading project:', err);
      setError(err.message || 'Failed to load project');
    } finally {
      setLoading(false);
    }
  }, []);

  // Load list of projects
  const loadProjects = useCallback(async (): Promise<Project[]> => {
    try {
      const res = await projectApi.list();
      return res.projects.map(convertProject);
    } catch (err: any) {
      console.error('Error loading projects:', err);
      setError(err.message || 'Failed to load projects');
      return [];
    }
  }, []);

  // Create new project
  const createProject = useCallback(async (name: string, description = ''): Promise<Project> => {
    try {
      const res = await projectApi.create({ name, description });
      return convertProject(res.project);
    } catch (err: any) {
      console.error('Error creating project:', err);
      setError(err.message || 'Failed to create project');
      throw err;
    }
  }, []);

  // Update tag markdown
  const updateTagMarkdown = useCallback(async (markdown: string) => {
    if (!project) return;

    try {
      await tagApi.update(project.id, markdown);
      setTagMarkdown(markdown);

      // Refresh tag mapping to get IDs for any new tags
      const tagsListRes = await tagApi.list(project.id);
      const mapping = new Map<string, string>();
      tagsListRes.tags.forEach(tag => {
        console.log(tag)
        mapping.set(tag.name, tag.id);
      });
      setTagMapping(mapping);
    } catch (err: any) {
      console.error('Error updating tags:', err);
      setError(err.message || 'Failed to update tags');
      throw err;
    }
  }, [project]);

  // Create article
  const createArticle = useCallback(async (articleData: Partial<Article>): Promise<Article> => {
    if (!project) throw new Error('No project loaded');
  
    try {
      const rawContent = articleData.rawContent || '';
      const { metadata, notesRaw } = parseRawContent(rawContent);
  
      const res = await articleApi.create(project.id, {
        title: metadata.title || articleData.title || 'Untitled',
        url: metadata.url || articleData.url || '',
        authors: metadata.authors.length > 0 ? metadata.authors : (articleData.authors || []),
        year: metadata.year ? parseInt(metadata.year) : undefined,
        journal: metadata.journal || articleData.journal,
        notes_raw: notesRaw,
      });
  
      // warnings
      if (res.warnings?.length > 0) {
        const autoCreatedWarning = res.warnings.find((w: any) => w.note_index === -1);
        if (autoCreatedWarning?.unknown_tags?.length > 0) {
          alert(`Auto-created tags: ${autoCreatedWarning.unknown_tags.join(', ')}`);
        }
      }
  
      // ✔ 正确处理 notes
      const notes = (res.notes || []).map((note: any) => ({
        id: note.id,
        content: note.content,
        order: note.order,
  
        articleId: note.article_id,
  
        // 展示时使用 tag 名字
        tags: note.tags.map((t: any) => t.name),
  
        // 需要 tag ids 时用
        tag_ids: note.tags.map((t: any) => t.id),
  
        _raw: note,
      }));
  
      const newArticle: Article = {
        id: res.article.id,
        _id: res.article.id,
  
        title: res.article.title,
        url: res.article.url,
        authors: res.article.authors || [],
        year: res.article.year?.toString() || '',
        journal: res.article.journal || '',
  
        notes,
      };
  
      newArticle.rawContent = articleToRaw(newArticle);
  
      setArticles(prev => [newArticle, ...prev]);
  
      return newArticle;
    } catch (err: any) {
      console.error('Error creating article:', err);
      setError(err.message || 'Failed to create article');
      throw err;
    }
  }, [project]);

  // Update article
  const updateArticle = useCallback(async (article: Article): Promise<Article> => {
    if (!project) throw new Error('No project loaded');

    try {
      // Parse raw content
      const rawContent = article.rawContent || '';
      const { metadata, notesRaw } = parseRawContent(rawContent);

      const res = await articleApi.update(article._id || article.id, {
        title: metadata.title || article.title,
        url: metadata.url || article.url,
        authors: metadata.authors.length > 0 ? metadata.authors : article.authors,
        year: metadata.year ? parseInt(metadata.year) : undefined,
        journal: metadata.journal || article.journal,
        notes_raw: notesRaw,
      });

      // Check for warnings (auto-created tags)
      if (res.warnings && res.warnings.length > 0) {
        const autoCreatedWarning = res.warnings.find((w: any) => w.note_index === -1);
        if (autoCreatedWarning && autoCreatedWarning.unknown_tags.length > 0) {
          alert(`Auto-created new tags: ${autoCreatedWarning.unknown_tags.join(', ')}\n\nThese tags have been added as top-level tags in your tag tree.`);
        }
      }

      // Convert response
      const notes = (res.notes || []).map((note: any) => ({
        id: note.id || note._id,
        content: note.content,
        tags: note.tags 
            ? note.tags.map((t: any) => t.name) 
            : (note.tag_ids?.map((tid: string) => {
                if (!tagMapping) return 'Unknown';
                for (const [name, tagId] of tagMapping.entries()) {
                    if (String(tagId) === String(tid)) return name;
                }
                return 'Unknown';
            }) || []),
        tag_ids: (note.tags 
            ? note.tags.map((t: any) => t.id) 
            : (note.tag_ids || [])),
        articleId: res.article.id || res.article._id,
      }));

      const updatedArticle: Article = {
        id: res.article.id || res.article._id,
        _id: res.article._id || res.article.id,
        title: res.article.title,
        url: res.article.url,
        authors: res.article.authors || [],
        year: res.article.year?.toString() || '',
        journal: res.article.journal || '',
        notes,
      };

      updatedArticle.rawContent = articleToRaw(updatedArticle);

      // Update local state
      setArticles(prev => prev.map(a => a.id === updatedArticle.id ? updatedArticle : a));

      return updatedArticle;
    } catch (err: any) {
      console.error('Error updating article:', err);
      setError(err.message || 'Failed to update article');
      throw err;
    }
  }, [project]);

  // Delete article
  const deleteArticle = useCallback(async (id: string) => {
    try {
      await articleApi.delete(id);
      setArticles(prev => prev.filter(a => a.id !== id));
    } catch (err: any) {
      console.error('Error deleting article:', err);
      setError(err.message || 'Failed to delete article');
      throw err;
    }
  }, []);

  // Update writing
  const updateWriting = useCallback(async (content: string) => {
    if (!project) return;

    try {
      const res = await writingApi.update(project.id, content);
      setWriting(convertWriting(res.writing));
    } catch (err: any) {
      console.error('Error updating writing:', err);
      setError(err.message || 'Failed to update writing');
      throw err;
    }
  }, [project]);

  return {
    project,
    tagMarkdown,
    articles,
    writing,
    tagMapping,
    loading,
    error,
    loadProject,
    loadProjects,
    createProject,
    updateTagMarkdown,
    createArticle,
    updateArticle,
    deleteArticle,
    updateWriting,
  };
}
