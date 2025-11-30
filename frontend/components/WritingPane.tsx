import React, { useState, useRef, useEffect } from 'react';
import { ChevronRight, ChevronDown, Sparkles, Save, FileText, Bot, Loader2, Lock, CheckCircle, XCircle, HelpCircle } from 'lucide-react';
import { TagNode, Note, Writing, Article } from '../types';
import NoteCard from './NoteCard';
import { aiApi } from '../utils/api';
import { isAIUnlocked } from '../utils/aiAuth';
import { Modal } from './Modal';

interface WritingPaneProps {
  tagsTree: TagNode[];
  articles: Article[];
  writing: Writing;
  onSaveWriting: (content: string) => void;
  projectId?: string;
  tagMapping?: Map<string, string>; // tag name -> tag id mapping
  savingFeedback?: { show: boolean; success: boolean; message: string };
}

interface EnrichedNote extends Note {
  articleInfo?: { title: string; authors: string[]; year: string };
}

const WritingPane: React.FC<WritingPaneProps> = ({
  tagsTree,
  articles,
  writing,
  onSaveWriting,
  projectId,
  tagMapping,
  savingFeedback
}) => {
  const [content, setContent] = useState(writing.content);
  const [sidebarWidth, setSidebarWidth] = useState(45); // Percentage
  const [isDragging, setIsDragging] = useState(false);
  const [aiLoading, setAiLoading] = useState<string | null>(null); // 'polish' or 'compose-tagname'
  const [selectedText, setSelectedText] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // --- Resizing Logic ---
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging || !containerRef.current) return;
      
      const containerRect = containerRef.current.getBoundingClientRect();
      const newWidth = ((e.clientX - containerRect.left) / containerRect.width) * 100;
      
      // Clamp between 20% and 70%
      if (newWidth > 20 && newWidth < 70) {
        setSidebarWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);


  // --- Data Logic ---
  const getAllNotes = (): EnrichedNote[] => {
    return articles.flatMap(a => a.notes.map(n => ({
      ...n, 
      articleCitation: `${a.authors[0]} (${a.year})`, 
      articleInfo: { title: a.title, authors: a.authors, year: a.year } 
    })));
  };

  const allNotes = getAllNotes();

  const getNotesForTag = (tagName: string) => {
    return allNotes.filter(n => n.tags.includes(tagName));
  };
  
  const getUncategorizedNotes = () => {
      return allNotes.filter(n => n.tags.length === 0);
  };

  // --- Interaction Logic ---
  const insertText = (textToInsert: string) => {
    setContent(prev => prev + (prev.endsWith('\n\n') ? '' : '\n\n') + textToInsert);
  };

  const handleNoteDoubleClick = (note: EnrichedNote) => {
    const citation = note.articleInfo ? `${note.articleInfo.authors[0]} (${note.articleInfo.year})` : 'Unknown';
    const text = `> ${note.content}\n> (*${citation}*)`;
    insertText(text);
  };

  const handleAIDraft = async (tagName: string, notes: EnrichedNote[], tagIdFromNode?: string) => {
      console.log('handleAIDraft called for:', tagName, 'Notes:', notes.length);
      console.log('State:', { projectId, hasTagMapping: !!tagMapping, isUnlocked: isAIUnlocked(), tagIdFromNode });

      if (notes.length === 0) return;

      // Check if AI is unlocked
      if (!isAIUnlocked()) {
        alert('AI features are locked. Please unlock in Settings first.');
        return;
      }

      const loadingKey = `compose-${tagName}`;
      setAiLoading(loadingKey);

      try {
        // Real Mode: If we have project context, we must use the API
        if (projectId) {
          const tagId = tagIdFromNode || (tagMapping ? tagMapping.get(tagName) : undefined);
          console.log('Tag Lookup:', { tagName, tagId });
          
          if (!tagId) {
             console.error(`Tag ID not found for "${tagName}"`);
             alert(`Error: Could not find ID for tag "${tagName}". Please refresh the page.`);
             setAiLoading(null);
             return;
          }

          // Call real API
          console.log('Calling API compose...');
          const result = await aiApi.compose(tagId, projectId);
          console.log('API Result:', result);
          const draftText = `## ${tagName}\n\n${result.result}\n\n*(Generated from ${result.notes_used} notes)*`;
          insertText(draftText);
          setAiLoading(null);
          return;
        }

        console.log('Falling back to mock mode (no project/tagMapping)');
        // Mock Mode Fallback (only if no project/mapping)
        const draftText = `## ${tagName}\n\n[AI Draft based on ${notes.length} notes]\n\nThe literature on ${tagName} suggests a multifaceted perspective. ${notes[0].articleInfo?.authors[0]} (${notes[0].articleInfo?.year}) argues that "${notes[0].content.substring(0, 50)}...", which aligns with broader trends in the field. However, nuances exist regarding how these factors interact in specific contexts.`;
        insertText(draftText);
      } catch (error) {
        console.error('Failed to generate AI draft:', error);
        alert('Failed to generate AI draft. Please check your AI configuration.');
      } finally {
        setAiLoading(null);
      }
  };

  const handlePolishText = async () => {
      // Check if AI is unlocked
      if (!isAIUnlocked()) {
        alert('AI features are locked. Please unlock in Settings first.');
        return;
      }

      // Get selected text or entire content
      const textarea = textareaRef.current;
      const textToPolish = textarea?.selectionStart !== textarea?.selectionEnd
        ? content.substring(textarea?.selectionStart || 0, textarea?.selectionEnd || 0)
        : content;

      if (!textToPolish.trim()) {
        alert('Please select text or write something to polish.');
        return;
      }

      setAiLoading('polish');

      try {
        const result = await aiApi.polish(textToPolish, 'polish');

        // Replace selected text or entire content
        if (textarea?.selectionStart !== textarea?.selectionEnd) {
          const before = content.substring(0, textarea?.selectionStart || 0);
          const after = content.substring(textarea?.selectionEnd || 0);
          setContent(before + result.result + after);
        } else {
          setContent(result.result);
        }
      } catch (error) {
        console.error('Failed to polish text:', error);
        alert('Failed to polish text. Please check your AI configuration.');
      } finally {
        setAiLoading(null);
      }
  };

  const TreeItem: React.FC<{ node: TagNode; depth?: number }> = ({ node, depth = 0 }) => {
    const [isOpen, setIsOpen] = useState(true);
    const notes = getNotesForTag(node.name);

    return (
      <div className="select-none">
        <div 
            className="group flex items-center justify-between py-1 px-2 hover:bg-slate-100 cursor-pointer rounded text-slate-700"
            style={{ paddingLeft: `${depth * 12 + 8}px` }}
            onClick={() => setIsOpen(!isOpen)}
        >
          <div className="flex items-center flex-1 overflow-hidden">
            {node.children.length > 0 || notes.length > 0 ? (
                isOpen ? <ChevronDown className="w-3 h-3 mr-1 text-slate-400" /> : <ChevronRight className="w-3 h-3 mr-1 text-slate-400" />
            ) : <div className="w-4 h-4" />}
            
            <span className="text-sm font-medium truncate">{node.name}</span>
            <div className="flex items-center ml-2">
                <span className="text-xs text-slate-400 bg-slate-100 px-1.5 rounded-full shrink-0 min-w-[20px] text-center">{notes.length}</span>
                {notes.length > 0 && (
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            handleAIDraft(node.name, notes, node.id);
                        }}
                        disabled={aiLoading === `compose-${node.name}`}
                        className={`ml-1 p-0.5 px-1.5 rounded-full transition-all flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed group ${
                          isAIUnlocked()
                            ? 'text-purple-500 bg-purple-50 hover:bg-purple-100 hover:pr-2'
                            : 'text-slate-300 hover:text-slate-400 hover:bg-slate-50'
                        }`}
                        title={isAIUnlocked() ? `Generate AI Draft for ${node.name}` : 'AI features locked - unlock in Settings'}
                    >
                        {aiLoading === `compose-${node.name}` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : isAIUnlocked() ? (
                          <>
                            <Bot className="w-3.5 h-3.5" />
                            <span className="max-w-0 overflow-hidden group-hover:max-w-[100px] transition-all duration-300 text-[10px] font-medium whitespace-nowrap">AI Compose</span>
                          </>
                        ) : (
                          <Lock className="w-3.5 h-3.5" />
                        )}
                    </button>
                )}
            </div>
          </div>
        </div>

        {isOpen && (
          <div>
            <div className="pl-4 border-l border-slate-200 ml-3 mb-2">
                {notes.map(note => (
                    <div 
                        key={note.id} 
                        className="ml-2 my-2 transform scale-95 origin-left opacity-90 hover:opacity-100 hover:scale-100 transition-all cursor-pointer active:cursor-grabbing"
                        title="Double click to insert into editor"
                    >
                        <NoteCard 
                            note={note} 
                            showCitation 
                            articleInfo={note.articleInfo}
                            onDoubleClick={() => handleNoteDoubleClick(note)}
                        />
                    </div>
                ))}
            </div>
            {node.children.map((child, idx) => (
              <TreeItem key={idx} node={child} depth={depth + 1} />
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div ref={containerRef} className="flex h-full overflow-hidden select-none">
      {/* Left: Notes Navigator */}
      <div style={{ width: `${sidebarWidth}%` }} className="bg-slate-50 border-r border-slate-200 flex flex-col h-full overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-white shrink-0 flex justify-between items-center">
          <h3 className="font-semibold text-slate-700 text-sm uppercase tracking-wide">References</h3>
          <button 
            onClick={() => setShowHelp(true)}
            className="text-sm font-medium text-slate-600 hover:text-blue-600 hover:bg-slate-50 px-2 py-1 rounded-md transition-colors flex items-center gap-1"
            title="Learn about AI features"
          >
            <HelpCircle className="w-4 h-4" />
            Know about AI features
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {tagsTree.map((node, idx) => (
            <TreeItem key={idx} node={node} />
          ))}
          
          <div className="mt-4 pt-4 border-t border-slate-200">
             <div className="px-2 mb-2 text-sm font-medium text-slate-500">Uncategorized</div>
             <div className="pl-4 border-l border-slate-200 ml-3">
                 {getUncategorizedNotes().map(note => (
                     <div key={note.id} className="ml-2 my-2 cursor-pointer hover:scale-100 scale-95 origin-left transition-transform">
                         <NoteCard 
                             note={note} 
                             showCitation 
                             articleInfo={note.articleInfo}
                             onDoubleClick={() => handleNoteDoubleClick(note)}
                         />
                     </div>
                 ))}
             </div>
          </div>
        </div>
      </div>

      {/* Resizer Handle */}
      <div 
        className={`w-4 -ml-2 z-10 cursor-col-resize flex items-center justify-center hover:bg-blue-500/10 group transition-colors ${isDragging ? 'bg-blue-500/20' : ''}`}
        onMouseDown={handleMouseDown}
      >
          <div className={`h-8 w-1 rounded-full bg-slate-300 group-hover:bg-blue-400 transition-colors ${isDragging ? 'bg-blue-500' : ''}`}></div>
      </div>

      {/* Right: Editor */}
      <div style={{ width: `${100 - sidebarWidth}%` }} className="flex flex-col h-full bg-white relative">
        <div className="h-12 border-b border-slate-100 flex items-center justify-between px-4 shrink-0">
             <div className="flex items-center text-slate-500 text-sm">
                 <FileText className="w-4 h-4 mr-2" />
                 Writing Draft
             </div>
             <div className="flex items-center gap-2">
                 <button
                    onClick={handlePolishText}
                    disabled={aiLoading === 'polish'}
                    className={`flex items-center px-3 py-1 text-xs font-medium rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                      isAIUnlocked()
                        ? 'text-purple-600 bg-purple-50 hover:bg-purple-100'
                        : 'text-slate-400 bg-slate-100 hover:bg-slate-200'
                    }`}
                    title={isAIUnlocked() ? 'Polish text with AI' : 'AI features locked - unlock in Settings'}
                 >
                     {aiLoading === 'polish' ? (
                       <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                     ) : isAIUnlocked() ? (
                       <Sparkles className="w-3 h-3 mr-1" />
                     ) : (
                       <Lock className="w-3 h-3 mr-1" />
                     )}
                     AI Polish
                 </button>
                 <button
                    onClick={() => onSaveWriting(content)}
                    className="flex items-center px-3 py-1 text-xs font-medium text-blue-600 bg-blue-50 rounded-full hover:bg-blue-100 transition-colors relative"
                 >
                     <Save className="w-3 h-3 mr-1" />
                     Save
                 </button>
                 {savingFeedback?.show && (
                   <div className={`flex items-center gap-1 px-2 py-1 rounded text-xs font-medium animate-in fade-in slide-in-from-right-2 ${
                     savingFeedback.success
                       ? 'bg-green-50 text-green-700'
                       : 'bg-red-50 text-red-700'
                   }`}>
                     {savingFeedback.success ? (
                       <CheckCircle className="w-3 h-3" />
                     ) : (
                       <XCircle className="w-3 h-3" />
                     )}
                     {savingFeedback.message}
                   </div>
                 )}
             </div>
        </div>
        
        <textarea
          ref={textareaRef}
          className="flex-1 p-8 resize-none focus:outline-none font-serif text-lg leading-loose text-slate-900 bg-white"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="# Introduction..."
        />
      </div>

      {/* AI Help Modal */}
      <Modal isOpen={showHelp} onClose={() => setShowHelp(false)} title="AI Writing Features">
        <div className="space-y-6">
          <div className="flex items-start gap-4">
            <div className="p-2 bg-purple-100 rounded-lg text-purple-600 mt-1">
              <Bot className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-800 mb-1">AI Draft (Compose)</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Automatically synthesizes a draft paragraph based on all notes collected under a specific tag <strong>(including all its sub-tags)</strong>. 
                It cites the sources and attempts to weave the notes into a coherent narrative.
              </p>
              <p className="text-xs text-slate-500 mt-2 italic">
                Click the AI icon next to any tag in the References tree to generate a draft for that section.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4">
            <div className="p-2 bg-blue-100 rounded-lg text-blue-600 mt-1">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-800 mb-1">AI Polish</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Refines your writing to improve clarity, grammar, and academic tone. 
                Select a specific portion of text to polish just that section, or click with no selection to polish the entire document.
              </p>
            </div>
          </div>
          
          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 text-xs text-slate-500">
            <p>
              <strong>Note:</strong> AI features require an unlock password configured in Settings. 
              Results are generated using an external LLM provider (e.g., OpenAI) and should be reviewed for accuracy.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default WritingPane;