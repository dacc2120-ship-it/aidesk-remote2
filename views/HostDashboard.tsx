import React, { useEffect, useState } from 'react';
import { Monitor, MessageSquare, Clock, Lock } from 'lucide-react';
import { ChatMessage, CursorPosition } from '../types';
import { ChatBox } from '../components/ChatBox';
import { ClipboardControl } from '../components/ClipboardControl';

interface HostDashboardProps {
  peerId: string;
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  onDisconnect: () => void;
  remoteCursor: CursorPosition | null;
  isUnattended?: boolean;
  
  onSendClipboard?: (text: string) => void;
  receivedClipboardText?: string;
}

const formatTime = (seconds: number) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

const HostDashboard: React.FC<HostDashboardProps> = ({ 
    peerId, 
    messages, 
    onSendMessage, 
    onDisconnect, 
    remoteCursor, 
    isUnattended = false,
    onSendClipboard = () => {},
    receivedClipboardText = ''
}) => {
  const [showChat, setShowChat] = useState(false);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => setDuration(d => d + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="h-screen flex flex-col bg-gray-900 relative">
      {/* Header */}
      <header className="h-14 bg-gray-800 border-b border-gray-700 flex items-center justify-between px-6 shrink-0 z-20">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${isUnattended ? 'bg-red-500' : 'bg-green-500'} animate-pulse`}></span>
            <span className="font-bold text-white tracking-tight">
                {isUnattended ? 'Unattended Server Active' : 'Session Active'}
            </span>
          </div>
          <div className="h-4 w-px bg-gray-600"></div>
          <div className="flex items-center gap-2 text-gray-400 text-sm font-mono">
             <Clock className="w-3.5 h-3.5" />
             {formatTime(duration)}
          </div>
        </div>
        
        <div className="flex items-center gap-3">
           {/* Clipboard Control */}
           <ClipboardControl 
              onSend={onSendClipboard}
              receivedText={receivedClipboardText}
           />

           <button 
            onClick={() => setShowChat(!showChat)}
            className={`p-2 rounded hover:bg-gray-700 transition-colors ${showChat ? 'bg-gray-700 text-white' : 'text-gray-400'}`}
          >
            <MessageSquare className="w-5 h-5" />
          </button>
          <button 
            onClick={onDisconnect}
            className="px-4 py-1.5 bg-red-600 hover:bg-red-500 text-white text-sm font-bold rounded shadow-lg shadow-red-600/20"
          >
            {isUnattended ? 'Stop Server' : 'End Session'}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden relative bg-black">
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-6 relative">
             
             {/* Ghost Cursor Overlay */}
             {remoteCursor && (
                 <div 
                    className="absolute w-4 h-4 bg-red-500 rounded-full border-2 border-white shadow-xl z-50 pointer-events-none transition-all duration-75 ease-linear flex items-center justify-center"
                    style={{ 
                        left: `${remoteCursor.x * 100}%`, 
                        top: `${remoteCursor.y * 100}%`,
                        transform: 'translate(-50%, -50%)'
                    }}
                 >
                    <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 bg-red-600 text-white text-[10px] px-1 rounded whitespace-nowrap">
                        Client
                    </div>
                 </div>
             )}

             <div className="w-24 h-24 bg-gray-800 rounded-2xl flex items-center justify-center mb-4 relative">
                <Monitor className="w-12 h-12 text-blue-500" />
                {isUnattended && (
                    <div className="absolute -top-2 -right-2 bg-red-600 rounded-full p-1.5 border-4 border-gray-900">
                        <Lock className="w-4 h-4 text-white" />
                    </div>
                )}
             </div>
             
             <div>
                <h2 className="text-2xl font-bold text-white">
                    {isUnattended ? 'Waiting for Secure Connections' : 'Sharing Your Screen'}
                </h2>
                <p className="text-gray-400 mt-2 max-w-md mx-auto">
                    {isUnattended 
                        ? 'Unattended mode is active. Users with the password can connect automatically.'
                        : 'You are currently sharing your screen. You can see their cursor position as a red dot.'
                    }
                </p>
             </div>
             
             <div className="bg-gray-900 border border-gray-700 p-4 rounded-xl flex items-center gap-8">
                 <div className="text-left">
                     <p className="text-xs text-gray-500 uppercase font-bold">Session ID</p>
                     <p className="text-lg font-mono text-white">{peerId}</p>
                 </div>
                 {isUnattended && (
                     <div className="text-left border-l border-gray-700 pl-8">
                        <p className="text-xs text-gray-500 uppercase font-bold">Status</p>
                        <p className="text-lg font-mono text-green-400">Listening</p>
                     </div>
                 )}
             </div>
        </div>

        {/* Floating Chat Sidebar */}
        {showChat && (
            <div className="w-80 border-l border-gray-700 bg-gray-800 absolute right-0 top-0 h-full z-20 shadow-xl">
                <ChatBox messages={messages} onSend={onSendMessage} />
            </div>
        )}
      </div>
    </div>
  );
};

export default HostDashboard;