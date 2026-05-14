import { useState, useEffect } from 'react';
import { Heart, UserPlus, AtSign, Clock, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { collection, query, where, orderBy, limit, onSnapshot, doc, updateDoc, writeBatch } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestore-utils';
import { cn } from '../lib/utils';

export interface Notification {
  id: string;
  recipientId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  type: 'like' | 'follow' | 'mention';
  postId?: string;
  message?: string;
  isRead: boolean;
  createdAt: number;
}

export default function ActivityFeed() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!auth.currentUser) return;

    const path = 'notifications';
    const q = query(
      collection(db, path),
      where('recipientId', '==', auth.currentUser.uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Notification));
      setNotifications(data);
      setLoading(false);
    }, (err) => handleFirestoreError(err, OperationType.GET, path));

    return () => unsubscribe();
  }, []);

  const markAsRead = async (id: string) => {
    const path = `notifications/${id}`;
    try {
      await updateDoc(doc(db, 'notifications', id), { isRead: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const markAllAsRead = async () => {
    if (!auth.currentUser || notifications.length === 0) return;
    const unread = notifications.filter(n => !n.isRead);
    if (unread.length === 0) return;

    const batch = writeBatch(db);
    unread.forEach(n => {
      batch.update(doc(db, 'notifications', n.id), { isRead: true });
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'notifications_batch');
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-brand-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      <div className="p-4 flex items-center justify-between border-b border-white/5 bg-black/20 backdrop-blur-xl">
        <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40">Activity Ledger</h3>
        {notifications.some(n => !n.isRead) && (
          <button 
            onClick={markAllAsRead}
            className="text-[10px] font-black uppercase tracking-widest text-brand-primary flex items-center gap-1 hover:opacity-80"
          >
            <Check size={10} /> Mark all read
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-3">
        <AnimatePresence initial={false}>
          {notifications.length > 0 ? (
            notifications.map((notif, idx) => (
              <motion.div
                key={notif.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.05 }}
                onClick={() => !notif.isRead && markAsRead(notif.id)}
                className={cn(
                  "p-4 rounded-3xl glass-card flex items-center gap-4 border-white/5 relative group transition-all",
                  !notif.isRead ? "bg-white/[0.05] border-white/20" : "opacity-60"
                )}
              >
                {!notif.isRead && (
                  <div className="absolute top-4 right-4 w-2 h-2 bg-brand-primary rounded-full neon-pink-glow" />
                )}

                <div className="w-12 h-12 rounded-full glass-2 flex items-center justify-center shrink-0 border-white/10 overflow-hidden">
                  {notif.senderAvatar ? (
                    <img src={notif.senderAvatar} className="w-full h-full object-cover" alt="" />
                  ) : (
                    <div className="text-white/20 bg-white/5 w-full h-full flex items-center justify-center">
                      {getIcon(notif.type)}
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-xs font-black text-white">{notif.senderName}</span>
                    <span className="text-[10px] text-white/40 font-medium">
                      {getTimeAgo(notif.createdAt)}
                    </span>
                  </div>
                  <p className="text-[11px] text-white/60 leading-snug truncate">
                    {getMessage(notif)}
                  </p>
                </div>

                <div className={cn(
                  "w-8 h-8 rounded-full glass-2 flex items-center justify-center border-white/10 shrink-0 opacity-40",
                  notif.type === 'like' && "text-brand-primary",
                  notif.type === 'follow' && "text-neon-blue",
                  notif.type === 'mention' && "text-brand-secondary"
                )}>
                  {getIcon(notif.type)}
                </div>
              </motion.div>
            ))
          ) : (
            <div className="h-40 flex flex-col items-center justify-center opacity-20 text-center space-y-2">
              <Clock size={40} strokeWidth={1} />
              <p className="text-[10px] uppercase font-black tracking-widest text-white">No incoming signal</p>
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function getIcon(type: string) {
  switch (type) {
    case 'like': return <Heart size={14} fill="currentColor" />;
    case 'follow': return <UserPlus size={14} />;
    case 'mention': return <AtSign size={14} />;
    default: return <Clock size={14} />;
  }
}

function getMessage(notif: Notification) {
  switch (notif.type) {
    case 'like': return "liked your creation";
    case 'follow': return "started following you";
    case 'mention': return notif.message || "mentioned you in a terminal";
    default: return "sent a signal";
  }
}

function getTimeAgo(timestamp: number) {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return 'now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}
