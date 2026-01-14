import React, { useState } from 'react';
import { Sparkles, Loader2, X, AlertCircle } from 'lucide-react';
import { analyzeScreen } from '../services/geminiService';

interface AiSidebarProps {
  videoRef: React.RefObject<HTMLVideoElement>;
  isOpen: boolean;
  onClose: () => void;
}

export const AiSidebar: React.FC<AiSidebarProps> = ({ videoRef, isOpen, onClose }) => {
  const [analysis, setAnalysis] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [prompt, setPrompt] = useState("Explain what is on the screen and suggest fixes for any errors.");

  if (!isOpen) return null;

  const handleAnalyze = async () => {
    if (!videoRef.current) return;
    
    setLoading(true);
    setAnalysis('');

    try {
      // Capture frame
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        const base64 = canvas.toDataURL('image/png');
        const result = await analyzeScreen(base64, prompt);
        setAnalysis(result);
      }
    } catch (e) {
      setAnalysis("Error capturing or analyzing screen.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="absolute right-0 top-0 h-full w-80 bg-gray-900 border-l border-gray-700 shadow-2xl z-50 flex flex-col transform transition-transform duration-300">
      <div className="p-4 border-b border-gray-700 flex justify-between items-center bg-gray-800">
        <div className="flex items-center gap-2 text-blue-400 font-bold">
          <Sparkles className="w-5 h-5" />
          <span>Gemini AI Assistant</span>
        </div>
        <button onClick={onClose} className="text-gray-400 hover:text-white">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="space-y-2">
          <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Ask Gemini</label>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="w-full h-24 bg-gray-800 border border-gray-600 rounded-lg p-3 text-sm text-gray-200 focus:outline-none focus:border-blue-500 resize-none"
            placeholder="Ask about the screen..."
          />
          <button
            onClick={handleAnalyze}
            disabled={loading}
            className="w-full py-2 bg-gradient-to-r from-blue-600 to-purple-600 rounded-lg text-white font-medium hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Analyze Screen
          </button>
        </div>

        {analysis && (
          <div className="space-y-2 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Analysis Result</label>
            <div className="bg-gray-800 rounded-lg p-4 text-sm text-gray-200 leading-relaxed border border-gray-700 whitespace-pre-wrap">
              {analysis}
            </div>
          </div>
        )}
        
        {!analysis && !loading && (
          <div className="text-center py-10 text-gray-500 space-y-2">
            <AlertCircle className="w-8 h-8 mx-auto opacity-50" />
            <p className="text-xs">
              Capture the current screen state and let Gemini AI diagnose issues or summarize content.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
