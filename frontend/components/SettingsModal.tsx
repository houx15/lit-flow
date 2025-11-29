import React, { useState, useEffect } from 'react';
import { X, Lock, Unlock } from 'lucide-react';
import { isAIUnlocked, storeAIToken, clearAIToken } from '../utils/aiAuth';
import { aiApi } from '../utils/api';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const [unlocked, setUnlocked] = useState(false);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Check unlock status on mount and when modal opens
  useEffect(() => {
    setUnlocked(isAIUnlocked());
  }, [isOpen]);

  const handleUnlock = async () => {
    if (!password.trim()) {
      setError('Please enter password');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const result = await aiApi.unlock(password);
      storeAIToken(result.token, result.expires_at);
      setUnlocked(true);
      setPassword('');
      alert('AI features unlocked successfully!');
    } catch (err: any) {
      setError(err.message || 'Incorrect password');
    } finally {
      setLoading(false);
    }
  };

  const handleLock = () => {
    clearAIToken();
    setUnlocked(false);
    setPassword('');
    alert('AI features locked');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm">
      <div className="bg-white rounded-lg shadow-xl w-[500px] overflow-hidden animate-in fade-in zoom-in duration-200">
        <div className="flex justify-between items-center p-4 border-b border-slate-100">
          <h2 className="text-lg font-semibold text-slate-800">Settings</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* AI Access Control */}
          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-3 border-b border-slate-100 pb-1">AI Access Control</h3>

            {unlocked ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 px-3 py-2 rounded-md">
                  <Unlock className="w-4 h-4" />
                  <span>AI features are unlocked</span>
                </div>
                <button
                  onClick={handleLock}
                  className="px-4 py-2 bg-red-100 text-red-700 text-sm rounded hover:bg-red-200 transition-colors flex items-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  Lock AI Features
                </button>
                <p className="text-xs text-slate-500">
                  Session will expire in 24 hours or when you close the browser.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm text-amber-700 bg-amber-50 px-3 py-2 rounded-md">
                  <Lock className="w-4 h-4" />
                  <span>AI features are locked</span>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Enter password to unlock AI features
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleUnlock()}
                    placeholder="Enter password..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    disabled={loading}
                  />
                  {error && (
                    <p className="text-xs text-red-600 mt-1">{error}</p>
                  )}
                </div>
                <button
                  onClick={handleUnlock}
                  disabled={loading}
                  className="px-4 py-2 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Unlock className="w-4 h-4" />
                  {loading ? 'Unlocking...' : 'Unlock AI Features'}
                </button>
                <p className="text-xs text-slate-500">
                  Once unlocked, you can use AI polish and compose features.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-600 text-white rounded-md text-sm font-medium hover:bg-slate-700 flex items-center shadow-sm"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;