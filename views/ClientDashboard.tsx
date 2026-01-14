import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Sparkles, Clock, Loader2, MousePointer2, Video, Square, Keyboard, Signal, Wifi } from 'lucide-react';
import { ChatBox } from '../components/ChatBox';
import { AiSidebar } from '../components/AiSidebar';
import { ChatMessage, ConnectionQuality } from '../types';
import { ClipboardControl } from '../components/ClipboardControl';

interface ClientDashboardProps {
  remoteStream: MediaStream | null;
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  onDisconnect: () => void;
  onCursorMove: (x: number, y: number) => void;
  onSendClipboard?: (text: string) => void;
  receivedClipboardText?: string;
  onSendClick?: (button: 'left' | 'right' | 'middle') => void;
  onSendKey?: (key: string) => void;
  quality?: ConnectionQuality | null;
}

const formatTime = (seconds: number) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

const QualityIndicator: React.FC<{ quality: ConnectionQuality | null | undefined }> = ({ quality }) => {
    if (!quality) return (
        <div className="flex items-center gap-1 text-gray-500 text-xs">
            <Wifi className="w-4 h-4" />
            <span>Connecting...</span>
        </div>
    );

    const { latency, packetLoss, bitrate } = quality;
    
    // Determine color based on latency
    let color = "text-green-500";
    let status = "Good";
    if (latency > 150) { color = "text-yellow-500"; status = "Fair"; }
    if (latency > 300) { color = "text-red-500"; status = "Poor"; }

    return (
        <div className="group relative flex items-center gap-2 px-2 py-1 rounded hover:bg-gray-800 cursor-help transition-colors">
            <Signal className={`w-4 h-4 ${color}`} />
            <div className="flex flex-col leading-none">
                <span className={`text-[10px] font-bold ${color}`}>{latency}ms</span>
                <span className="text-[9px] text-gray-500 uppercase">{bitrate} Mbps</span>
            </div>
            
            {/* Tooltip */}
            <div className="absolute top-full left-0 mt-2 w-48 bg-gray-900 border border-gray-700 p-3 rounded-lg shadow-xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
                <h4 className="text-xs font-bold text-gray-300 mb-2 border-b border-gray-700 pb-1">Connection Stats</h4>
                <div className="space-y-1 text-xs">
                    <div className="flex justify-between">
                        <span className="text-gray-500">Status:</span>
                        <span className={color}>{status}</span>
                    </div>
                    <div className="flex justify-between">
                        <span className="text-gray-500">Latency:</span>
                        <span className="text-gray-200">{latency} ms</span>
                    </div>
                    <div className="flex justify-between">
                        <span className="text-gray-500">Bitrate:</span>
                        <span className="text-gray-200">{bitrate} Mbps</span>
                    </div>
                    <div className="flex justify-between">
                        <span className="text-gray-500">Packet Loss:</span>
                        <span className={`font-mono ${packetLoss > 1 ? 'text-red-400' : 'text-green-400'}`}>{packetLoss}%</span>
                    </div>
                </div>
            </div>
        </div>
    );
};

