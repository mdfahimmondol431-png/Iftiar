import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Send, 
  Mic, 
  Square, 
  Play, 
  Pause, 
  Trash2,
  Volume2,
  MicOff,
  Loader2
} from 'lucide-react';
import { db, auth, storage } from '../lib/firebase';
import { 
  collection, 
  addDoc, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  deleteDoc, 
  doc,
  serverTimestamp 
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { handleFirestoreError, OperationType } from '../lib/firestore-utils';
import { cn } from '../lib/utils';

interface Comment {
  id: string;
  postId: string;
  userId: string;
  username: string;
  avatar: string;
  text?: string;
  audioUrl?: string;
  duration?: number;
  createdAt: number;
}

interface CommentsProps {
  postId: string;
  onClose: () => void;
}

export default function Comments({ postId, onClose }: CommentsProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const q = query(
      collection(db, 'comments'),
      where('postId', '==', postId),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Comment[];
      setComments(docs);
    }, (err) => handleFirestoreError(err, OperationType.GET, 'comments'));

    return () => unsubscribe();
  }, [postId]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setAudioBlob(blob);
        stream.getTracks().forEach(track => track.stop());
      };

      recorder.start();
      setIsRecording(true);
      setRecordingDuration(0);
      
      timerRef.current = window.setInterval(() => {
        setRecordingDuration(prev => {
          if (prev >= 10) {
            stopRecording();
            return prev;
          }
          return prev + 1;
        });
      }, 1000);

      // Simple Visualizer logic
      const audioContext = new AudioContext();
      const analyser = audioContext.createAnalyser();
      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);
      analyser.fftSize = 256;
      analyserRef.current = analyser;
      audioContextRef.current = audioContext;

      drawWaveform();
    } catch (err) {
      console.error("Microphone access failed:", err);
      alert("Protocol Error: Voice access denied.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    }
  };

  const drawWaveform = () => {
    const analyser = analyserRef.current;
    const canvas = canvasRef.current;
    if (!analyser || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const renderFrame = () => {
      animationFrameRef.current = requestAnimationFrame(renderFrame);
      analyser.getByteFrequencyData(dataArray);

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const barWidth = (canvas.width / bufferLength) * 2.5;
      let barHeight;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        barHeight = dataArray[i] / 2;
        ctx.fillStyle = `rgb(255, 59, 92)`; // Brand Primary
        ctx.fillRect(x, canvas.height / 2 - barHeight / 2, barWidth, barHeight);
        x += barWidth + 1;
      }
    };
    renderFrame();
  };

  const handleSendText = async () => {
    if (!newComment.trim() || !auth.currentUser) return;
    try {
      await addDoc(collection(db, 'comments'), {
        postId,
        userId: auth.currentUser.uid,
        username: auth.currentUser.displayName || auth.currentUser.email?.split('@')[0],
        avatar: auth.currentUser.photoURL || '',
        text: newComment,
        createdAt: Date.now()
      });
      setNewComment('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'comments');
    }
  };

  const handleSendVoice = async () => {
    if (!audioBlob || !auth.currentUser) return;
    setIsUploading(true);
    try {
      const fileName = `voice_comments/${postId}/${Date.now()}.webm`;
      const audioRef = ref(storage, fileName);
      await uploadBytes(audioRef, audioBlob);
      const audioUrl = await getDownloadURL(audioRef);

      await addDoc(collection(db, 'comments'), {
        postId,
        userId: auth.currentUser.uid,
        username: auth.currentUser.displayName || auth.currentUser.email?.split('@')[0],
        avatar: auth.currentUser.photoURL || '',
        audioUrl,
        duration: recordingDuration,
        createdAt: Date.now()
      });
      setAudioBlob(null);
      setRecordingDuration(0);
    } catch (err) {
      console.error("Voice upload failed:", err);
    } finally {
      setIsUploading(false);
    }
  };

  const playVoice = (url: string, id: string) => {
    if (playingId === id) {
      audioRef.current?.pause();
      setPlayingId(null);
    } else {
      setPlayingId(id);
      if (audioRef.current) {
        audioRef.current.src = url;
        audioRef.current.play();
        audioRef.current.onended = () => setPlayingId(null);
      }
    }
  };

  const deleteComment = async (id: string) => {
    if (confirm("Purge this data node?")) {
      try {
        await deleteDoc(doc(db, 'comments', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, 'comments');
      }
    }
  };

  return (
    <motion.div 
      initial={{ y: '100%' }}
      animate={{ y: 0 }}
      exit={{ y: '100%' }}
      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
      className="absolute inset-0 z-[60] bg-black/95 backdrop-blur-xl flex flex-col"
    >
      {/* Header */}
      <div className="p-4 border-b border-white/5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="font-black text-sm uppercase tracking-[0.2em] text-white/90">Protocol Feedback</h3>
          <span className="text-[10px] font-mono text-white/40">{comments.length} NODES</span>
        </div>
        <button onClick={onClose} className="p-2 hover:bg-white/5 rounded-full transition-colors">
          <X size={20} />
        </button>
      </div>

      {/* Comment List */}
      <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-6">
        <AnimatePresence initial={false}>
          {comments.map((comment) => (
            <motion.div 
              key={comment.id}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex gap-4 group"
            >
              <img src={comment.avatar} className="w-8 h-8 rounded-full border border-white/10" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-black uppercase tracking-widest text-white/70">@{comment.username}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-[8px] font-mono text-white/20">
                      {new Date(comment.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    {(auth.currentUser?.uid === comment.userId) && (
                      <button onClick={() => deleteComment(comment.id)} className="opacity-0 group-hover:opacity-100 p-1 text-red-500/50 hover:text-red-500 transition-all">
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>
                
                {comment.audioUrl ? (
                  <div className="mt-2 flex items-center gap-3 glass-2 p-3 rounded-2xl border-white/5 max-w-[200px]">
                    <button 
                      onClick={() => playVoice(comment.audioUrl!, comment.id)}
                      className="w-10 h-10 rounded-full flex items-center justify-center bg-brand-primary text-white neon-pink-glow shadow-lg"
                    >
                      {playingId === comment.id ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-1" />}
                    </button>
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center gap-0.5 h-6">
                        {[...Array(12)].map((_, i) => (
                          <div 
                            key={i} 
                            className={cn(
                              "w-1 rounded-full transition-all duration-300",
                              playingId === comment.id ? "animate-pulse bg-brand-primary" : "bg-white/20",
                              i % 2 === 0 ? "h-3" : "h-5"
                            )} 
                          />
                        ))}
                      </div>
                      <div className="text-[8px] font-mono text-white/40 tracking-widest">VOICE_NODE {comment.duration}S</div>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm font-medium leading-relaxed text-white/90 break-words">{comment.text}</p>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        
        {comments.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center opacity-30 gap-4">
            <Volume2 size={48} strokeWidth={1} />
            <p className="text-[10px] uppercase font-black tracking-widest">No mesh intel detected</p>
          </div>
        )}
      </div>

      <audio ref={audioRef} className="hidden" />

      {/* Input Area */}
      <div className="p-4 border-t border-white/5 glass-2 bg-black/50">
        <AnimatePresence mode="wait">
          {audioBlob ? (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex items-center justify-between glass-card p-3 border-brand-primary/30"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-brand-primary/20 flex items-center justify-center text-brand-primary animate-pulse">
                  <Volume2 size={20} />
                </div>
                <div>
                  <div className="text-[10px] font-black uppercase text-white/90">Voice Message Ready</div>
                  <div className="text-[8px] font-mono text-white/40">{recordingDuration} Seconds Recorded</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => { setAudioBlob(null); setRecordingDuration(0); }}
                  className="p-2 text-white/30 hover:text-white"
                >
                  <X size={18} />
                </button>
                <button 
                  onClick={handleSendVoice}
                  disabled={isUploading}
                  className="px-6 py-2 bg-brand-primary text-white rounded-full text-[10px] font-black uppercase tracking-widest neon-pink-glow disabled:opacity-50"
                >
                  {isUploading ? <Loader2 className="animate-spin" size={14} /> : 'Transmit'}
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex items-center gap-3"
            >
              <div className="flex-1 flex items-center gap-2 glass-2 rounded-full border-white/5 pl-4 pr-1 py-1">
                <input 
                  type="text"
                  placeholder={isRecording ? "Listening..." : "Message node..."}
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  className="flex-1 bg-transparent border-none outline-none text-xs font-medium placeholder:text-white/20 h-10"
                  disabled={isRecording}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendText()}
                />
                
                {newComment.trim() ? (
                  <button 
                    onClick={handleSendText}
                    className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 transition-all"
                  >
                    <Send size={14} />
                  </button>
                ) : (
                  <button 
                    onMouseDown={(e) => { e.preventDefault(); startRecording(); }}
                    onMouseUp={stopRecording}
                    onTouchStart={(e) => { e.preventDefault(); startRecording(); }}
                    onTouchEnd={stopRecording}
                    className={cn(
                      "w-8 h-8 rounded-full flex items-center justify-center transition-all",
                      isRecording ? "bg-red-500 scale-125 neon-pink-glow" : "bg-white/5 text-white/40 hover:text-white"
                    )}
                  >
                    {isRecording ? <Square size={14} fill="currentColor" /> : <Mic size={14} />}
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        
        {isRecording && (
          <div className="mt-4 flex flex-col items-center gap-2">
            <canvas ref={canvasRef} width={300} height={40} className="w-full grayscale invert opacity-50" />
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
              <span className="text-[10px] font-mono font-bold text-red-500 tracking-[0.3em]">REC 00:{String(recordingDuration).padStart(2, '0')}</span>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
