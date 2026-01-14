import { useState, useRef, useEffect, useCallback } from 'react';
import { ConnectionStatus, ChatMessage, AppRole, CursorPosition, ConnectionQuality } from '../types';
import Peer, { DataConnection, MediaConnection } from 'peerjs';

export const useWebRTC = () => {
  const [status, setStatus] = useState<ConnectionStatus>(ConnectionStatus.IDLE);
  const [role, setRole] = useState<AppRole>(null);
  const [peerId, setPeerId] = useState<string>(''); 
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [incomingCallerId, setIncomingCallerId] = useState<string>('');
  const [remoteCursor, setRemoteCursor] = useState<CursorPosition | null>(null);
  const [quality, setQuality] = useState<ConnectionQuality | null>(null);
  
  // Clipboard State
  const [receivedClipboard, setReceivedClipboard] = useState<string>('');

  // Unattended Access State
  const [hostPassword, setHostPassword] = useState<string | null>(null);
  const [isUnattendedMode, setIsUnattendedMode] = useState(false);

  const peerRef = useRef<Peer | null>(null);
  const connRef = useRef<DataConnection | null>(null);
  const callRef = useRef<MediaConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  // Generate or Load Fixed ID on mount
  useEffect(() => {
    // Prevent double initialization in StrictMode
    if (peerRef.current) return;

    // --- FIXED ID LOGIC START ---
    // Try to get existing ID from local storage
    let id = localStorage.getItem('aiDesk_device_id');
    
    // If no ID exists, generate one and save it
    if (!id) {
        id = Math.floor(100000000 + Math.random() * 900000000).toString();
        localStorage.setItem('aiDesk_device_id', id);
    }
    
    setPeerId(id);
    // --- FIXED ID LOGIC END ---

    // Initialize PeerJS
    const peer = new Peer(id, { 
      debug: 1,
      config: {
        iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' }
        ]
      }
    });
    
    peerRef.current = peer;

    peer.on('open', (pid) => {
      console.log('My Fixed ID:', pid);
      setPeerId(pid); 
    });

    // Handle ID collision or errors
    peer.on('error', (err: any) => {
        console.error("PeerJS Error:", err);
        // If ID is taken (rare collision or zombie session), we must fallback
        if (err.type === 'unavailable-id') {
            const newId = id + '-' + Math.floor(Math.random() * 100);
            console.warn(`Fixed ID ${id} is taken. Trying temporary ID ${newId}`);
            // We do NOT save this new ID to localStorage, hoping the original ID frees up later
            setStatus(ConnectionStatus.ERROR);
        } else {
            setStatus(ConnectionStatus.ERROR);
        }
    });

    // Handle INCOMING connection (I become Host)
    peer.on('connection', (conn) => {
      // Unattended Mode Logic
      const isPasswordValid = hostPassword && conn.metadata?.password === hostPassword;

      if (isUnattendedMode && localStreamRef.current && isPasswordValid) {
          console.log("Unattended access authenticated for:", conn.peer);
          
          if (connRef.current && connRef.current.open) {
              connRef.current.close();
          }

          connRef.current = conn;
          setupDataConnection(conn);
          
          const call = peer.call(conn.peer, localStreamRef.current);
          callRef.current = call;
          
          sendMessage("Connected via Unattended Access");
          return;
      }

      // Manual Approval Logic
      if (connRef.current && connRef.current.open) {
        conn.close(); // Busy
        return;
      }
      
      console.log("Incoming Data Connection from:", conn.peer);
      
      connRef.current = conn;
      setIncomingCallerId(conn.peer);
      setStatus(ConnectionStatus.INCOMING_CONNECTION);
    });

    // Handle INCOMING call (I become Client - receiving stream)
    peer.on('call', (call) => {
      console.log("Incoming Call (Stream)");
      call.answer(); // Answer empty
      callRef.current = call;
      
      call.on('stream', (stream) => {
        setRemoteStream(stream);
        setStatus(ConnectionStatus.CONNECTED);
        setRole('client');
      });
    });

    return () => {
        // We do not destroy peer here to avoid reconnection issues during hot-reload
    };
  }, [hostPassword, isUnattendedMode]); 

  // --- WAKE LOCK & CONNECTION MONITORING ---
  useEffect(() => {
    // Manage Wake Lock
    const requestWakeLock = async () => {
        if (status === ConnectionStatus.CONNECTED && 'wakeLock' in navigator) {
            try {
                wakeLockRef.current = await navigator.wakeLock.request('screen');
                console.log('Wake Lock active');
            } catch (err) {
                console.error(`${err} - Wake Lock failed`);
            }
        }
    };

    const releaseWakeLock = async () => {
        if (wakeLockRef.current) {
            await wakeLockRef.current.release();
            wakeLockRef.current = null;
            console.log('Wake Lock released');
        }
    };

    if (status === ConnectionStatus.CONNECTED) {
        requestWakeLock();
    } else {
        releaseWakeLock();
        setQuality(null);
        return;
    }

    // Connection Quality Monitoring
    let lastBytesReceived = 0;
    let lastTimestamp = Date.now();

    const interval = setInterval(async () => {
      const pc = callRef.current?.peerConnection;
      if (!pc) return;

      try {
        const stats = await pc.getStats();
        let latency = 0;
        let packetsLost = 0;
        let packetsReceived = 0;
        let bytesReceived = 0;
        let foundCandidatePair = false;

        stats.forEach(report => {
          if (report.type === 'candidate-pair' && report.state === 'succeeded') {
            latency = report.currentRoundTripTime ? report.currentRoundTripTime * 1000 : 0;
            foundCandidatePair = true;
          }
          if (report.type === 'inbound-rtp' && (report.kind === 'video' || report.mediaType === 'video')) {
            packetsLost = report.packetsLost || 0;
            packetsReceived = report.packetsReceived || 0;
            bytesReceived = report.bytesReceived || 0;
          }
        });

        // Calculate Bitrate
        const now = Date.now();
        const timeDiff = (now - lastTimestamp) / 1000; // seconds
        let bitrate = 0;
        if (timeDiff > 0 && bytesReceived > 0) {
           bitrate = ((bytesReceived - lastBytesReceived) * 8) / (1000 * 1000 * timeDiff); // Mbps
           lastBytesReceived = bytesReceived;
        }
        lastTimestamp = now;

        // Calculate Packet Loss %
        const totalPackets = packetsLost + packetsReceived;
        const lossRate = totalPackets > 0 ? (packetsLost / totalPackets) * 100 : 0;

        if (foundCandidatePair) {
           setQuality({
               latency: Math.round(latency),
               packetLoss: parseFloat(lossRate.toFixed(2)),
               bitrate: parseFloat(bitrate.toFixed(2))
           });
        }
      } catch (e) {
        console.warn("Failed to get stats", e);
      }
    }, 2000);

    return () => {
        clearInterval(interval);
        releaseWakeLock();
    };
  }, [status, role]);

  // --- ACTIONS ---

  const startUnattended = async (password: string) => {
     try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        localStreamRef.current = stream;
        setHostPassword(password);
        setIsUnattendedMode(true);
        setRole('host');
        setStatus(ConnectionStatus.CONNECTED);

        stream.getVideoTracks()[0].onended = () => {
            resetSession();
        };
     } catch (e) {
        console.error("Failed to start unattended mode", e);
        setStatus(ConnectionStatus.ERROR);
     }
  };

  const connectToHost = (targetId: string, password?: string) => {
    if (!peerRef.current) return;
    const cleanId = targetId.replace(/\s/g, '');
    
    setStatus(ConnectionStatus.CONNECTING);
    setRole('client');

    const conn = peerRef.current.connect(cleanId, {
        metadata: { password }
    });
    connRef.current = conn;

    conn.on('open', () => {
      console.log("Data Connected to Host");
      setupDataConnection(conn);
    });

    conn.on('error', () => setStatus(ConnectionStatus.ERROR));
  };

  const acceptIncomingConnection = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      localStreamRef.current = stream;
      setRole('host');

      setupDataConnection(connRef.current);

      if (peerRef.current && incomingCallerId) {
        const call = peerRef.current.call(incomingCallerId, stream);
        callRef.current = call;
        setStatus(ConnectionStatus.CONNECTED);
      }

      stream.getVideoTracks()[0].onended = () => {
        resetSession();
      };

    } catch (e) {
      console.error("Failed to get stream", e);
      resetSession();
    }
  };

  const rejectIncomingConnection = () => {
    if (connRef.current) connRef.current.close();
    setIncomingCallerId('');
    setStatus(ConnectionStatus.IDLE);
  };

  // --- DATA HANDLING ---

  const setupDataConnection = (conn: DataConnection | null) => {
      if (!conn) return;
      conn.on('data', handleData);
      conn.on('close', resetSession);
      conn.on('error', () => setStatus(ConnectionStatus.ERROR));
  };

  const handleData = (data: any) => {
    try {
      const msg = JSON.parse(data as string);
      
      if (msg.type === 'chat') {
        setMessages(prev => [...prev, { ...msg, sender: 'peer' }]);
      } else if (msg.type === 'clipboard') {
        setReceivedClipboard(msg.text);
      }
      
      // Control Messages (Handle if Electron is present)
      else if (msg.type === 'cursor') {
        setRemoteCursor({ x: msg.x, y: msg.y });
        if (window.electron && role === 'host') {
             window.electron.moveMouse(msg.x, msg.y);
        }
      } else if (msg.type === 'click') {
        if (window.electron && role === 'host') {
            window.electron.clickMouse(msg.button || 'left');
        }
      } else if (msg.type === 'key') {
        if (window.electron && role === 'host') {
            window.electron.typeKey(msg.key);
        }
      }

    } catch (e) {
      console.error(e);
    }
  };

  const sendMessage = (text: string) => {
    if (connRef.current?.open) {
      const msg = { type: 'chat', id: Date.now().toString(), text, timestamp: Date.now() };
      connRef.current.send(JSON.stringify(msg));
      setMessages(prev => [...prev, { ...msg, sender: 'me' }]);
    }
  };
  
  const sendClipboard = (text: string) => {
    if (connRef.current?.open) {
        connRef.current.send(JSON.stringify({ type: 'clipboard', text }));
    }
  };

  const sendCursorPosition = (x: number, y: number) => {
    if (connRef.current?.open) {
      connRef.current.send(JSON.stringify({ type: 'cursor', x, y }));
    }
  };

  const sendClick = (button: 'left' | 'right' | 'middle') => {
    if (connRef.current?.open) {
        connRef.current.send(JSON.stringify({ type: 'click', button }));
    }
  };

  const sendKey = (key: string) => {
    if (connRef.current?.open) {
        connRef.current.send(JSON.stringify({ type: 'key', key }));
    }
  };

  const resetSession = useCallback(() => {
    if (callRef.current) callRef.current.close();
    if (connRef.current) connRef.current.close();
    if (localStreamRef.current) localStreamRef.current.getTracks().forEach(t => t.stop());
    
    setRemoteStream(null);
    setLocalStreamRef(null);
    setRole(null);
    setStatus(ConnectionStatus.IDLE);
    setIncomingCallerId('');
    setMessages([]);
    setRemoteCursor(null);
    setHostPassword(null);
    setIsUnattendedMode(false);
    setReceivedClipboard('');
    setQuality(null);
  }, []);

  const setLocalStreamRef = (stream: MediaStream | null) => {
    localStreamRef.current = stream;
  };

  return {
    peerId: peerId.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3'),
    status,
    role,
    remoteStream,
    messages,
    incomingCallerId,
    remoteCursor,
    isUnattendedMode,
    receivedClipboard,
    quality,
    startUnattended,
    connectToHost,
    acceptIncomingConnection,
    rejectIncomingConnection,
    sendMessage,
    sendClipboard,
    sendCursorPosition,
    sendClick,
    sendKey,
    disconnect: resetSession
  };
};