import { useState, useRef, useEffect, MouseEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Gauge, Heart, MessageCircle, Share2, Music2, Check, UserPlus, Bookmark, BadgeCheck, MoreVertical, Trash2, Link, AlertTriangle, Info, Zap, Headphones } from 'lucide-react';
import { Post } from '../lib/db';
import { cn } from '../lib/utils';
import { db as cloudDb, auth } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestore-utils';
import { collection, query, where, onSnapshot, addDoc, deleteDoc, doc, updateDoc, increment } from 'firebase/firestore';
import Comments from './Comments';

type AudioMood = 'normal' | 'cinematic' | 'bass' | 'voice';

export default function PostCard({ post, onVisible }: { post: Post; onVisible?: () => void; key?: string | number }) {
  const [isLiked, setIsLiked] = useState(false);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [bookmarkId, setBookmarkId] = useState<string | null>(null);
  const [showHeart, setShowHeart] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followDocId, setFollowDocId] = useState<string | null>(null);
  const [showMenu, setShowMenu] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [commentCount, setCommentCount] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [audioMood, setAudioMood] = useState<AudioMood>((localStorage.getItem('audioMood') as AudioMood) || 'normal');
  const [isBoosting, setIsBoosting] = useState(false);

  useEffect(() => {
    const handleStorage = () => {
      const saved = (localStorage.getItem('audioMood') as AudioMood) || 'normal';
      if (saved !== audioMood) setAudioMood(saved);
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [audioMood]);
  const [userVote, setUserVote] = useState<number | null>(null);
  const [allVotes, setAllVotes] = useState<any[]>([]);
  const boostTimeoutRef = useRef<number | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  
  // Audio Processing Refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const filterNodesRef = useRef<{
    lowShelf: BiquadFilterNode;
    highShelf: BiquadFilterNode;
    peak: BiquadFilterNode;
    highPass: BiquadFilterNode;
  } | null>(null);

  useEffect(() => {
    if (!post.id) return;
    const q = query(collection(cloudDb, 'comments'), where('postId', '==', post.id));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setCommentCount(snapshot.size);
    });
    return () => unsubscribe();
  }, [post.id]);

  useEffect(() => {
    if (!post.id || !post.sticker) return;
    const q = query(collection(cloudDb, 'votes'), where('postId', '==', post.id));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const votes = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
      setAllVotes(votes);
      const myVote = votes.find((v: any) => v.userId === auth.currentUser?.uid);
      if (myVote) setUserVote(myVote.optionIndex);
    });
    return () => unsubscribe();
  }, [post.id, post.sticker]);

  useEffect(() => {
    const handleClickOutside = (event: any) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setShowMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleDelete = async (e: MouseEvent) => {
    e.stopPropagation();
    if (!auth.currentUser || post.userId !== auth.currentUser.uid || !post.id) return;
    
    if (confirm("Are you sure you want to delete this memory node?")) {
      try {
        await deleteDoc(doc(cloudDb, 'posts', post.id.toString()));
        setShowMenu(false);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, 'posts');
      }
    }
  };

  const copyPostLink = (e: MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(window.location.origin);
    setShowMenu(false);
    // Could add a toast here
  };

  const handleReport = (e: MouseEvent) => {
    e.stopPropagation();
    alert("Post reported to the protocol moderators.");
    setShowMenu(false);
  };
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastTapRef = useRef<number>(0);
  const viewCountedRef = useRef(false);

  useEffect(() => {
    if (!auth.currentUser || !post.userId) return;

    const path = 'follows';
    const q = query(
      collection(cloudDb, path),
      where('followerId', '==', auth.currentUser.uid),
      where('followingId', '==', post.userId)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (!snapshot.empty) {
        setIsFollowing(true);
        setFollowDocId(snapshot.docs[0].id);
      } else {
        setIsFollowing(false);
        setFollowDocId(null);
      }
    }, (err) => handleFirestoreError(err, OperationType.GET, path));

    return () => unsubscribe();
  }, [post.userId]);

  useEffect(() => {
    if (!auth.currentUser || !post.id) return;
    const q = query(
      collection(cloudDb, 'bookmarks'),
      where('userId', '==', auth.currentUser.uid),
      where('postId', '==', post.id)
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (!snapshot.empty) {
        setIsBookmarked(true);
        setBookmarkId(snapshot.docs[0].id);
      } else {
        setIsBookmarked(false);
        setBookmarkId(null);
      }
    });
    return () => unsubscribe();
  }, [post.id]);

  const toggleBookmark = async (e: MouseEvent) => {
    e.stopPropagation();
    if (!auth.currentUser || !post.id) return;
    try {
      if (isBookmarked && bookmarkId) {
        await deleteDoc(doc(cloudDb, 'bookmarks', bookmarkId));
      } else {
        await addDoc(collection(cloudDb, 'bookmarks'), {
          userId: auth.currentUser.uid,
          postId: post.id,
          createdAt: Date.now()
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'bookmarks');
    }
  };

  const handleShare = async (e: MouseEvent) => {
    e.stopPropagation();
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Flash Protocol Post by @${post.username}`,
          text: post.caption,
          url: window.location.origin,
        });
      } catch (err) {
        console.error('Error sharing', err);
      }
    } else {
      navigator.clipboard.writeText(window.location.origin);
      alert('Link copied to clipboard');
    }
  };

  const toggleFollow = async (e: MouseEvent) => {
    e.stopPropagation();
    if (!auth.currentUser || !post.userId) return;

    const path = 'follows';
    try {
      if (isFollowing && followDocId) {
        await deleteDoc(doc(cloudDb, path, followDocId));
      } else {
        await addDoc(collection(cloudDb, path), {
          followerId: auth.currentUser.uid,
          followingId: post.userId,
          createdAt: Date.now()
        });

        // Trigger Follow Notification
        await addDoc(collection(cloudDb, 'notifications'), {
          recipientId: post.userId,
          senderId: auth.currentUser.uid,
          senderName: auth.currentUser.displayName || auth.currentUser.email?.split('@')[0],
          senderAvatar: auth.currentUser.photoURL || '',
          type: 'follow',
          isRead: false,
          createdAt: Date.now()
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const toggleLike = async (e?: MouseEvent) => {
    e?.stopPropagation();
    if (!auth.currentUser || !post.userId) return;

    const newLikedStatus = !isLiked;
    setIsLiked(newLikedStatus);

    if (newLikedStatus && post.userId !== auth.currentUser.uid) {
      // Trigger Like Notification
      try {
        await addDoc(collection(cloudDb, 'notifications'), {
          recipientId: post.userId,
          senderId: auth.currentUser.uid,
          senderName: auth.currentUser.displayName || auth.currentUser.email?.split('@')[0],
          senderAvatar: auth.currentUser.photoURL || '',
          type: 'like',
          postId: post.id,
          isRead: false,
          createdAt: Date.now()
        });
      } catch (err) {
        console.error('Failed to send like notification:', err);
      }
    }
  };

  useEffect(() => {
    const options = {
      root: null,
      rootMargin: '0px',
      threshold: 0.7,
    };

    const trackView = async () => {
      if (viewCountedRef.current || !post.id) return;
      viewCountedRef.current = true;
      try {
        await updateDoc(doc(cloudDb, 'posts', post.id.toString()), {
          views: increment(1)
        });
      } catch (err) {
        console.error('Failed to increment view:', err);
      }
    };

    const callback: IntersectionObserverCallback = (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          onVisible?.();
          const dataSaver = localStorage.getItem('dataSaver') === 'true';
          if (!dataSaver) {
            videoRef.current?.play().catch(() => {});
          }
          trackView();
        } else {
          videoRef.current?.pause();
        }
      });
    };

    const observer = new IntersectionObserver(callback, options);
    if (containerRef.current) observer.observe(containerRef.current);

    return () => observer.disconnect();
  }, [post.id]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = isBoosting ? 2 : playbackSpeed;
    }
  }, [playbackSpeed, isBoosting]);

  useEffect(() => {
    if (post.type !== 'video' || !videoRef.current) return;

    const video = videoRef.current;
    
    const setupAudio = () => {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        const ctx = audioContextRef.current;
        
        sourceNodeRef.current = ctx.createMediaElementSource(video);
        
        const lowShelf = ctx.createBiquadFilter();
        lowShelf.type = 'lowshelf';
        
        const highShelf = ctx.createBiquadFilter();
        highShelf.type = 'highshelf';
        
        const peak = ctx.createBiquadFilter();
        peak.type = 'peaking';
        
        const highPass = ctx.createBiquadFilter();
        highPass.type = 'highpass';
        
        // Chain: Source -> LowShelf -> HighShelf -> Peak -> HighPass -> Destination
        sourceNodeRef.current.connect(lowShelf);
        lowShelf.connect(highShelf);
        highShelf.connect(peak);
        peak.connect(highPass);
        highPass.connect(ctx.destination);
        
        filterNodesRef.current = { lowShelf, highShelf, peak, highPass };
      }
    };

    const updateFilters = () => {
      if (!filterNodesRef.current || !audioContextRef.current) return;
      
      const { lowShelf, highShelf, peak, highPass } = filterNodesRef.current;
      const ctx = audioContextRef.current;
      if (ctx.state === 'suspended') ctx.resume();

      // Reset filters first
      lowShelf.gain.value = 0;
      highShelf.gain.value = 0;
      peak.gain.value = 0;
      highPass.frequency.value = 20; // Effectively no-op

      switch (audioMood) {
        case 'bass':
          lowShelf.frequency.value = 100;
          lowShelf.gain.value = 12;
          break;
        case 'voice':
          highPass.frequency.value = 200;
          peak.frequency.value = 3000;
          peak.gain.value = 8;
          peak.Q.value = 1.0;
          break;
        case 'cinematic':
          lowShelf.frequency.value = 100;
          lowShelf.gain.value = 8;
          highShelf.frequency.value = 8000;
          highShelf.gain.value = 8;
          peak.frequency.value = 1000;
          peak.gain.value = -4; // Slight mid scoop
          break;
        default:
          // 'normal' stays zeroed
          break;
      }
    };

    setupAudio();
    updateFilters();

    return () => {
      // We don't necessarily want to close the context immediately because nodes are reused
    };
  }, [post.type, audioMood]);

  const handlePressStart = () => {
    // Detect long press for 2x speed boost
    boostTimeoutRef.current = window.setTimeout(() => {
      if (post.type === 'video') {
        setIsBoosting(true);
      }
    }, 400);
  };

  const handlePressEnd = () => {
    if (boostTimeoutRef.current) clearTimeout(boostTimeoutRef.current);
    setIsBoosting(false);
  };

  const handleVote = async (optionIndex: number) => {
    if (!auth.currentUser || !post.id || userVote !== null) return;
    try {
      await addDoc(collection(cloudDb, 'votes'), {
        userId: auth.currentUser.uid,
        postId: post.id,
        optionIndex,
        createdAt: Date.now()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'votes');
    }
  };

  const cyclePlaybackSpeed = (e: MouseEvent) => {
    e.stopPropagation();
    const speeds = [0.5, 1, 1.5, 2];
    const currentIndex = speeds.indexOf(playbackSpeed);
    const nextIndex = (currentIndex + 1) % speeds.length;
    setPlaybackSpeed(speeds[nextIndex]);
  };

  const cycleAudioMood = (e: MouseEvent) => {
    e.stopPropagation();
    const moods: AudioMood[] = ['normal', 'cinematic', 'bass', 'voice'];
    const currentIndex = moods.indexOf(audioMood);
    const nextIndex = (currentIndex + 1) % moods.length;
    const nextMood = moods[nextIndex];
    setAudioMood(nextMood);
    localStorage.setItem('audioMood', nextMood);
  };

  const handleTap = () => {
    const now = Date.now();
    const DOUBLE_TAP_DELAY = 300;
    if (now - lastTapRef.current < DOUBLE_TAP_DELAY) {
      // Double tap detected
      if (!isLiked) {
        toggleLike();
      }
      setShowHeart(true);
      setTimeout(() => setShowHeart(false), 800);
    }
    lastTapRef.current = now;
  };

  return (
    <div 
      ref={containerRef}
      onClick={handleTap}
      onMouseDown={handlePressStart}
      onMouseUp={handlePressEnd}
      onMouseLeave={handlePressEnd}
      onTouchStart={handlePressStart}
      onTouchEnd={handlePressEnd}
      className="h-full w-full snap-start relative bg-black flex items-center justify-center overflow-hidden"
    >
      <div className="absolute top-4 right-4 z-40" ref={menuRef}>
        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={(e) => { e.stopPropagation(); setShowMenu(!showMenu); }}
          className="w-10 h-10 rounded-full glass-2 flex items-center justify-center text-white/70 hover:text-white transition-colors"
        >
          <MoreVertical size={20} />
        </motion.button>

        <AnimatePresence>
          {showMenu && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: -10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -10 }}
              className="absolute right-0 mt-2 w-48 glass-2 border border-white/10 rounded-2xl overflow-hidden shadow-2xl z-50 origin-top-right"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="py-1">
                {auth.currentUser?.uid === post.userId && (
                  <button
                    onClick={handleDelete}
                    className="w-full px-4 py-3 text-left text-xs font-black uppercase tracking-widest text-brand-primary hover:bg-brand-primary/10 flex items-center gap-3 transition-colors"
                  >
                    <Trash2 size={14} />
                    <span>Purge Data</span>
                  </button>
                )}
                <button
                  onClick={copyPostLink}
                  className="w-full px-4 py-3 text-left text-xs font-black uppercase tracking-widest text-white/70 hover:bg-white/5 flex items-center gap-3 transition-colors"
                >
                  <Link size={14} />
                  <span>Copy Link</span>
                </button>
                <button
                  onClick={handleReport}
                  className="w-full px-4 py-3 text-left text-xs font-black uppercase tracking-widest text-white/70 hover:bg-white/5 flex items-center gap-3 transition-colors"
                >
                  <AlertTriangle size={14} />
                  <span>Report</span>
                </button>
                <button
                  onClick={() => setShowMenu(false)}
                  className="w-full px-4 py-3 text-left text-xs font-black uppercase tracking-widest text-white/20 hover:bg-white/5 flex items-center gap-3 transition-colors border-t border-white/5"
                >
                  <Info size={14} />
                  <span>Node Intel</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Boosting Indicator */}
      <AnimatePresence>
        {isBoosting && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="absolute top-20 z-50 flex items-center gap-2 px-4 py-2 glass-2 rounded-full border-brand-primary/50 text-brand-primary font-black uppercase tracking-widest text-[10px] neon-pink-glow"
          >
            <Zap size={14} className="fill-brand-primary animate-pulse" />
            <span>2.0x Boost Active</span>
          </motion.div>
        )}
      </AnimatePresence>

      {post.type === 'video' ? (
        <video
          ref={videoRef}
          src={post.mediaUrl}
          className="w-full h-full object-contain"
          loop
          playsInline
          muted
          style={{ filter: post.filter }}
        />
      ) : (
        <img
          src={post.mediaUrl}
          className="w-full h-full object-contain"
          style={{ filter: post.filter }}
          alt={post.caption}
        />
      )}

      {/* Interactive Sticker Overlay */}
      {post.sticker && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20 px-8">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-sm glass-card border-white/20 p-6 pointer-events-auto shadow-[0_20px_50px_rgba(0,0,0,0.5)]"
          >
            <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-brand-primary mb-2 text-center">
              {post.sticker.type === 'poll' ? 'Community Poll' : 'Node Quiz'}
            </h4>
            <p className="text-sm font-bold text-center mb-6">{post.sticker.question}</p>
            
            <div className="space-y-3">
              {post.sticker.options.map((option: string, i: number) => {
                const voteCount = allVotes.filter(v => v.optionIndex === i).length;
                const totalVotes = allVotes.length;
                const percentage = totalVotes > 0 ? Math.round((voteCount / totalVotes) * 100) : 0;
                const isCorrect = post.sticker.type === 'quiz' && post.sticker.correctIndex === i;
                const showResults = userVote !== null || post.userId === auth.currentUser?.uid;

                return (
                  <button
                    key={i}
                    onClick={(e) => { e.stopPropagation(); handleVote(i); }}
                    disabled={showResults}
                    className={cn(
                      "group relative w-full h-14 rounded-2xl border transition-all overflow-hidden text-left px-4 flex items-center justify-between",
                      showResults 
                        ? (isCorrect ? "border-green-500 bg-green-500/10" : userVote === i ? "border-red-500 bg-red-500/10" : "border-white/10 bg-white/5")
                        : "border-white/20 hover:border-brand-primary bg-white/5"
                    )}
                  >
                    {/* Progress Bar Background */}
                    {showResults && (
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${percentage}%` }}
                        className={cn(
                          "absolute inset-y-0 left-0 opacity-20",
                          isCorrect ? "bg-green-500" : userVote === i ? "bg-red-500" : "bg-white"
                        )}
                      />
                    )}
                    
                    <span className="relative z-10 font-bold text-xs uppercase tracking-wider">{option}</span>
                    
                    <div className="relative z-10 flex items-center gap-2">
                      {showResults && <span className="text-[10px] font-black opacity-60">{percentage}%</span>}
                      {showResults && isCorrect && <Check size={14} className="text-green-500" />}
                    </div>
                  </button>
                );
              })}
            </div>

            {userVote !== null && (
              <p className="mt-4 text-[8px] font-black uppercase text-center opacity-40 tracking-widest">
                Interaction Recorded • {allVotes.length} Responses
              </p>
            )}
          </motion.div>
        </div>
      )}

      {/* Double Tap Heart Animation */}
      <AnimatePresence>
        {showHeart && (
          <motion.div
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1.5, opacity: 0.8 }}
            exit={{ scale: 2, opacity: 0, y: -50 }}
            className="absolute z-30 text-white pointer-events-none"
          >
            <Heart fill="currentColor" size={100} className="text-brand-primary drop-shadow-2xl" />
          </motion.div>
        )}
      </AnimatePresence>

      {/* UI Overlay */}
      <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end justify-between z-10">
        <div className="max-w-[70%]">
          <div className="flex items-center gap-1.5 mb-3">
            <span className="font-bold text-lg drop-shadow-md">@{post.username}</span>
            {post.isVerified && <BadgeCheck size={16} className="text-blue-400 fill-white" />}
            {auth.currentUser?.uid !== post.userId && (
              <button 
                onClick={toggleFollow}
                className={cn(
                  "px-4 py-1 rounded-full text-xs font-black shadow-lg uppercase tracking-widest transition-all active:scale-95 flex items-center gap-2",
                  isFollowing 
                    ? "bg-white/10 text-white border border-white/20 glass-2" 
                    : "bg-white text-black neon-pink-glow"
                )}
              >
                {isFollowing ? (
                  <>
                    <Check size={12} strokeWidth={3} />
                    <span>Following</span>
                  </>
                ) : (
                  <>
                    <UserPlus size={12} strokeWidth={3} />
                    <span>Follow</span>
                  </>
                )}
              </button>
            )}
          </div>
          <p className="text-sm line-clamp-2 mb-4 drop-shadow-md">{post.caption}</p>
          <div className="flex items-center gap-2 text-xs opacity-70">
            <Music2 size={12} className="animate-[spin_4s_linear_infinite]" />
            <span className="truncate">Original Sound - {post.username}</span>
          </div>
        </div>

        <div className="flex flex-col gap-5 items-center">
          <div className="flex flex-col items-center gap-1">
            <motion.button 
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={cycleAudioMood}
              className={cn(
                "w-12 h-12 rounded-full glass-2 flex items-center justify-center transition-all duration-300",
                audioMood !== 'normal' ? "text-brand-secondary neon-blue-glow border-brand-secondary/50" : "text-white"
              )}
            >
              <Headphones size={22} strokeWidth={2.5} />
            </motion.button>
            <span className="text-[10px] font-black drop-shadow-md text-white/80">
              {audioMood === 'normal' ? 'Normal' : audioMood === 'bass' ? 'Bass+' : audioMood === 'voice' ? 'Clear' : 'Cine'}
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <motion.button 
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={cyclePlaybackSpeed}
              className={cn(
                "w-12 h-12 rounded-full glass-2 flex items-center justify-center transition-all duration-300",
                playbackSpeed !== 1 ? "text-brand-secondary neon-blue-glow border-brand-secondary/50" : "text-white"
              )}
            >
              <span className="text-[10px] font-black uppercase tracking-tighter">{playbackSpeed}x</span>
            </motion.button>
            <span className="text-[10px] font-black drop-shadow-md text-white/80">Speed</span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <motion.button 
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={toggleLike}
              className={cn(
                "w-12 h-12 rounded-full glass-2 flex items-center justify-center transition-all duration-300",
                isLiked ? "text-brand-primary neon-pink-glow border-brand-primary/50" : "text-white"
              )}
            >
              <Heart fill={isLiked ? "currentColor" : "none"} size={22} strokeWidth={2.5} />
            </motion.button>
            <span className="text-[10px] font-black drop-shadow-md text-white/80">{post.likes + (isLiked ? 1 : 0)}</span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <motion.button 
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => setShowComments(true)}
              className="w-12 h-12 rounded-full glass-2 flex items-center justify-center text-white/90 hover:text-white"
            >
              <MessageCircle size={22} strokeWidth={2.5} />
            </motion.button>
            <span className="text-[10px] font-black drop-shadow-md text-white/80">{commentCount}</span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <motion.button 
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={toggleBookmark}
              className={cn(
                "w-12 h-12 rounded-full glass-2 flex items-center justify-center transition-all duration-300",
                isBookmarked ? "text-brand-primary neon-pink-glow border-brand-primary/50" : "text-white"
              )}
            >
              <Bookmark fill={isBookmarked ? "currentColor" : "none"} size={22} strokeWidth={2.5} />
            </motion.button>
            <span className="text-[10px] font-black drop-shadow-md text-white/80">Save</span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <motion.button 
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={handleShare}
              className="w-12 h-12 rounded-full glass-2 flex items-center justify-center text-white/90 hover:text-white"
            >
              <Share2 size={22} strokeWidth={2.5} />
            </motion.button>
            <span className="text-[10px] font-black drop-shadow-md text-white/80">Share</span>
          </div>

          <div className="w-12 h-12 rounded-full border border-white/20 overflow-hidden mt-2 shadow-2xl p-1 bg-white/5 glass-2">
            <img src={post.avatar} className="w-full h-full rounded-full object-cover" alt="avatar" />
          </div>
        </div>
      </div>
      {/* Comments Modal */}
      <AnimatePresence>
        {showComments && post.id && (
          <Comments postId={post.id.toString()} onClose={() => setShowComments(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}