const ClientDashboard: React.FC<ClientDashboardProps> = ({ 
    remoteStream, 
    messages, 
    onSendMessage, 
    onDisconnect, 
    onCursorMove,
    onSendClipboard = () => {},
    receivedClipboardText = '',
    onSendClick = (_: 'left' | 'right' | 'middle') => {},
    onSendKey = (_: string) => {},
    quality
}) => {
  const [showChat, setShowChat] = useState(false);
  const [showAi, setShowAi] = useState(false);
  const [duration, setDuration] = useState(0);
  const [inputControlActive, setInputControlActive] = useState(false);
  
  // Recording State
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const interval = setInterval(() => setDuration(d => d + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (videoRef.current && remoteStream) {
      videoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  // Capture global keystrokes when input control is active and chat is closed
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        if (!inputControlActive || showChat || showAi) return;
        // Don't capture system shortcuts
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        
        onSendKey(e.key);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [inputControlActive, showChat, showAi, onSendKey]);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  // Handle Mouse Movement to send cursor position
  const handleMouseMove = (e: React.MouseEvent) => {
    if (videoRef.current) {
        const rect = videoRef.current.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;

        if (x >= 0 && x <= 1 && y >= 0 && y <= 1) {
            onCursorMove(x, y);
        }
    }
  };

  const handleMouseClick = (e: React.MouseEvent) => {
    if (inputControlActive) {
        const button = e.button === 0 ? 'left' : e.button === 2 ? 'right' : 'middle';
        onSendClick(button);
    }
  };

  const handleToggleRecord = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  const startRecording = () => {
    if (!remoteStream) return;
    try {
      const recorder = new MediaRecorder(remoteStream, { mimeType: 'video/webm' });
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = `AiDesk-Rec.webm`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
    } catch (err) {
      console.error("Failed to start recording:", err);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-gray-900 relative">
       {/* Header */}
       <header className="h-14 bg-gray-800 border-b border-gray-700 flex items-center justify-between px-6 shrink-0 z-20">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse"></span>
            <span className="font-bold text-white tracking-tight">Connected</span>
          </div>
          <div className="h-4 w-px bg-gray-600"></div>
          <QualityIndicator quality={quality} />
          <div className="h-4 w-px bg-gray-600"></div>
          <div className="flex items-center gap-2 text-gray-400 text-sm font-mono">
             <Clock className="w-3.5 h-3.5" />
             {formatTime(duration)}
          </div>
          {isRecording && (
            <div className="flex items-center gap-2 px-2 py-0.5 rounded bg-red-900/50 border border-red-500/50 animate-pulse">
                <div className="w-2 h-2 rounded-full bg-red-500"></div>
                <span className="text-xs text-red-200 font-bold">REC</span>
            </div>
          )}
        </div>
        
        <div className="flex items-center gap-3">
           <ClipboardControl onSend={onSendClipboard} receivedText={receivedClipboardText} />

           {/* Input Control Toggle */}
           <button 
             onClick={() => setInputControlActive(!inputControlActive)}
             className={`flex items-center gap-2 px-3 py-1.5 rounded text-sm font-bold transition-all ${
               inputControlActive 
                 ? 'bg-green-600 hover:bg-green-700 text-white' 
                 : 'bg-gray-700 hover:bg-gray-600 text-gray-400'
             }`}
             title={inputControlActive ? "Remote Control Active" : "Enable Remote Control"}
           >
             <Keyboard className="w-4 h-4" />
             {inputControlActive ? 'Control On' : 'View Only'}
           </button>

           <button 
             onClick={handleToggleRecord}
             className={`flex items-center gap-2 px-3 py-1.5 rounded text-sm font-bold transition-all ${
               isRecording 
                 ? 'bg-red-600 hover:bg-red-700 text-white' 
                 : 'bg-gray-700 hover:bg-gray-600 text-gray-200 hover:text-white'
             }`}
           >
             {isRecording ? <Square className="w-4 h-4 fill-current" /> : <Video className="w-4 h-4" />}
             {isRecording ? 'Stop' : 'Rec'}
           </button>

          <button onClick={() => setShowChat(!showChat)} className={`p-2 rounded hover:bg-gray-700 transition-colors ${showChat ? 'bg-gray-700 text-white' : 'text-gray-400'}`}>
            <MessageSquare className="w-5 h-5" />
          </button>
           <button onClick={() => setShowAi(!showAi)} className={`flex items-center gap-2 px-3 py-1.5 rounded bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium transition-colors`}>
            <Sparkles className="w-4 h-4" />
            <span>AI</span>
          </button>
          <button onClick={onDisconnect} className="px-4 py-1.5 bg-gray-700 hover:bg-red-600 text-white text-sm font-bold rounded transition-colors">
            Close
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden relative bg-black items-center justify-center" ref={containerRef}>
          {remoteStream ? (
            <div className="relative w-full h-full flex items-center justify-center">
                 <video 
                    ref={videoRef} 
                    autoPlay 
                    playsInline 
                    onMouseMove={handleMouseMove}
                    onClick={handleMouseClick}
                    className={`max-w-full max-h-full object-contain shadow-2xl ${inputControlActive ? 'cursor-none' : 'cursor-crosshair'}`}
                />
                {!inputControlActive && (
                    <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-black/50 text-white/70 px-3 py-1 rounded-full text-xs pointer-events-none backdrop-blur">
                        <div className="flex items-center gap-2">
                            <MousePointer2 className="w-3 h-3" />
                            <span>View Mode. Click "Control" to interact.</span>
                        </div>
                    </div>
                )}
            </div>
            ) : (
                <div className="text-gray-500 flex flex-col items-center animate-pulse">
                    <Loader2 className="w-10 h-10 mb-4 animate-spin" />
                    <p>Receiving video stream...</p>
                </div>
            )}

        {showChat && (
            <div className="w-80 border-l border-gray-700 bg-gray-800 absolute right-0 top-0 h-full z-20 shadow-xl">
                <ChatBox messages={messages} onSend={onSendMessage} />
            </div>
        )}

        <AiSidebar videoRef={videoRef} isOpen={showAi} onClose={() => setShowAi(false)} />
      </div>
    </div>
  );
};

export default ClientDashboard;