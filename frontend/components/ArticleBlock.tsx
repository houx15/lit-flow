import React, { useState } from 'react';
import { FileText, ExternalLink, Edit3, Trash2, Save, X, RefreshCw, AlertCircle } from 'lucide-react';
import { Article } from '../types';
import { articleApi } from '../utils/api';
import NoteCard from './NoteCard';
import { articleToRaw, parseArticleRaw, articleToRaw as regenerateRaw } from '../utils/parsers';
import { AlertDialog } from './Modal';

interface ArticleBlockProps {
  article: Article;
  onUpdate: (updatedArticle: Article) => void;
  onDelete: (id: string) => void;
  onCancel?: () => void;
  availableTags?: string[];
  defaultEditing?: boolean;
  batchMode?: boolean;
  selectedNotes?: Set<string>;
  onToggleNoteSelection?: (noteId: string) => void;
}

const ArticleBlock: React.FC<ArticleBlockProps> = ({
  article,
  onUpdate,
  onDelete,
  onCancel,
  availableTags = [],
  defaultEditing = false,
  batchMode = false,
  selectedNotes = new Set(),
  onToggleNoteSelection
}) => {
  const [isEditing, setIsEditing] = useState(defaultEditing);
  const [editContent, setEditContent] = useState(article.rawContent || regenerateRaw(article));
  const [metadataError, setMetadataError] = useState<string | null>(null);
  const [validationAlert, setValidationAlert] = useState<{ isOpen: boolean; message: string }>({
    isOpen: false,
    message: '',
  });

  const handleSave = () => {
    const updatedArticle = parseArticleRaw(editContent, article.id);

    // Validate required fields
    if (!updatedArticle.title || updatedArticle.title.trim() === '' || updatedArticle.title === 'Untitled') {
      setValidationAlert({
        isOpen: true,
        message: 'Title is required. Please add a title for this source.',
      });
      return;
    }

    if (!updatedArticle.url || updatedArticle.url.trim() === '') {
      setValidationAlert({
        isOpen: true,
        message: 'URL is required. Please add a URL for this source.',
      });
      return;
    }

    onUpdate(updatedArticle);
    setIsEditing(false);
    setMetadataError(null);
  };

  const handleCancel = () => {
    setEditContent(article.rawContent || regenerateRaw(article));
    setIsEditing(false);
    setMetadataError(null);
    if (onCancel) {
      onCancel();
    }
  };

  const fetchMetadataMock = async () => {
      // 1. Parse current content to understand what we have
      const currentParsed = parseArticleRaw(editContent, article.id);

      // 2. Check validation
      if (!currentParsed.url || currentParsed.url.trim() === '') {
          setMetadataError("Please enter a URL first");
          return;
      }

      setMetadataError("Fetching metadata...");

      try {
        // 3. Call API
        const metadata = await articleApi.fetchMetadata(currentParsed.url);
        
        if (metadata) {
           if (metadata.title) currentParsed.title = metadata.title;
           if (metadata.authors && metadata.authors.length > 0) currentParsed.authors = metadata.authors;
           if (metadata.year) currentParsed.year = metadata.year.toString();
           if (metadata.journal) currentParsed.journal = metadata.journal;
           
           setMetadataError(null);
        } else {
           setMetadataError("No metadata found");
        }
      } catch (err) {
         console.error("Metadata fetch error:", err);
         // Fallback to mock data if API fails (optional, but maybe confusing if we want real data)
         // For now, just show error
         setMetadataError("Failed to fetch metadata");
         return;
      }

      // 4. Regenerate the raw string. This replaces old metadata lines while keeping notes intact.
      const newRaw = regenerateRaw(currentParsed);
      setEditContent(newRaw);
  };

  const handleQuickAddTag = (noteId: string, newTag: string) => {
      // 1. Find note
      const noteIndex = article.notes.findIndex(n => n.id === noteId);
      if (noteIndex === -1) return;
      
      const note = article.notes[noteIndex];
      if (note.tags.includes(newTag)) return;

      // 2. Update note tags structure in memory
      const updatedNotes = [...article.notes];
      updatedNotes[noteIndex] = {
          ...note,
          tags: [...note.tags, newTag]
      };

      const updatedArticleStruct = { ...article, notes: updatedNotes };
      
      // 3. Regenerate raw content so the "Edit Mode" is kept in sync
      updatedArticleStruct.rawContent = regenerateRaw(updatedArticleStruct);

      // 4. Propagate update
      onUpdate(updatedArticleStruct);
      
      // Also update local edit content state in case user switches to edit mode next
      setEditContent(updatedArticleStruct.rawContent);
  };

  if (isEditing) {
    return (
      <>
        <div className="bg-white border-2 border-blue-500 rounded-lg shadow-lg my-6 overflow-hidden animate-in fade-in duration-200">
          <div className="bg-blue-50 px-4 py-2 border-b border-blue-100 flex justify-between items-center">
              <span className="text-sm font-semibold text-blue-800 flex items-center">
                  <Edit3 className="w-4 h-4 mr-2" /> Editing Source
              </span>
              <div className="flex items-center gap-2">
                  {metadataError && (
                      <span className="text-xs text-red-600 flex items-center bg-red-50 px-2 py-1 rounded border border-red-100">
                          <AlertCircle className="w-3 h-3 mr-1"/>
                          {metadataError}
                      </span>
                  )}
                  <button
                      onClick={fetchMetadataMock}
                      className="text-xs bg-white border border-blue-200 text-blue-600 px-2 py-1 rounded hover:bg-blue-100 flex items-center transition-colors shadow-sm"
                  >
                      <RefreshCw className="w-3 h-3 mr-1" /> Autofill Metadata
                  </button>
              </div>
          </div>

          <div className="p-0">
            <textarea
              value={editContent}
              onChange={(e) => {
                  setEditContent(e.target.value);
                  if (metadataError) setMetadataError(null);
              }}
              className="w-full h-[400px] p-4 font-mono text-sm focus:outline-none resize-y text-slate-900 bg-white leading-relaxed"
              placeholder="Title: ...&#10;URL: ...&#10;---&#10;Your notes here...&#10;> Tag1, Tag2"
            />
          </div>

          <div className="bg-slate-50 px-4 py-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              onClick={handleCancel}
              className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800 font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700 font-medium flex items-center transition-colors"
            >
              <Save className="w-4 h-4 mr-2" />
              Save Changes
            </button>
          </div>
        </div>

        {/* Validation Alert */}
        <AlertDialog
          isOpen={validationAlert.isOpen}
          onClose={() => setValidationAlert({ isOpen: false, message: '' })}
          title="Missing Required Field"
          message={validationAlert.message}
          type="warning"
        />
      </>
    );
  }

  return (
    <>
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm my-6 hover:shadow-md transition-shadow group">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100">
          <div className="flex justify-between items-start">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <FileText className="w-4 h-4 text-slate-400" />
                <h3 className="text-lg font-bold text-slate-800">{article.title}</h3>
              </div>
              <div className="text-sm text-slate-500 font-medium">
                {article.authors.join(', ')} ({article.year}) • <span className="italic">{article.journal || 'Unknown Journal'}</span>
              </div>
              {article.url && (
                <a href={article.url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-500 hover:underline flex items-center mt-1">
                  Source Link <ExternalLink className="w-3 h-3 ml-1" />
                </a>
              )}
            </div>

            <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
              <button
                onClick={() => setIsEditing(true)}
                className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-full transition-colors"
                title="Edit Source Text"
              >
                <Edit3 className="w-4 h-4" />
              </button>
              <button
                onClick={() => onDelete(article.id)}
                className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors"
                title="Delete"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Notes Body */}
        <div className="p-6 bg-slate-50/50 min-h-[100px]">
          {article.notes.length === 0 ? (
            <div className="text-center py-8 text-slate-400 italic text-sm">
              No notes yet. Click edit to add notes.
            </div>
          ) : (
            article.notes.map((note) => (
              <NoteCard
                  key={note.id}
                  note={note}
                  onEditTag={() => setIsEditing(true)}
                  onAddTag={handleQuickAddTag}
                  availableTags={availableTags}
                  batchMode={batchMode}
                  isSelected={selectedNotes.has(note.id)}
                  onToggleSelect={onToggleNoteSelection}
              />
            ))
          )}
        </div>
      </div>

      {/* Validation Alert */}
      <AlertDialog
        isOpen={validationAlert.isOpen}
        onClose={() => setValidationAlert({ isOpen: false, message: '' })}
        title="Missing Required Field"
        message={validationAlert.message}
        type="warning"
      />
    </>
  );
};

export default ArticleBlock;