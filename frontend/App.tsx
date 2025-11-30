import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Settings, BookOpen, PenTool, Plus, Search, Layers, X, ChevronDown, FolderPlus, Check, AlertCircle, CheckSquare, Save, LogOut } from 'lucide-react';
import { DATA_STORE, PROJECTS_LIST, INITIAL_PROJECT_ID } from './constants';
import { Article, AppMode, Project } from './types';
import { parseTagTree, articleToRaw } from './utils/parsers';
import TagTreeEditor from './components/TagTreeEditor';
import ArticleBlock from './components/ArticleBlock';
import WritingPane from './components/WritingPane';
import SettingsModal from './components/SettingsModal';
import LoginPage from './components/LoginPage';
import { useProject } from './hooks/useProject';
import { PromptDialog, AlertDialog, ConfirmDialog, Modal } from './components/Modal';
import { isAuthenticated, logout } from './utils/auth';

// Toggle between mock data and real API
const USE_MOCK_DATA = false; // import.meta.env.VITE_USE_MOCK_DATA === 'true';

const App: React.FC = () => {
  // Authentication state
  const [authenticated, setAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);

  // Check authentication on mount
  useEffect(() => {
    setAuthenticated(isAuthenticated());
    setAuthLoading(false);
  }, []);

  // Show loading screen while checking auth
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-slate-600">Loading...</p>
        </div>
      </div>
    );
  }

  // Show login page if not authenticated
  if (!authenticated) {
    return <LoginPage onLoginSuccess={() => setAuthenticated(true)} />;
  }

  // Authenticated - render main app
  return <AuthenticatedApp setAuthenticated={setAuthenticated} />;
};

