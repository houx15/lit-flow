import React, { useState, useRef, useEffect } from 'react';
import { Tag, Edit2, Plus } from 'lucide-react';
import { Note } from '../types';
import TagSelector from './TagSelector';

interface NoteCardProps {
  note: Note;
  onEditTag?: (noteId: string) => void;
  onAddTag?: (noteId: string, tag: string) => void;
  showCitation?: boolean;
  articleInfo?: { title: string; authors: string[]; year: string };
  availableTags?: string[];
  onDoubleClick?: () => void;
  batchMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (noteId: string) => void;
}

const NoteCard: React.FC<NoteCardProps> = ({
  note,
  onEditTag,
  onAddTag,
  showCitation,
  articleInfo,
  availableTags = [],
  onDoubleClick,
  batchMode = false,
  isSelected = false,
  onToggleSelect
}) => {
  const [showTagSelector, setShowTagSelector] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Click outside listener for selector
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
        if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
            setShowTagSelector(false);
        }
    };
    if (showTagSelector) {
        document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
        document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showTagSelector]);

  return (
    <div
        onDoubleClick={onDoubleClick}
        className={`group relative bg-white border rounded-md p-4 mb-3 hover:border-slate-300 transition-colors shadow-sm ${
          isSelected ? 'border-blue-500 bg-blue-50' : 'border-slate-200'
        }`}
    >
      {/* Batch Mode Checkbox */}
      {batchMode && (
        <div className="absolute top-3 right-3">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => onToggleSelect?.(note.id)}
            className="w-5 h-5 text-blue-600 border-slate-300 rounded focus:ring-blue-500 cursor-pointer"
          />
        </div>
      )}

      {showCitation && articleInfo && (
          <div className="mb-2 text-xs font-semibold text-slate-500 uppercase tracking-wide">
              {articleInfo.authors[0]} et al. ({articleInfo.year})
          </div>
      )}

      <div className="text-slate-800 text-sm leading-relaxed whitespace-pre-wrap font-serif">
        {note.content}
      </div>
      
      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          {note.tags.length > 0 ? (
            note.tags.map((tag, idx) => (
              <span key={idx} className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-100">
                {tag}
              </span>
            ))
          ) : (
            <span className="text-xs text-slate-400 italic flex items-center">
                <Tag className="w-3 h-3 mr-1"/> No tags
            </span>
          )}

          {/* Add Tag Button */}
          {onAddTag && (
              <div className="relative" ref={wrapperRef}>
                <button 
                    onClick={() => setShowTagSelector(!showTagSelector)}
                    className="opacity-0 group-hover:opacity-100 p-0.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-blue-600 transition-all ml-1"
                    title="Add Tag"
                >
                    <Plus className="w-4 h-4" />
                </button>
                {showTagSelector && (
                    <TagSelector 
                        availableTags={availableTags}
                        onClose={() => setShowTagSelector(false)}
                        onSelect={(tag) => {
                            onAddTag(note.id, tag);
                            setShowTagSelector(false);
                        }}
                    />
                )}
              </div>
          )}
        </div>
        
        {onEditTag && (
          <button 
            onClick={() => onEditTag(note.id)}
            className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-blue-600 transition-opacity"
            title="Edit Raw Text"
          >
            <Edit2 className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );
};

export default NoteCard;