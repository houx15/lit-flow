import React, { useState, useEffect, useMemo } from 'react';
import { Save, Hash, AlertCircle, Edit2, ChevronRight, ChevronDown, X } from 'lucide-react';
import { TagNode, Article } from '../types';
import { parseTagTree } from '../utils/parsers';

interface TagTreeEditorProps {
  markdown: string;
  onSave: () => void;
  onCancel?: () => void;
  onChange?: (markdown: string) => void;
  onTagClick: (tag: string) => void;
  readOnly?: boolean;
  activeFilterTag?: string | null;
  articles?: Article[]; // Passed to calculate counts
}

const TagTreeEditor: React.FC<TagTreeEditorProps> = ({
  markdown,
  onSave,
  onCancel,
  onChange,
  onTagClick,
  readOnly,
  activeFilterTag,
  articles = []
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [content, setContent] = useState(markdown);

  useEffect(() => {
    setContent(markdown);
  }, [markdown]);

  // Track if content has been modified
  const isDirty = useMemo(() => content !== markdown, [content, markdown]);

  // Parse tree for view mode
  const treeRoot = useMemo(() => parseTagTree(content), [content]);

  // Calculate counts map: tag -> count
  const tagCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    articles.forEach(article => {
      article.notes.forEach(note => {
        note.tags.forEach(tag => {
          counts[tag] = (counts[tag] || 0) + 1;
        });
      });
    });
    return counts;
  }, [articles]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newContent = e.target.value;
    setContent(newContent);
    if (onChange) {
      onChange(newContent);
    }
  };

  const handleSave = () => {
    onSave();
    setIsEditing(false);
  };

  const handleCancel = () => {
    if (onCancel) {
      onCancel();
    }
    setContent(markdown); // Reset to original
    setIsEditing(false);
  };

  const handleToggleEdit = () => {
    if (isEditing && isDirty) {
        handleSave();
    }
    setIsEditing(!isEditing);
  };

  // Recursive Tree Component
  const TreeNodeItem: React.FC<{ node: TagNode; depth?: number }> = ({ node, depth = 0 }) => {
    const [isOpen, setIsOpen] = useState(true);
    const count = tagCounts[node.name] || 0;
    const isActive = activeFilterTag === node.name;
    const hasChildren = node.children && node.children.length > 0;

    return (
      <div className="select-none">
        <div 
          className={`flex items-center py-1.5 px-2 rounded-md cursor-pointer transition-colors mb-0.5
            ${isActive 
                ? 'bg-blue-100 text-blue-700 font-medium' 
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          style={{ paddingLeft: `${depth * 16 + 8}px` }}
          onClick={(e) => {
              e.stopPropagation();
              onTagClick(node.name);
          }}
        >
          <div 
            className="p-0.5 rounded-sm hover:bg-slate-200 text-slate-400 mr-1"
            onClick={(e) => {
              if (hasChildren) {
                e.stopPropagation();
                setIsOpen(!isOpen);
              }
            }}
          >
            {hasChildren ? (
              isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />
            ) : (
                <div className="w-3 h-3" /> // Spacer
            )}
          </div>

          <span className="flex-1 text-sm truncate">{node.name}</span>
          
          {count > 0 && (
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full ml-2 ${isActive ? 'bg-blue-200 text-blue-800' : 'bg-slate-100 text-slate-500'}`}>
              {count}
            </span>
          )}
        </div>

        {isOpen && node.children.map((child, idx) => (
          <TreeNodeItem key={idx} node={child} depth={depth + 1} />
        ))}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 border-r border-slate-200">
      {/* Header */}
      <div className="h-10 px-4 border-b border-slate-200 flex justify-between items-center bg-white shrink-0">
        <h2 className="font-semibold text-slate-700 flex items-center text-sm">
          <Hash className="w-3.5 h-3.5 mr-2 text-slate-500" />
          Structure
        </h2>

        {!readOnly && (
          <div className="flex items-center gap-2">
            {isEditing ? (
              <>
                <button
                  onClick={handleCancel}
                  className="px-3 py-1 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors"
                  title="Cancel editing"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  className="px-3 py-1 text-xs font-medium text-white bg-blue-600 rounded hover:bg-blue-700 transition-colors flex items-center gap-1"
                  title="Save structure"
                >
                  <Save className="w-3 h-3" />
                  Save
                </button>
              </>
            ) : (
              <button
                onClick={handleToggleEdit}
                className="p-1.5 rounded transition-colors text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                title="Edit Structure"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto bg-white">
        {isEditing ? (
            <textarea
                value={content}
                onChange={handleChange}
                className="w-full h-full p-4 font-mono text-sm bg-white focus:outline-none resize-none text-slate-900 leading-relaxed border-none"
                placeholder="- Root Tag&#10;  - Child Tag"
                spellCheck={false}
            />
        ) : (
            <div className="p-2">
                {treeRoot.length === 0 ? (
                    <div className="p-4 text-xs text-slate-400 text-center italic">
                        Empty structure.<br/>Click edit to add tags.
                    </div>
                ) : (
                    treeRoot.map((node, idx) => (
                        <TreeNodeItem key={idx} node={node} />
                    ))
                )}
            </div>
        )}
      </div>

      {/* Footer / Status */}
      {isEditing && (
        <div className="p-2 border-t border-slate-200 bg-slate-50 text-xs text-slate-500 flex justify-between items-center">
            <span>Markdown Mode</span>
            {isDirty && <span className="text-amber-600 flex items-center"><AlertCircle className="w-3 h-3 mr-1"/> Unsaved</span>}
        </div>
      )}
    </div>
  );
};

export default TagTreeEditor;