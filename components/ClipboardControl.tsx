import React, { useState, useEffect, useRef } from 'react';
import { Clipboard, Copy, ArrowUpRight, Check, ClipboardCopy, X } from 'lucide-react';

interface ClipboardControlProps {
  onSend: (text: string) => void;
  receivedText: string;
}

export const ClipboardControl: React.FC<ClipboardControlProps> = ({ onSend, receivedText }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [hasNew, setHasNew] = useState(false);
  const [justCopied, setJustCopied] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Notify when new text arrives
  useEffect(() => {
    if (receivedText) {
      setHasNew(true);
      if (isOpen) {
        // Optional: Auto-acknowledge if open? Maybe not, keep red dot until interaction.
      }
    }
  }, [receivedText]);

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleOpen = () => {
    setIsOpen(!isOpen);
    if (!isOpen) {
        setHasNew(false);
    }
  };

  const handleSend = () => {
    if (inputText.trim()) {
      onSend(inputText);
      setInputText('');
      setIsOpen(false);
    }
  };

  const handlePasteAndSend = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        onSend(text);
        setIsOpen(false);
      }
    } catch (e) {
      console.error("Clipboard read failed", e);
      alert("Please allow clipboard access or type manually.");
    }
  };

  const handleCopyReceived = () => {
    navigator.clipboard.writeText(receivedText);
    setJustCopied(true);
    setTimeout(() => setJustCopied(false), 2000);
  };

  return (
    <div className="relative" ref={wrapperRef}>
      <button 
        onClick={handleOpen}
        className={`p-2 rounded hover:bg-gray-700 transition-colors relative ${isOpen ? 'bg-gray-700 text-white' : 'text-gray-400'}`}
        title="Clipboard Sync"
      >
        <ClipboardCopy className="w-5 h-5" />
        {hasNew && (
            <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-gray-800 animate-pulse"></span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 top-12 w-80 bg-gray-800 border border-gray-700 rounded-xl shadow-2xl p-4 z-50 animate-in fade-in slide-in-from-top-2">
            
            {/* Header */}
            <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-white text-sm flex items-center gap-2">
                    <Clipboard className="w-4 h-4" /> Shared Clipboard
                </h3>
                <button onClick={() => setIsOpen(false)} className="text-gray-500 hover:text-white">
                    <X className="w-4 h-4" />
                </button>
            </div>

            {/* Receive Section */}
            <div className="mb-4 bg-gray-900 rounded-lg p-3 border border-gray-700">
                <label className="text-[10px] uppercase font-bold text-gray-500 mb-2 block">Latest Received</label>
                {receivedText ? (
                    <div className="space-y-2">
                        <div className="text-sm text-gray-300 bg-gray-800 p-2 rounded max-h-24 overflow-y-auto break-all font-mono">
                            {receivedText}
                        </div>
                        <button 
                            onClick={handleCopyReceived}
                            className="w-full flex items-center justify-center gap-2 py-1.5 bg-gray-700 hover:bg-gray-600 rounded text-xs font-bold text-white transition-colors"
                        >
                            {justCopied ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />}
                            {justCopied ? 'Copied!' : 'Copy to Local'}
                        </button>
                    </div>
                ) : (
                    <p className="text-xs text-gray-600 italic">No data received yet.</p>
                )}
            </div>

            {/* Send Section */}
            <div>
                <label className="text-[10px] uppercase font-bold text-gray-500 mb-2 block">Send to Remote</label>
                <div className="space-y-2">
                    <textarea 
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        placeholder="Type here..."
                        className="w-full bg-gray-900 border border-gray-600 rounded p-2 text-sm text-white focus:outline-none focus:border-blue-500 resize-none h-20"
                    />
                    <div className="flex gap-2">
                        <button 
                            onClick={handlePasteAndSend}
                            className="flex-1 py-2 bg-gray-700 hover:bg-gray-600 text-white text-xs font-bold rounded transition-colors"
                            title="Paste from System Clipboard & Send"
                        >
                            Paste & Send
                        </button>
                        <button 
                            onClick={handleSend}
                            className="flex-1 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded transition-colors flex items-center justify-center gap-1"
                        >
                            Send <ArrowUpRight className="w-3 h-3" />
                        </button>
                    </div>
                </div>
            </div>

        </div>
      )}
    </div>
  );
};