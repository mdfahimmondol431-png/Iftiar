import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Send, User, ChevronLeft, Bell, BellRing, MessageSquare, ArrowRight, Ghost, Camera, AlertCircle, Clock } from 'lucide-react';
import { auth, db } from '../lib/firebase';
import { collection, query, where, orderBy, onSnapshot, addDoc, limit, updateDoc, doc, deleteDoc, or } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestore-utils';
import { cn } from '../lib/utils';
import ActivityFeed from './ActivityFeed';

interface Message {
  id: string;
  senderId: string;
  receiverId: string;
  text: string;
  createdAt: number;
  senderName: string;
  senderAvatar?: string;
  readAt?: number;
  expiresAt?: number;
  isGhost?: boolean;
  isScreenshot?: boolean;
}

export default function Inbox() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedChat, setSelectedChat] = useState<string | null>(null);
  const [chatUser, setChatUser] = useState<any>(null);
  const [newMessage, setNewMessage] = useState('');
  const [activeSubTab, setActiveSubTab] = useState<'messages' | 'activity'>('messages');
  const [isGhostMode, setIsGhostMode] = useState(false);
  const [screenshotAlert, setScreenshotAlert] = useState(false);

  // Fetch conversations
  useEffect(() => {
    if (!auth.currentUser) return;

    const path = 'messages';
    const q = query(
      collection(db, path),
      or(
        where('receiverId', '==', auth.currentUser.uid),
        where('senderId', '==', auth.currentUser.uid)
      ),
      orderBy('createdAt', 'desc'),
      limit(100)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Message));
      setMessages(msgs);
    }, (err) => handleFirestoreError(err, OperationType.GET, path));

    return () => unsubscribe();
  }, []);

  // Ghost Mode expiration handler
  useEffect(() => {
    if (!selectedChat || !auth.currentUser) return;

    const interval = setInterval(() => {
      const now = Date.now();
      messages.forEach(msg => {
        if (msg.expiresAt && msg.expiresAt < now) {
          deleteDoc(doc(db, 'messages', msg.id)).catch(() => {});
        }
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [messages, selectedChat]);

  // Mark ghost messages as read when viewed
  useEffect(() => {
    if (!selectedChat || !auth.currentUser) return;

    messages.forEach(msg => {
      if (msg.receiverId === auth.currentUser?.uid && msg.senderId === selectedChat && msg.isGhost && !msg.readAt) {
        updateDoc(doc(db, 'messages', msg.id), {
          readAt: Date.now(),
          expiresAt: Date.now() + 10000 // Disappear after 10s
        }).catch(() => {});
      }
    });
  }, [messages, selectedChat]);

  // Screenshot Detection logic
  useEffect(() => {
    const handleScreenshotAttempt = () => {
      if (selectedChat && auth.currentUser) {
        // Send a system message or alert
        addDoc(collection(db, 'messages'), {
          senderId: auth.currentUser.uid,
          receiverId: selectedChat,
          text: "⚠️ SECURITY ALERT: Screenshot detected.",
          createdAt: Date.now(),
          senderName: auth.currentUser.displayName || 'Security',
          senderAvatar: '',
          isScreenshot: true
        }).catch(() => {});
        
        setScreenshotAlert(true);
        setTimeout(() => setScreenshotAlert(false), 3000);
      }
    };

    // Browsers don't support true screenshot detection, but we can detect key combos and visibility loss
    const onKeydown = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen' || (e.metaKey && e.shiftKey && (e.key === '4' || e.key === '3'))) {
        handleScreenshotAttempt();
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && selectedChat) {
         // Some devs use this as a proxy for screen capture starting
      }
    };

    window.addEventListener('keydown', onKeydown);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKeydown);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [selectedChat]);

  const sendMessage = async () => {
    if (!newMessage.trim() || !selectedChat || !auth.currentUser) return;

    const path = 'messages';
    try {
      await addDoc(collection(db, path), {
        senderId: auth.currentUser.uid,
        receiverId: selectedChat,
        text: newMessage,
        createdAt: Date.now(),
        senderName: auth.currentUser.displayName || 'User',
        senderAvatar: auth.currentUser.photoURL || '',
        isGhost: isGhostMode
      });
      setNewMessage('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const getChatList = () => {
    const chats: Record<string, Message> = {};
    messages.forEach(msg => {
      const otherId = msg.senderId === auth.currentUser?.uid ? msg.receiverId : msg.senderId;
      if (!chats[otherId] || msg.createdAt > chats[otherId].createdAt) {
        chats[otherId] = msg;
      }
    });
    return Object.values(chats).sort((a, b) => b.createdAt - a.createdAt);
  };

  return (
    <div className="h-full flex flex-col bg-bg-dark text-white">
      <AnimatePresence mode="wait">
        {!selectedChat ? (
          <motion.div 
            key="list"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex-1 flex flex-col pt-16 overflow-hidden"
          >
            <div className="px-4 mb-6">
              <h2 className="text-2xl font-black uppercase tracking-tighter mb-4">Central Mesh</h2>
              
              <div className="flex p-1 glass-2 rounded-2xl">
                <button 
                  onClick={() => setActiveSubTab('messages')}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all",
                    activeSubTab === 'messages' ? "bg-white text-black shadow-lg" : "text-white/40"
                  )}
                >
                  <MessageSquare size={14} /> Messages
                </button>
                <button 
                  onClick={() => setActiveSubTab('activity')}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all",
                    activeSubTab === 'activity' ? "bg-white text-black shadow-lg" : "text-white/40"
                  )}
                >
                  <BellRing size={14} /> Activity
                </button>
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto no-scrollbar px-4 pb-20">
              <AnimatePresence mode="wait">
                {activeSubTab === 'messages' ? (
                  <motion.div 
                    key="msgs"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="space-y-4"
                  >
                    {getChatList().length > 0 ? (
                      getChatList().map((msg) => {
                        const otherId = msg.senderId === auth.currentUser?.uid ? msg.receiverId : msg.senderId;
                        return (
                          <div 
                            key={msg.id}
                            onClick={() => {
                              setSelectedChat(otherId);
                              setChatUser({ name: msg.senderName === auth.currentUser?.displayName ? 'Recipient' : msg.senderName });
                            }}
                            className="flex items-center gap-4 p-4 rounded-3xl glass-card hover:bg-white/[0.05] transition-all cursor-pointer group"
                          >
                            <div className="w-12 h-12 rounded-full glass-2 flex items-center justify-center border-white/20 overflow-hidden group-hover:neon-blue-glow transition-all">
                               {msg.senderAvatar ? <img src={msg.senderAvatar} className="w-full h-full object-cover" /> : <User className="text-white/40" />}
                            </div>
                            <div className="flex-1 overflow-hidden">
                              <div className="flex justify-between items-center mb-1">
                                <span className="font-bold text-sm">@{msg.senderName === auth.currentUser?.displayName ? 'Convo' : msg.senderName}</span>
                                <span className="text-[10px] text-white/40 uppercase font-black">
                                  {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                {msg.isGhost && <Ghost size={10} className="text-brand-secondary" />}
                                <p className="text-xs text-white/60 truncate font-medium">{msg.text}</p>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center py-20 opacity-20">
                        <Send size={48} className="mb-4" />
                        <p className="text-sm font-black uppercase tracking-widest text-center px-8">Your direct mesh is empty</p>
                      </div>
                    )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="activity"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="h-full"
                  >
                    <ActivityFeed />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        ) : (
          <motion.div 
            key="chat"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="flex-1 flex flex-col pt-16 relative"
          >
            {/* Screenshot Alert Toast */}
            <AnimatePresence>
              {screenshotAlert && (
                <motion.div 
                  initial={{ opacity: 0, y: -50 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -50 }}
                  className="absolute top-20 left-4 right-4 z-50 bg-red-500 text-white px-4 py-3 rounded-2xl flex items-center gap-3 shadow-2xl neon-pink-glow"
                >
                  <Camera size={18} />
                  <span className="text-xs font-black uppercase tracking-widest">Screenshot Integrity Compromised!</span>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex items-center justify-between px-4 mb-6">
              <div className="flex items-center gap-4">
                <button onClick={() => setSelectedChat(null)} className="p-2 -ml-2">
                  <ChevronLeft />
                </button>
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-white/10" />
                  <span className="font-black text-sm uppercase tracking-widest">@{chatUser?.name}</span>
                </div>
              </div>
              
              <button 
                onClick={() => setIsGhostMode(!isGhostMode)}
                className={cn(
                  "flex items-center gap-2 px-3 py-1.5 rounded-full border transition-all",
                  isGhostMode 
                    ? "bg-brand-secondary/20 border-brand-secondary text-brand-secondary neon-blue-glow" 
                    : "bg-white/5 border-white/10 text-white/40"
                )}
              >
                <Ghost size={14} />
                <span className="text-[9px] font-black uppercase tracking-widest">Ghost</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 space-y-4 no-scrollbar">
               <div className="flex flex-col gap-3 pb-4">
                 {messages
                   .filter(m => (m.senderId === selectedChat && m.receiverId === auth.currentUser?.uid) || (m.senderId === auth.currentUser?.uid && m.receiverId === selectedChat))
                   .sort((a, b) => a.createdAt - b.createdAt)
                   .map(m => {
                    const isOwn = m.senderId === auth.currentUser?.uid;
                    return (
                      <div 
                        key={m.id} 
                        className={cn(
                          "relative p-3 rounded-2xl max-w-[80%] text-sm font-medium",
                          isOwn 
                            ? "self-end bg-brand-primary text-white rounded-tr-none shadow-lg" 
                            : "self-start bg-white/10 text-white rounded-tl-none",
                          m.isScreenshot && "bg-red-500/20 border border-red-500/50 text-red-500 w-full max-w-full text-center"
                        )}
                      >
                        <div className="flex flex-col gap-1">
                          {m.text}
                          <div className="flex items-center justify-end gap-1.5">
                            {m.isGhost && (
                              <div className="flex items-center gap-1 opacity-60">
                                <Clock size={8} />
                                <span className="text-[7px] font-mono">
                                  {m.expiresAt ? `${Math.ceil((m.expiresAt - Date.now()) / 1000)}s` : '∞'}
                                </span>
                              </div>
                            )}
                            <span className="text-[7px] opacity-40 uppercase font-black">
                              {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                   })
                 }
               </div>
            </div>

            <div className="p-4 bg-bg-dark/80 backdrop-blur-xl border-t border-white/5 flex flex-col gap-3">
              {isGhostMode && (
                <div className="flex items-center gap-2 text-[9px] font-black uppercase text-brand-secondary tracking-widest px-2">
                  <AlertCircle size={10} /> Paranoid mode active: Messages expire after 10s of reading
                </div>
              )}
              <div className="flex items-center gap-3">
                <input 
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder={isGhostMode ? "Ghost message..." : "Secure message..."}
                  className={cn(
                    "flex-1 glass-card border-white/10 rounded-full px-5 py-3 text-sm outline-none focus:border-brand-primary/30 transition-all font-medium placeholder:text-white/20",
                    isGhostMode && "border-brand-secondary/30 focus:border-brand-secondary/50"
                  )}
                  onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
                />
                <button 
                  onClick={sendMessage}
                  className={cn(
                    "w-12 h-12 rounded-full flex items-center justify-center active:scale-95 transition-all shadow-xl",
                    isGhostMode ? "bg-brand-secondary text-white neon-blue-glow" : "bg-white text-black"
                  )}
                >
                  <ArrowRight size={20} strokeWidth={3} />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
