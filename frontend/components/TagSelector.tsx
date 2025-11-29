import React, { useState, useRef, useEffect } from 'react';
import { Search, Plus } from 'lucide-react';

interface TagSelectorProps {
  availableTags: string[]; // Flat list of all tags
  onSelect: (tag: string) => void;
  onClose: () => void;
}

const TagSelector: React.FC<TagSelectorProps> = ({ availableTags, onSelect, onClose }) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const filteredTags = availableTags.filter(t => 
    t.toLowerCase().includes(query.toLowerCase())
  );
  
  // If query is not exact match, allow creating new
  const isExactMatch = filteredTags.some(t => t.toLowerCase() === query.toLowerCase());

  return (
    <div className="absolute top-8 left-0 z-50 w-64 bg-white rounded-lg shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
      <div className="p-2 border-b border-slate-100 relative">
        <Search className="w-4 h-4 absolute left-4 top-3.5 text-slate-400" />
        <input 
          ref={inputRef}
          className="w-full pl-8 pr-2 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-blue-500 focus:bg-white text-slate-900"
          placeholder="Search or create tag..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
                if (filteredTags.length > 0) {
                    onSelect(filteredTags[0]);
                } else if (query.trim()) {
                    onSelect(query.trim());
                }
            }
            if (e.key === 'Escape') onClose();
          }}
        />
      </div>
      
      <div className="max-h-48 overflow-y-auto">
        {filteredTags.map(tag => (
          <button
            key={tag}
            onClick={() => onSelect(tag)}
            className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-blue-50 hover:text-blue-700 block transition-colors"
          >
            {tag}
          </button>
        ))}
        
        {query.trim() && !isExactMatch && (
           <button
             onClick={() => onSelect(query.trim())}
             className="w-full text-left px-4 py-2 text-sm text-blue-600 hover:bg-blue-50 font-medium block border-t border-slate-100"
           >
             <span className="flex items-center">
                <Plus className="w-3 h-3 mr-2" />
                Create "{query}"
             </span>
           </button>
        )}

        {filteredTags.length === 0 && !query.trim() && (
            <div className="px-4 py-3 text-xs text-slate-400 text-center italic">
                Type to search or create
            </div>
        )}
      </div>
    </div>
  );
};

export default TagSelector;