const AuthenticatedApp: React.FC<{ setAuthenticated: (value: boolean) => void }> = ({ setAuthenticated }) => {
  // API Hook for real backend integration
  const {
    project: apiProject,
    tagMarkdown: apiTagMarkdown,
    articles: apiArticles,
    writing: apiWriting,
    tagMapping: apiTagMapping,
    loading: apiLoading,
    error: apiError,
    loadProject,
    loadProjects,
    updateTagMarkdown: apiUpdateTagMarkdown,
    createArticle: apiCreateArticle,
    updateArticle: apiUpdateArticle,
    deleteArticle: apiDeleteArticle,
    updateWriting: apiUpdateWriting,
    createProject: apiCreateProject,
  } = useProject();

  // --- State ---
  // Mock data fallback (for development)
  const initialData = DATA_STORE[INITIAL_PROJECT_ID];

  const [mockProject, setMockProject] = useState(initialData.project);
  const [mockTagMarkdown, setMockTagMarkdown] = useState(initialData.tags);
  const [mockArticles, setMockArticles] = useState<Article[]>(initialData.articles);
  const [mockWriting, setMockWriting] = useState(initialData.writing);

  // Local (unsaved) articles state
  const [localArticles, setLocalArticles] = useState<Article[]>([]);

  // Use mock or real data based on config
  const project = USE_MOCK_DATA ? mockProject : apiProject;
  const tagMarkdown = USE_MOCK_DATA ? mockTagMarkdown : apiTagMarkdown;
  const articles = USE_MOCK_DATA ? mockArticles : [...localArticles, ...(Array.isArray(apiArticles) ? apiArticles : [])];
  const writing = USE_MOCK_DATA ? mockWriting : apiWriting;

  const [mode, setMode] = useState<AppMode>(AppMode.READING);
  
  const [sidebarMode, setSidebarMode] = useState<'tags' | 'articles'>('tags');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  
  // Filtering
  const [activeFilterTag, setActiveFilterTag] = useState<string | null>(null);
  const [activeFilterArticleId, setActiveFilterArticleId] = useState<string | null>(null);

  // UX State
  const [newArticleId, setNewArticleId] = useState<string | null>(null);
  const [projectsList, setProjectsList] = useState<Project[]>(PROJECTS_LIST);
  const projectMenuRef = useRef<HTMLDivElement>(null);

  // Batch mode state
  const [batchMode, setBatchMode] = useState(false);
  const [selectedNotes, setSelectedNotes] = useState<Set<string>>(new Set());
  const [batchSelectedTag, setBatchSelectedTag] = useState<string>('');

  // Modal states
  const [createProjectModal, setCreateProjectModal] = useState(false);
  const [alertModal, setAlertModal] = useState<{ isOpen: boolean; title: string; message: string; type: 'success' | 'error' | 'warning' | 'info' }>({
    isOpen: false,
    title: '',
    message: '',
    type: 'info',
  });
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    type?: 'danger' | 'warning' | 'info';
    confirmText?: string;
    cancelText?: string;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
    type: 'info',
    confirmText: 'Confirm',
    cancelText: 'Cancel',
  });

  const [showUpcomingFeaturesModal, setShowUpcomingFeaturesModal] = useState(false);

  // Tag editor state
  const [tagEditorDraft, setTagEditorDraft] = useState<string>(tagMarkdown);
  const [savingFeedback, setSavingFeedback] = useState<{ show: boolean; success: boolean; message: string }>({
    show: false,
    success: false,
    message: '',
  });

  // --- Effects ---
  // Sync tag editor draft with tagMarkdown
  useEffect(() => {
    setTagEditorDraft(tagMarkdown);
  }, [tagMarkdown]);

  // Initial data load
  useEffect(() => {
    if (!USE_MOCK_DATA) {
      // Load projects list
      loadProjects().then(projects => {
        if (projects.length > 0) {
          setProjectsList(projects);
          // Load first project by default
          loadProject(projects[0].id || projects[0]._id!);
        }
      });
    }
  }, []);

  // Close project menu on outside click
  useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
          if (projectMenuRef.current && !projectMenuRef.current.contains(event.target as Node)) {
              setProjectMenuOpen(false);
          }
      };
      if (projectMenuOpen) document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [projectMenuOpen]);


  // --- Computed ---
  // Parse the tag tree dynamically for the UI and hydrate with IDs
  const tagTree = useMemo(() => {
    const tree = parseTagTree(tagMarkdown);
    
    if (!apiTagMapping) return tree;

    const hydrate = (nodes: any[]): any[] => {
        return nodes.map(node => ({
            ...node,
            id: apiTagMapping.get(node.name),
            children: hydrate(node.children || [])
        }));
    };

    return hydrate(tree);
  }, [tagMarkdown, apiTagMapping]);

  // Flatten tags for the Quick Add Selector & Checking existence
  const allTags = useMemo(() => {
    const tags: string[] = [];
    const traverse = (nodes: any[]) => {
      nodes.forEach(node => {
        tags.push(node.name);
        if (node.children) traverse(node.children);
      });
    };
    traverse(tagTree);
    return tags;
  }, [tagTree]);

  // Note-level filtering: Filter articles and their notes based on active filters
  const filteredArticles = useMemo(() => {
    let result = articles;

    // Filter by Article ID (source-level filter)
    if (activeFilterArticleId) {
        result = result.filter(a => a.id === activeFilterArticleId);
    }

    // Filter by Tag (note-level filter)
    if (activeFilterTag) {
        // Map articles to only include notes with the active tag
        result = result
            .map(article => ({
                ...article,
                notes: article.notes.filter(note => note.tags.includes(activeFilterTag))
            }))
            // Only keep articles that have at least one matching note
            .filter(article => article.notes.length > 0);
    }

    return result;
  }, [articles, activeFilterTag, activeFilterArticleId]);

  // --- Handlers ---
  const handleSwitchProject = async (projectId: string) => {
      if (USE_MOCK_DATA) {
          const newData = DATA_STORE[projectId];
          if (newData) {
              setMockProject(newData.project);
              setMockTagMarkdown(newData.tags);
              setMockArticles(newData.articles);
              setMockWriting(newData.writing);
          }
      } else {
          await loadProject(projectId);
      }

      // Reset View State
      setProjectMenuOpen(false);
      setActiveFilterTag(null);
      setActiveFilterArticleId(null);
      setNewArticleId(null);
      setMode(AppMode.READING);
  };

  const handleCreateArticle = async () => {
    const id = `new-${Date.now()}`;
    const newArticle: Article = {
      id: id,
      title: 'New Literature Source',
      authors: [],
      year: '',
      journal: '',
      url: '',
      notes: [],
      rawContent: 'Title: New Source\nURL: \n---\nWrite your first note here...'
    };

    if (USE_MOCK_DATA) {
      setMockArticles([newArticle, ...mockArticles]);
    } else {
      // Add to local unsaved articles instead of calling API immediately
      setLocalArticles(prev => [newArticle, ...prev]);
      setNewArticleId(id);
    }

    if (USE_MOCK_DATA) {
      setNewArticleId(id); // Mark as new to trigger auto-edit
    }

    // If filtering, reset so we can see the new one
    setActiveFilterArticleId(null);
    setActiveFilterTag(null);
  };

  const handleUpdateArticle = async (updated: Article) => {
    // Backend update or mock update
    if (USE_MOCK_DATA) {
      setMockArticles(mockArticles.map(a => a.id === updated.id ? updated : a));
    } else {
      // Check if it's a new local article being saved for the first time
      if (String(updated.id).startsWith('new-')) {
        try {
           // Create new article via API
           const created = await apiCreateArticle(updated);
           
           // Remove from localArticles
           setLocalArticles(prev => prev.filter(a => a.id !== updated.id));
           
           // Note: apiCreateArticle automatically adds the new real article to apiArticles via the hook
           
           // If this was the currently editing article, clear the ID or update it?
           // Better to clear it since we are done editing
           if (updated.id === newArticleId) {
             setNewArticleId(null);
           }
        } catch (err) {
           console.error('Failed to create article:', err);
           showAlert('Error', 'Failed to create article. Please ensure URL is provided.', 'error');
           return; // Stop execution if failed
        }
      } else {
        try {
          await apiUpdateArticle(updated);
        } catch (err) {
          console.error('Failed to update article:', err);
          return;
        }
      }
    }

    // Clear newArticleId if this was a newly created article that's now been saved
    if (updated.id === newArticleId && !String(updated.id).startsWith('new-')) {
      setNewArticleId(null);
    }

    // 2. Check for new tags and auto-add to Tree
    // Get all unique tags in this article
    const articleTags = new Set<string>();
    updated.notes.forEach(n => n.tags.forEach(t => articleTags.add(t)));

    // Find tags that don't exist in current tree
    const newTags = Array.from(articleTags).filter(t => !allTags.includes(t));

    if (newTags.length > 0) {
        // Append to markdown
        const appendText = newTags.map(t => `- ${t}`).join('\n');
        const currentMarkdown = USE_MOCK_DATA ? mockTagMarkdown : tagMarkdown;
        const separator = currentMarkdown.trim().length > 0 ? '\n' : '';
        const newMarkdown = currentMarkdown + separator + appendText;

        if (USE_MOCK_DATA) {
          setMockTagMarkdown(newMarkdown);
        } else {
          try {
            await apiUpdateTagMarkdown(newMarkdown);
          } catch (err) {
            console.error('Failed to auto-add tags:', err);
          }
        }
    }
  };

  const handleDeleteArticle = async (id: string) => {
    showConfirm(
      'Delete Article',
      'Are you sure you want to delete this article? This action cannot be undone.',
      async () => {
        if (USE_MOCK_DATA) {
          setMockArticles(mockArticles.filter(a => a.id !== id));
        } else {
          try {
            await apiDeleteArticle(id);
          } catch (err) {
            console.error('Failed to delete article:', err);
            showAlert('Error', 'Failed to delete article. Please try again.', 'error');
            return;
          }
        }

        if (activeFilterArticleId === id) setActiveFilterArticleId(null);
      },
      'danger'
    );
  };

  const handleTagClick = (tag: string) => {
    if (activeFilterTag === tag) {
        setActiveFilterTag(null); // toggle off
        // Don't change mode when clearing filter
    } else {
        setActiveFilterTag(tag);
        setActiveFilterArticleId(null); // Clear article filter if setting tag filter
        setMode(AppMode.READING); // Jump to reading to see filtered notes
    }
  };
  
  const handleArticleClick = (id: string) => {
      if (activeFilterArticleId === id) {
          setActiveFilterArticleId(null);
      } else {
          setActiveFilterArticleId(id);
          setActiveFilterTag(null); // Clear tag filter
      }
  };

  // Helper to show alert modal
  const showAlert = (title: string, message: string, type: 'success' | 'error' | 'warning' | 'info' = 'info') => {
    setAlertModal({ isOpen: true, title, message, type });
  };

  // Helper to show confirm modal
  const showConfirm = (
    title: string,
    message: string,
    onConfirm: () => void,
    type: 'danger' | 'warning' | 'info' = 'info',
    confirmText: string = 'Confirm',
    cancelText: string = 'Cancel'
  ) => {
    setConfirmModal({ isOpen: true, title, message, onConfirm, type, confirmText, cancelText });
  };

  // Handle logout
  const handleLogout = () => {
    showConfirm(
      'Logout',
      'Are you sure you want to logout?',
      () => {
        logout();
        setAuthenticated(false);
      },
      'warning'
    );
  };

  // Create project handler
  const handleCreateProject = async (projectName: string) => {
    try {
      const newProject = await apiCreateProject(projectName.trim(), '');
      setProjectsList(prev => [...prev, newProject]);
      await handleSwitchProject(newProject.id || newProject._id!);
      showAlert('Success', `Project "${projectName}" created successfully!`, 'success');
    } catch (err) {
      showAlert('Error', 'Failed to create project. Please try again.', 'error');
    }
  };

  // Check for tag conflicts before saving
  const checkTagConflicts = (newMarkdown: string): string[] => {
    const oldTags = new Set(allTags);
    const newTags = new Set<string>();

    // Parse new markdown to get new tag list
    const newTagTree = parseTagTree(newMarkdown);
    const collectTags = (nodes: any[]) => {
      nodes.forEach(node => {
        newTags.add(node.name);
        if (node.children) collectTags(node.children);
      });
    };
    collectTags(newTagTree);

    // Find deleted tags
    const deletedTags: string[] = [];
    oldTags.forEach(tag => {
      if (!newTags.has(tag)) {
        deletedTags.push(tag);
      }
    });

    // Check if deleted tags are used in articles
    const usedDeletedTags: string[] = [];
    deletedTags.forEach(tag => {
      const isUsed = articles.some(article =>
        article.notes.some(note => note.tags.includes(tag))
      );
      if (isUsed) {
        usedDeletedTags.push(tag);
      }
    });

    return usedDeletedTags;
  };

  // Remove specific tags from all notes
  const removeTagsFromAllNotes = async (tagsToRemove: string[]) => {
    const tagsSet = new Set(tagsToRemove);

    if (USE_MOCK_DATA) {
      // Update all articles by filtering out the deleted tags
      const updatedArticles = mockArticles.map(article => {
        const updatedArticle = {
          ...article,
          notes: article.notes.map(note => ({
            ...note,
            tags: note.tags.filter(tag => !tagsSet.has(tag))
          }))
        };
        // Regenerate rawContent to keep it in sync
        updatedArticle.rawContent = articleToRaw(updatedArticle);
        return updatedArticle;
      });
      setMockArticles(updatedArticles);
    } else {
      // Update each article via API
      try {
        for (const article of articles) {
          const hasConflict = article.notes.some(note =>
            note.tags.some(tag => tagsSet.has(tag))
          );

          if (hasConflict) {
            const updatedArticle = {
              ...article,
              notes: article.notes.map(note => ({
                ...note,
                tags: note.tags.filter(tag => !tagsSet.has(tag))
              }))
            };
            // Regenerate rawContent to keep it in sync
            updatedArticle.rawContent = articleToRaw(updatedArticle);
            await apiUpdateArticle(updatedArticle);
          }
        }
      } catch (err) {
        console.error('Failed to remove tags from notes:', err);
        throw err;
      }
    }
  };

  // Save tag structure with conflict check
  const handleSaveTagStructure = async () => {
    const conflicts = checkTagConflicts(tagEditorDraft);

    if (conflicts.length > 0) {
      // Show confirm dialog with two options
      showConfirm(
        'Tags In Use',
        `The following tags are still in use:\n\n${conflicts.map(t => `• ${t}`).join('\n')}\n\nDo you want to automatically remove these tags from all notes and continue?`,
        async () => {
          // User chose to delete tags from all notes
          try {
            await removeTagsFromAllNotes(conflicts);
            // Now save the tag structure
            if (USE_MOCK_DATA) {
              setMockTagMarkdown(tagEditorDraft);
              showAlert('Success', 'Tags removed from notes and structure saved!', 'success');
            } else {
              await apiUpdateTagMarkdown(tagEditorDraft);
              showAlert('Success', 'Tags removed from notes and structure saved!', 'success');
            }
          } catch (err) {
            showAlert('Error', 'Failed to remove tags. Please try again.', 'error');
          }
        },
        'warning',
        'Delete All Tags',
        'Cancel & Modify'
      );
      return;
    }

    // No conflicts, save directly
    if (USE_MOCK_DATA) {
      setMockTagMarkdown(tagEditorDraft);
      showAlert('Success', 'Tag structure saved successfully!', 'success');
    } else {
      try {
        await apiUpdateTagMarkdown(tagEditorDraft);
        showAlert('Success', 'Tag structure saved successfully!', 'success');
      } catch (err) {
        showAlert('Error', 'Failed to save tag structure. Please try again.', 'error');
      }
    }
  };

  // Cancel tag editing
  const handleCancelTagEdit = () => {
    setTagEditorDraft(tagMarkdown); // Reset to original
  };

  // Save writing with feedback
  const handleSaveWriting = async (content: string) => {
    if (USE_MOCK_DATA) {
      setMockWriting({ ...mockWriting, content });
      setSavingFeedback({ show: true, success: true, message: 'Saved' });
    } else {
      try {
        await apiUpdateWriting(content);
        setSavingFeedback({ show: true, success: true, message: 'Saved' });
      } catch (err) {
        setSavingFeedback({ show: true, success: false, message: 'Save failed' });
      }
    }

    // Hide feedback after 2 seconds
    setTimeout(() => {
      setSavingFeedback({ show: false, success: false, message: '' });
    }, 2000);
  };

  // Batch mode handlers
  const handleToggleBatchMode = () => {
    setBatchMode(!batchMode);
    if (batchMode) {
      // Exiting batch mode - clear selections
      setSelectedNotes(new Set());
      setBatchSelectedTag('');
    }
  };

  const handleToggleNoteSelection = (noteId: string) => {
    const newSelected = new Set(selectedNotes);
    if (newSelected.has(noteId)) {
      newSelected.delete(noteId);
    } else {
      newSelected.add(noteId);
    }
    setSelectedNotes(newSelected);
  };

  const handleBatchCancel = () => {
    setSelectedNotes(new Set());
    setBatchSelectedTag('');
    setBatchMode(false);
  };

  const handleBatchSave = async () => {
    // Validate
    if (selectedNotes.size === 0) {
      showAlert('No Notes Selected', 'Please select at least one note to add tags.', 'warning');
      return;
    }

    if (!batchSelectedTag || batchSelectedTag.trim() === '') {
      showAlert('No Tag Selected', 'Please select a tag to add to the notes.', 'warning');
      return;
    }

    // Find all articles that contain selected notes and update them
    const updatedArticles: Article[] = [];

    if (USE_MOCK_DATA) {
      const newArticles = mockArticles.map(article => {
        const hasSelectedNotes = article.notes.some(note => selectedNotes.has(note.id));

        if (hasSelectedNotes) {
          const updatedArticle = {
            ...article,
            notes: article.notes.map(note => {
              if (selectedNotes.has(note.id)) {
                // Add tag if not already present
                if (!note.tags.includes(batchSelectedTag)) {
                  return {
                    ...note,
                    tags: [...note.tags, batchSelectedTag]
                  };
                }
              }
              return note;
            })
          };
          // Regenerate rawContent
          updatedArticle.rawContent = articleToRaw(updatedArticle);
          updatedArticles.push(updatedArticle);
          return updatedArticle;
        }
        return article;
      });

      setMockArticles(newArticles);
    } else {
      try {
        for (const article of articles) {
          const hasSelectedNotes = article.notes.some(note => selectedNotes.has(note.id));

          if (hasSelectedNotes) {
            const updatedArticle = {
              ...article,
              notes: article.notes.map(note => {
                if (selectedNotes.has(note.id)) {
                  // Add tag if not already present
                  if (!note.tags.includes(batchSelectedTag)) {
                    return {
                      ...note,
                      tags: [...note.tags, batchSelectedTag]
                    };
                  }
                }
                return note;
              })
            };
            // Regenerate rawContent
            updatedArticle.rawContent = articleToRaw(updatedArticle);
            await apiUpdateArticle(updatedArticle);
            updatedArticles.push(updatedArticle);
          }
        }
      } catch (err) {
        showAlert('Error', 'Failed to update notes. Please try again.', 'error');
        return;
      }
    }

    // Show success message
    showAlert(
      'Success',
      `Successfully added tag "${batchSelectedTag}" to ${selectedNotes.size} note${selectedNotes.size > 1 ? 's' : ''}.`,
      'success'
    );

    // Clear selections and exit batch mode
    setSelectedNotes(new Set());
    setBatchSelectedTag('');
    setBatchMode(false);
  };

  // Show loading screen if not using mock data and still loading
  if (!USE_MOCK_DATA && apiLoading && !project) {
    return (
      <div className="flex flex-col h-screen w-full bg-slate-50 text-slate-800 items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4 mx-auto"></div>
          <p className="text-slate-600 font-medium">Loading project...</p>
        </div>
      </div>
    );
  }

  // Show empty state if no projects exist
  if (!USE_MOCK_DATA && !apiLoading && projectsList.length === 0 && !project) {
    return (
      <div className="flex flex-col h-screen w-full bg-gradient-to-br from-slate-50 to-blue-50 text-slate-800 items-center justify-center">
        <div className="text-center max-w-lg p-8">
          <div className="w-20 h-20 bg-blue-600 rounded-2xl flex items-center justify-center text-white mb-6 mx-auto shadow-lg">
            <BookOpen className="w-10 h-10" />
          </div>
          <h1 className="text-3xl font-bold text-slate-900 mb-3">Welcome to LitFlow</h1>
          <p className="text-slate-600 mb-8 text-lg">
            Start organizing your literature review by creating your first project.
          </p>
          <button
            onClick={() => setCreateProjectModal(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-3 rounded-lg text-lg font-medium transition-colors shadow-lg hover:shadow-xl flex items-center gap-2 mx-auto"
          >
            <FolderPlus className="w-5 h-5" />
            Create Your First Project
          </button>
          <p className="text-slate-500 text-sm mt-6">
            Projects help you organize articles, notes, and writing for different research topics.
          </p>
        </div>
      </div>
    );
  }

  // Show error if failed to load
  if (!USE_MOCK_DATA && apiError && !project) {
    return (
      <div className="flex flex-col h-screen w-full bg-slate-50 text-slate-800 items-center justify-center">
        <div className="text-center max-w-md p-8">
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-slate-800 mb-2">Failed to Load Project</h2>
          <p className="text-slate-600 mb-4">{apiError}</p>
          <button
            onClick={() => window.location.reload()}
            className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen w-full bg-slate-50 text-slate-800">
      {/* Error Toast */}
      {!USE_MOCK_DATA && apiError && project && (
        <div className="fixed top-4 right-4 z-50 bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg shadow-lg flex items-start gap-2 max-w-md animate-in slide-in-from-top-4">
          <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
          <div className="flex-1">
            <p className="font-medium text-sm">Error</p>
            <p className="text-xs mt-1">{apiError}</p>
          </div>
          <button
            onClick={() => {/* Clear error would go here */}}
            className="text-red-600 hover:text-red-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* --- Top Bar --- */}
      <header className="h-14 bg-white border-b border-slate-200 flex items-center justify-between px-4 shrink-0 z-10 shadow-sm relative">
        <div className="flex items-center gap-4">
          <div className="font-bold text-lg text-slate-800 tracking-tight flex items-center">
            <span className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white mr-2 shadow-sm">LF</span>
            LitFlow
          </div>
          <div className="h-6 w-px bg-slate-200 mx-2"></div>
          
          {/* Project Switcher */}
          <div className="relative" ref={projectMenuRef}>
            <button
                onClick={() => setProjectMenuOpen(!projectMenuOpen)}
                className="text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 px-3 py-1.5 rounded-md flex items-center transition-colors"
            >
                {project?.name || 'Select Project'}
                <ChevronDown className={`w-4 h-4 ml-2 text-slate-400 transition-transform ${projectMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {projectMenuOpen && (
                <div className="absolute top-full left-0 mt-1 w-64 bg-white rounded-lg shadow-xl border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                    <div className="p-2 border-b border-slate-50">
                        <div className="text-xs font-semibold text-slate-400 px-3 py-1 uppercase tracking-wider">Switch Project</div>
                    </div>
                    <div className="max-h-[300px] overflow-y-auto p-1">
                        {projectsList.map(p => {
                            const isSelected = (project?.id && String(p.id) === String(project.id)) || 
                                             (project?._id && String(p._id) === String(project._id));
                            return (
                                <button
                                    key={p.id || p._id}
                                    onClick={() => handleSwitchProject(p.id || p._id!)}
                                    className={`w-full text-left px-3 py-2 text-sm rounded-md flex items-center justify-between group transition-all duration-200 ${
                                        isSelected 
                                            ? 'bg-blue-50 text-blue-700 font-medium' 
                                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                    }`}
                                >
                                    <span className="truncate">{p.name}</span>
                                    {isSelected && <Check className="w-3.5 h-3.5 text-blue-600" />}
                                </button>
                            );
                        })}
                    </div>
                    <div className="p-2 border-t border-slate-50 bg-slate-50">
                         <button
                            onClick={() => setCreateProjectModal(true)}
                            className="w-full text-left px-3 py-2 text-sm text-slate-600 hover:text-blue-600 hover:bg-white rounded-md flex items-center transition-colors border border-transparent hover:border-slate-200"
                         >
                             <FolderPlus className="w-4 h-4 mr-2" />
                             Create New Project
                         </button>
                    </div>
                </div>
            )}
          </div>
        </div>

        <div className="flex bg-slate-100 p-1 rounded-lg">
          <button 
            onClick={() => setMode(AppMode.READING)}
            className={`flex items-center px-4 py-1.5 rounded-md text-sm font-medium transition-all ${mode === AppMode.READING ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            <BookOpen className="w-4 h-4 mr-2" />
            Reading
          </button>
          <button 
            onClick={() => setMode(AppMode.WRITING)}
            className={`flex items-center px-4 py-1.5 rounded-md text-sm font-medium transition-all ${mode === AppMode.WRITING ? 'bg-white text-purple-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            <PenTool className="w-4 h-4 mr-2" />
            Writing
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
              onClick={() => setShowUpcomingFeaturesModal(true)}
              className="px-3 py-1 text-xs font-medium text-purple-600 bg-purple-50 rounded-full hover:bg-purple-100 transition-colors"
              title="View Upcoming Features"
          >
            Upcoming Features
          </button>
          <button
              onClick={handleLogout}
              className="p-2 text-slate-400 hover:bg-slate-100 rounded-full transition-colors"
              title="Logout"
          >
            <LogOut className="w-5 h-5" />
          </button>
          <button
              onClick={() => setSettingsOpen(true)}
              className="p-2 text-slate-400 hover:bg-slate-100 rounded-full transition-colors"
              title="Settings"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* --- Main Content Area --- */}
      <div className="flex flex-1 overflow-hidden">
        
        {/* --- Left Sidebar (Only in Reading Mode) --- */}
        {mode === AppMode.READING && (
          <aside className="w-[280px] shrink-0 flex flex-col bg-white border-r border-slate-200">
            {/* Sidebar Toggle */}
            <div className="flex border-b border-slate-200">
              <button 
                onClick={() => setSidebarMode('tags')}
                className={`flex-1 py-3 text-xs font-medium uppercase tracking-wide flex justify-center items-center ${sidebarMode === 'tags' ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/50' : 'text-slate-500 hover:bg-slate-50'}`}
              >
                <Layers className="w-3 h-3 mr-1" /> Structure
              </button>
              <button 
                onClick={() => setSidebarMode('articles')}
                className={`flex-1 py-3 text-xs font-medium uppercase tracking-wide flex justify-center items-center ${sidebarMode === 'articles' ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/50' : 'text-slate-500 hover:bg-slate-50'}`}
              >
                <BookOpen className="w-3 h-3 mr-1" /> Sources
              </button>
            </div>

            <div className="flex-1 overflow-hidden">
              {sidebarMode === 'tags' ? (
                <TagTreeEditor
                  markdown={tagEditorDraft}
                  onSave={handleSaveTagStructure}
                  onCancel={handleCancelTagEdit}
                  onChange={setTagEditorDraft}
                  onTagClick={handleTagClick}
                  readOnly={false}
                  activeFilterTag={activeFilterTag}
                  articles={articles || []}
                />
              ) : (
                <div className="p-2 overflow-y-auto h-full">
                  <div className="mb-2 relative">
                      <Search className="w-3 h-3 absolute left-3 top-2.5 text-slate-400"/>
                      <input 
                        className="w-full bg-slate-100 rounded pl-8 pr-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-300" 
                        placeholder="Filter sources..."
                      />
                  </div>
                  {articles.length === 0 ? (
                      <div className="text-center py-4 text-xs text-slate-400 italic">No sources added yet.</div>
                  ) : (
                      articles.map(article => (
                        <div 
                            key={article.id} 
                            onClick={() => handleArticleClick(article.id)}
                            className={`p-3 mb-1 rounded cursor-pointer group transition-colors ${activeFilterArticleId === article.id ? 'bg-blue-100 ring-1 ring-blue-500' : 'hover:bg-slate-100'}`}
                        >
                          <div className={`font-medium text-sm truncate ${activeFilterArticleId === article.id ? 'text-blue-800' : 'text-slate-700'}`}>{article.title}</div>
                          <div className="text-xs text-slate-500 mt-1 truncate">{article.authors.join(', ')}</div>
                        </div>
                      ))
                  )}
                </div>
              )}
            </div>
            
            {/* Tag Stats Footer */}
            {(sidebarMode === 'tags' || activeFilterTag || activeFilterArticleId) && (
                <div className="p-3 text-xs text-slate-400 bg-slate-50 border-t border-slate-200 text-center truncate">
                    {activeFilterTag && 'Filtering tag: ' + activeFilterTag}
                    {activeFilterArticleId && 'Filtering article: ...' + String(activeFilterArticleId).slice(-4)}
                    {!activeFilterTag && !activeFilterArticleId && 'No filters active'}
                </div>
            )}
          </aside>
        )}

        {/* --- Center Stage --- */}
        <main className="flex-1 overflow-hidden relative bg-slate-50/50">
          
          {mode === AppMode.READING ? (
            <div className="h-full overflow-y-auto px-8 md:px-16 lg:px-32 py-8 max-w-5xl mx-auto">
              {/* Toolbar */}
              <div className="flex justify-between items-center mb-6">
                <div className="flex items-center gap-2">
                    {activeFilterTag && (
                        <div className="flex items-center bg-indigo-100 text-indigo-700 px-3 py-1 rounded-full text-sm font-medium animate-in fade-in slide-in-from-left-4">
                            Tag: {activeFilterTag}
                            <button onClick={() => setActiveFilterTag(null)} className="ml-2 hover:text-indigo-900"><X className="w-3 h-3" /></button>
                        </div>
                    )}
                    {activeFilterArticleId && (
                        <div className="flex items-center bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-sm font-medium animate-in fade-in slide-in-from-left-4">
                            Source Active
                            <button onClick={() => setActiveFilterArticleId(null)} className="ml-2 hover:text-blue-900"><X className="w-3 h-3" /></button>
                        </div>
                    )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleToggleBatchMode}
                    className={`px-4 py-2 rounded-lg text-sm font-medium shadow-sm transition-all flex items-center ${
                      batchMode
                        ? 'bg-blue-600 hover:bg-blue-700 text-white'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-300'
                    }`}
                  >
                    <CheckSquare className="w-4 h-4 mr-2" />
                    {batchMode ? 'Exit Batch' : 'Batch Process'}
                  </button>
                  <button
                    onClick={handleCreateArticle}
                    className="bg-slate-900 hover:bg-black text-white px-4 py-2 rounded-lg text-sm font-medium shadow-sm transition-all flex items-center"
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    New Source
                  </button>
                </div>
              </div>

              {/* Batch Mode Toolbar */}
              {batchMode && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6 animate-in fade-in slide-in-from-top-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4 flex-1">
                      <span className="text-sm font-medium text-blue-900">
                        {selectedNotes.size} note{selectedNotes.size !== 1 ? 's' : ''} selected
                      </span>
                      <div className="flex items-center gap-2 flex-1 max-w-md">
                        <label htmlFor="batch-tag-select" className="text-sm font-medium text-blue-900">
                          Add Tag:
                        </label>
                        <select
                          id="batch-tag-select"
                          value={batchSelectedTag}
                          onChange={(e) => setBatchSelectedTag(e.target.value)}
                          className="flex-1 px-3 py-1.5 text-sm border border-blue-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                        >
                          <option value="">Select a tag...</option>
                          {allTags.map(tag => (
                            <option key={tag} value={tag}>{tag}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleBatchCancel}
                        className="px-4 py-2 text-sm font-medium text-slate-600 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleBatchSave}
                        className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors flex items-center gap-1"
                      >
                        <Save className="w-4 h-4" />
                        Save
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* List of Articles */}
              <div className="space-y-8 pb-20">
                {filteredArticles.map(article => (
                  <ArticleBlock
                    key={article.id}
                    article={article}
                    onUpdate={handleUpdateArticle}
                    onDelete={handleDeleteArticle}
                    onCancel={() => {
                      // If it's a new article that hasn't been saved, remove it
                      if (article.id === newArticleId && article.id.startsWith('new-')) {
                        if (USE_MOCK_DATA) {
                          setMockArticles(mockArticles.filter(a => a.id !== article.id));
                        } else {
                          setLocalArticles(prev => prev.filter(a => a.id !== article.id));
                        }
                        setNewArticleId(null);
                      }
                    }}
                    availableTags={allTags}
                    defaultEditing={article.id === newArticleId}
                    batchMode={batchMode}
                    selectedNotes={selectedNotes}
                    onToggleNoteSelection={handleToggleNoteSelection}
                  />
                ))}
                
                {filteredArticles.length === 0 && (
                    <div className="text-center py-20 opacity-50">
                        <div className="mb-4 flex justify-center"><BookOpen className="w-12 h-12 text-slate-300"/></div>
                        <h3 className="text-lg font-medium text-slate-500">No sources found</h3>
                        <p className="text-slate-400">
                             {activeFilterTag || activeFilterArticleId ? "Try adjusting your filters." : "Click 'New Source' to get started."}
                        </p>
                    </div>
                )}
              </div>
            </div>
          ) : (
            <WritingPane
              tagsTree={tagTree}
              articles={articles || []}
              writing={writing || { id: 'new', content: '' }}
              projectId={project?.id || project?._id}
              tagMapping={USE_MOCK_DATA ? undefined : apiTagMapping || undefined}
              onSaveWriting={handleSaveWriting}
              savingFeedback={savingFeedback}
            />
          )}
        </main>
      </div>

      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />

      {/* Modals */}
      <PromptDialog
        isOpen={createProjectModal}
        onClose={() => setCreateProjectModal(false)}
        onConfirm={handleCreateProject}
        title="Create New Project"
        message="Enter a name for your new project:"
        placeholder="My Literature Review"
        defaultValue=""
      />

      <AlertDialog
        isOpen={alertModal.isOpen}
        onClose={() => setAlertModal({ ...alertModal, isOpen: false })}
        title={alertModal.title}
        message={alertModal.message}
        type={alertModal.type}
      />

      <ConfirmDialog
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal({ ...confirmModal, isOpen: false })}
        onConfirm={confirmModal.onConfirm}
        title={confirmModal.title}
        message={confirmModal.message}
        type={confirmModal.type}
        confirmText={confirmModal.confirmText}
        cancelText={confirmModal.cancelText}
      />

      {/* Upcoming Features Modal */}
      <Modal isOpen={showUpcomingFeaturesModal} onClose={() => setShowUpcomingFeaturesModal(false)} title="Upcoming Features Roadmap" size="lg">
        <div className="space-y-6 text-slate-700">
          <p className="text-sm italic text-slate-500">Last Updated: 2025-11-30</p>

          <section>
            <h3 className="text-lg font-semibold mb-2">1. Frontend AI Services</h3>
            <p className="text-sm mb-1">Goal: Reduce deployment complexity and cost by leveraging client-side compute.</p>
            <p className="text-xs text-slate-600">Implementation: Integrate WebLLM or similar libraries to run lightweight AI models (e.g., Llama 3 8B, Phi-3) directly in the browser. Use Case: Simple text polishing, keyword extraction, and other tasks that don't require sending data to a backend.</p>
          </section>

          <section>
            <h3 className="text-lg font-semibold mb-2">2. Multilingual Project Support & AI Prompt Localization</h3>
            <p className="text-sm mb-1">Goal: Allow users to switch between Chinese/English project languages.</p>
            <p className="text-xs text-slate-600">Implementation: Add a "Language" option (English / Chinese) in Project Settings. Backend/frontend AI prompts will dynamically adjust based on this setting. For example, in Chinese mode, the AI Draft prompt would explicitly request "Use Chinese language for the output."</p>
          </section>

          <section>
            <h3 className="text-lg font-semibold mb-2">3. Frontend Customizable AI Prompts</h3>
            <p className="text-sm mb-1">Goal: Provide users with greater flexibility to tailor the AI's style and output.</p>
            <p className="text-xs text-slate-600">Implementation: Add a "Custom Prompts" section in "Settings". Allow users to modify the system prompt templates for features like "Polish", "Expand", "Summarize", and "Compose".</p>
          </section>

          <section>
            <h3 className="text-lg font-semibold mb-2">4. Structured AI Draft (Tree-structured Context)</h3>
            <p className="text-sm mb-1">Goal: Enable the AI to understand the hierarchical relationship between notes when generating drafts.</p>
            <p className="text-xs text-slate-600">Current Status: Notes are currently flattened from the selected tag and all its sub-tags before being sent to the AI. Improvement: Preserve the hierarchical structure of tags in the prompt sent to the AI. For example: `- Method - Note 1... - Note 2... - Results - Note 3...` This will help the AI to better organize the logical flow of the generated paragraph.</p>
          </section>

          <section>
            <h3 className="text-lg font-semibold mb-2">5. Writing Preview (Markdown Preview)</h3>
            <p className="text-sm mb-1">Goal: Provide a "What You See Is What You Get" (WYSIWYG) experience for writing.</p>
            <p className="text-xs text-slate-600">Implementation: Add a "Preview" toggle button or a split-pane view. Render Markdown content as HTML, with support for mathematical formulas (KaTeX) and formatted citations.</p>
          </section>

          <section>
            <h3 className="text-lg font-semibold mb-2">6. Auto-save Mechanism</h3>
            <p className="text-sm mb-1">Goal: Prevent data loss during writing.</p>
                          <p className="text-xs text-slate-600">{'Implementation: Timed Save: Automatically call the save API every 30 seconds after detecting content changes. On Leave Save: Trigger a save when the component unmounts (`useEffect` cleanup) or the page is closed (`beforeunload` event). Display "Saving..." -> "Saved" status in the UI.'}</p>          </section>

          <section>
            <h3 className="text-lg font-semibold mb-2">7. LaTeX Export with Overleaf Integration</h3>
            <p className="text-sm mb-1">Goal: Facilitate academic paper publishing.</p>
            <p className="text-xs text-slate-600">Implementation: Add an "Export" button. AI Conversion: Utilize AI to convert Markdown content (including citations) into standard LaTeX format. One-click Copy: Provide a "Copy to Clipboard" feature for easy pasting into Overleaf.</p>
          </section>
        </div>
      </Modal>
    </div>
  );
};

export default App;