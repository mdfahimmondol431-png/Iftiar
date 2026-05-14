import { useState, useRef, ChangeEvent, useEffect } from 'react';
import { X, Upload, ArrowRight, Loader2, Type, Smile, Scissors, Palette, Trash2, Music, Music2, Camera, RefreshCw, Circle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { db as localDb } from '../lib/db';
import { auth, db as cloudDb, storage } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestore-utils';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { collection, addDoc, doc, onSnapshot } from 'firebase/firestore';
import { cn } from '../lib/utils';
import { FILTERS } from '../constants';

interface Overlay {
  id: string;
  type: 'text' | 'sticker';
  content: string;
  x: number;
  y: number;
  color?: string;
  fontSize?: number;
  rotation?: number;
  fontFamily?: string;
}

interface Track {
  id: string;
  title: string;
  artist: string;
  url: string;
}

const SAMPLE_TRACKS: Track[] = [
  { id: '1', title: 'Neon Pulse', artist: 'CyberCore', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3' },
  { id: '2', title: 'Midnight Drift', artist: 'Lofia', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3' },
  { id: '3', title: 'Digital Rain', artist: 'GlitchHop', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3' },
  { id: '4', title: 'Ethereal Flow', artist: 'Zenith', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3' },
];

const FONTS = [
  { name: 'Sans', family: 'Plus Jakarta Sans' },
  { name: 'Mono', family: 'JetBrains Mono' },
  { name: 'Serif', family: 'serif' },
  { name: 'Display', family: 'cursive' }
];

const STICKERS = ['🔥', '✨', '💎', '🤘', '❤️', '🎬', '🌈', '🛸', '🌴', '⚡'];
const OVERLAY_COLORS = ['#FFFFFF', '#FF3B5C', '#00f3ff', '#bc13fe', '#FFD700', '#00FF00', '#FF5733', '#C70039'];

import { optimizeImage, optimizeVideo } from '../lib/image-utils';
import { getPostSuggestions, AIPostSuggestions } from '../services/geminiService';
import { Sparkles, Hash, CheckCircle2 } from 'lucide-react';

export default function PostCreate({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState<'select' | 'preview' | 'details' | 'record'>('select');
  const [mode, setMode] = useState<'filter' | 'trim' | 'overlay' | 'music'>('filter');
  const [media, setMedia] = useState<{ url: string; blob: Blob; type: 'video' | 'image' } | null>(null);
  const [selectedFilter, setSelectedFilter] = useState('none');
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<AIPostSuggestions | null>(null);
  
  // Recording State
  const [recordingStatus, setRecordingStatus] = useState<'idle' | 'recording' | 'finished'>('idle');
  const [recordDuration, setRecordDuration] = useState(0);
  const frontVideoRef = useRef<HTMLVideoElement>(null);
  const backVideoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordIntervalRef = useRef<number | null>(null);

  // Trimmer State
  const [videoDuration, setVideoDuration] = useState(0);
  const [trimRange, setTrimRange] = useState({ start: 0, end: 100 });
  const videoRef = useRef<HTMLVideoElement>(null);

  // Overlay State
  const [overlays, setOverlays] = useState<Overlay[]>([]);
  const [selectedOverlay, setSelectedOverlay] = useState<string | null>(null);
  const [isAddingText, setIsAddingText] = useState(false);
  const [newText, setNewText] = useState('');
  const [newTextColor, setNewTextColor] = useState('#FFFFFF');
  const [newTextFont, setNewTextFont] = useState(FONTS[0].family);
  const [stickerType, setStickerType] = useState<'poll' | 'quiz' | null>(null);
  const [stickerQuestion, setStickerQuestion] = useState('');
  const [stickerOptions, setStickerOptions] = useState(['', '']);
  const [quizCorrectIndex, setQuizCorrectIndex] = useState(0);
  const [showStickerEditor, setShowStickerEditor] = useState(false);

  // Music State
  const [selectedTrack, setSelectedTrack] = useState<Track | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 50 * 1024 * 1024) {
      alert('File too large. Max 50MB.');
      return;
    }

    const type = file.type.startsWith('video') ? 'video' : 'image';
    
    let processedBlob: Blob = file;
    setIsOptimizing(true);
    try {
      const dataSaver = localStorage.getItem('dataSaver') === 'true';
      if (type === 'image') {
        processedBlob = await optimizeImage(file);
      } else if (type === 'video') {
        // More aggressive compression if data saver is on
        const targetRes = dataSaver ? 480 : 720;
        processedBlob = await optimizeVideo(file, targetRes);
      }
    } catch (err) {
      console.error('Optimization failed, using original file:', err);
      processedBlob = file;
    } finally {
      setIsOptimizing(false);
    }

    const url = URL.createObjectURL(processedBlob);
    setMedia({ url, blob: processedBlob, type });
    setStep('preview');
  };

  const addTextOverlay = () => {
    if (!newText.trim()) return;
    const overlay: Overlay = {
      id: Math.random().toString(36).substr(2, 9),
      type: 'text',
      content: newText,
      x: 0,
      y: 0,
      color: newTextColor,
      fontSize: 32,
      fontFamily: newTextFont
    };
    setOverlays([...overlays, overlay]);
    setIsAddingText(false);
    setNewText('');
  };

  const addSticker = (emoji: string) => {
    const overlay: Overlay = {
      id: Math.random().toString(36).substr(2, 9),
      type: 'sticker',
      content: emoji,
      x: 0,
      y: 0,
      fontSize: 64
    };
    setOverlays([...overlays, overlay]);
  };

  const addInteractiveSticker = (type: 'poll' | 'quiz') => {
    setStickerType(type);
    setStickerQuestion('');
    setStickerOptions(['', '']);
    setQuizCorrectIndex(0);
    setShowStickerEditor(true);
  };

  const removeOverlay = (id: string) => {
    setOverlays(overlays.filter(o => o.id !== id));
    setSelectedOverlay(null);
  };

  const toggleTrack = (track: Track) => {
    if (selectedTrack?.id === track.id) {
      setSelectedTrack(null);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setAnalyser(null);
    } else {
      setSelectedTrack(track);
      if (audioRef.current) audioRef.current.pause();
      
      const audio = new Audio(track.url);
      audio.crossOrigin = "anonymous";
      audio.loop = true;

      // Handle AudioContext resume and setup
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      
      const ctx = audioContextRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      const currentAnalyser = ctx.createAnalyser();
      currentAnalyser.fftSize = 64; // Smaller for subtle visualizer
      
      const source = ctx.createMediaElementSource(audio);
      source.connect(currentAnalyser);
      currentAnalyser.connect(ctx.destination);
      
      audio.play();
      audioRef.current = audio;
      setAnalyser(currentAnalyser);
    }
  };

  // Cleanup audio on unmount
  useEffect(() => {
    if (!auth.currentUser) return;
    const userDocRef = doc(cloudDb, 'users', auth.currentUser.uid);
    const unsubscribe = onSnapshot(userDocRef, (doc) => {
      if (doc.exists()) {
        setIsVerified(doc.data().isVerified || false);
      }
    });

    return () => {
      unsubscribe();
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  // Video range preview loop
  useEffect(() => {
    if (!videoRef.current || media?.type !== 'video' || videoDuration === 0) return;
    const video = videoRef.current;
    
    const startTime = (trimRange.start / 100) * videoDuration;
    const endTime = (trimRange.end / 100) * videoDuration;

    const handleTimeUpdate = () => {
      if (video.currentTime >= endTime) {
        video.currentTime = startTime;
      }
    };

    video.addEventListener('timeupdate', handleTimeUpdate);
    return () => video.removeEventListener('timeupdate', handleTimeUpdate);
  }, [trimRange, videoDuration, media?.type]);

  const startDualCamera = async () => {
    setStep('record');
    try {
      const frontStream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'user' }, 
        audio: true 
      });
      if (frontVideoRef.current) frontVideoRef.current.srcObject = frontStream;

      try {
        const backStream = await navigator.mediaDevices.getUserMedia({ 
          video: { facingMode: 'environment' } 
        });
        if (backVideoRef.current) backVideoRef.current.srcObject = backStream;
      } catch (err) {
        console.warn("Back camera not available or permission denied. Falling back to single camera.", err);
      }

      // Start canvas compositing
      startCompositing();
    } catch (err) {
      console.error("Camera access failed:", err);
      alert("Protocol Error: Camera access denied.");
      setStep('select');
    }
  };

  const isCompositingRef = useRef(false);

  const startCompositing = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    isCompositingRef.current = true;

    const draw = () => {
      if (!isCompositingRef.current) return;
      
      // Clear
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw Back Camera (Main)
      if (backVideoRef.current && backVideoRef.current.readyState >= 2) {
        ctx.drawImage(backVideoRef.current, 0, 0, canvas.width, canvas.height);
      } else if (frontVideoRef.current && frontVideoRef.current.readyState >= 2) {
        // Fallback: draw front camera as main if back is missing
        ctx.drawImage(frontVideoRef.current, 0, 0, canvas.width, canvas.height);
      }

      // Draw Front Camera (Overlay) - only if back is available
      if (backVideoRef.current?.srcObject && frontVideoRef.current && frontVideoRef.current.readyState >= 2) {
        const overlayWidth = canvas.width * 0.3;
        const overlayHeight = canvas.height * 0.3;
        const x = 20;
        const y = 20;
        
        ctx.save();
        // Shadow for overlay
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = 15;
        
        // Path for rounded rect
        ctx.beginPath();
        // Support for systems without roundRect
        if (ctx.roundRect) {
          ctx.roundRect(x, y, overlayWidth, overlayHeight, 12);
        } else {
          ctx.rect(x, y, overlayWidth, overlayHeight);
        }
        ctx.clip();
        ctx.drawImage(frontVideoRef.current, x, y, overlayWidth, overlayHeight);
        ctx.restore();
      }

      requestAnimationFrame(draw);
    };
    draw();
  };

  const startRecording = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const stream = canvas.captureStream(30);
    // Add audio from front stream if available
    const frontStream = frontVideoRef.current?.srcObject as MediaStream;
    if (frontStream) {
      frontStream.getAudioTracks().forEach(track => stream.addTrack(track));
    }

    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9' });
    mediaRecorderRef.current = recorder;
    chunksRef.current = [];

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      setMedia({ url, blob, type: 'video' });
      setStep('preview');
      stopStreams();
    };

    recorder.start();
    setRecordingStatus('recording');
    setRecordDuration(0);
    recordIntervalRef.current = window.setInterval(() => {
      setRecordDuration(prev => prev + 1);
    }, 1000);
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && recordingStatus === 'recording') {
      mediaRecorderRef.current.stop();
      setRecordingStatus('finished');
      if (recordIntervalRef.current) clearInterval(recordIntervalRef.current);
    }
  };

  const stopStreams = () => {
    isCompositingRef.current = false;
    [frontVideoRef, backVideoRef].forEach(ref => {
      const stream = ref.current?.srcObject as MediaStream;
      stream?.getTracks().forEach(track => track.stop());
    });
  };

  useEffect(() => {
    return () => {
      stopStreams();
      if (recordIntervalRef.current) clearInterval(recordIntervalRef.current);
    };
  }, []);

  const handlePost = async () => {
    if (!media || !auth.currentUser) return;
    setUploading(true);

    try {
      const fileName = `${Date.now()}_${media.blob.name || 'file'}`;
      const storageRef = ref(storage, `posts/${auth.currentUser.uid}/${fileName}`);
      await uploadBytes(storageRef, media.blob);
      const mediaUrl = await getDownloadURL(storageRef);

      const tags = caption.match(/#[\w\d]+/g)?.map(tag => tag.toLowerCase()) || [];

      const postData = {
        userId: auth.currentUser.uid,
        username: auth.currentUser.displayName || auth.currentUser.email?.split('@')[0],
        avatar: auth.currentUser.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${auth.currentUser.uid}`,
        isVerified,
        type: media.type,
        mediaUrl,
        caption,
        filter: selectedFilter,
        tags,
        views: 0,
        likes: 0,
        createdAt: Date.now(),
        sticker: stickerType ? {
          type: stickerType,
          question: stickerQuestion,
          options: stickerOptions.filter(o => o.trim() !== ''),
          correctIndex: stickerType === 'quiz' ? quizCorrectIndex : null
        } : null,
        editMetadata: {
          trim: media.type === 'video' ? trimRange : null,
          overlays: overlays.length > 0 ? overlays : null,
          audio: selectedTrack ? { id: selectedTrack.id, title: selectedTrack.title } : null
        }
      };

      await addDoc(collection(cloudDb, 'posts'), postData);
      
      await localDb.posts.add({
        ...postData,
        blob: media.blob
      } as any);

      onClose();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'posts');
    } finally {
      setUploading(false);
    }
  };

  const handleGenerateAI = async () => {
    if (!media) return;
    setIsGeneratingAI(true);
    setAiSuggestions(null);
    try {
      const suggestions = await getPostSuggestions(media.blob, media.type);
      setAiSuggestions(suggestions);
    } catch (err) {
      console.error("AI Generation failed:", err);
      alert("AI Protocol Error: Failed to analyze media.");
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const applySuggestion = (text: string) => {
    const hashtags = aiSuggestions?.hashtags.join(' ') || '';
    setCaption(text + (hashtags ? '\n\n' + hashtags : ''));
  };

  return (
    <motion.div 
      initial={{ y: '100dvh' }}
      animate={{ y: 0 }}
      exit={{ y: '100dvh' }}
      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
      className="fixed inset-0 z[60] bg-black flex flex-col"
    >
      <header className="h-16 flex items-center justify-between px-6 bg-black border-b border-white/5 z-50 shrink-0">
        <button onClick={onClose} disabled={uploading} className="p-2 -ml-2 text-white/60 hover:text-white transition-colors">
          <X size={24} />
        </button>
        <h2 className="font-black text-sm uppercase tracking-[0.2em] text-white/90">
          {step === 'select' && 'New Node'}
          {step === 'record' && 'Dual Recording'}
          {step === 'preview' && (mode === 'filter' ? 'Filters' : mode === 'trim' ? 'Trim' : mode === 'music' ? 'Audio' : mode === 'overlay' ? 'Stickers' : 'Interactive')}
          {step === 'details' && 'Publish'}
        </h2>
        <div className="w-10" />
      </header>

      <main className="flex-1 overflow-hidden flex flex-col relative">
        {step === 'select' && (
          <div className="flex-1 flex flex-col items-center justify-center gap-6 p-8">
            <button 
              onClick={() => !isOptimizing && startDualCamera()}
              disabled={isOptimizing}
              className="w-full aspect-[4/5] glass-card flex flex-col items-center justify-center gap-6 group relative overflow-hidden transition-all hover:bg-brand-primary/10 active:scale-[0.98] disabled:opacity-50"
            >
              <div className="absolute inset-0 bg-gradient-to-br from-brand-primary/20 via-transparent to-neon-blue/20 opacity-0 group-hover:opacity-100 transition-opacity" />
              <div className="w-24 h-24 rounded-3xl glass-2 flex items-center justify-center text-white group-hover:scale-110 transition-transform relative z-10 neon-pink-glow border-brand-primary/30">
                <Camera size={32} strokeWidth={2.5} className="text-brand-primary" />
              </div>
              <div className="text-center relative z-10">
                <p className="font-black text-2xl uppercase tracking-tighter">
                  Dual Recording
                </p>
                <p className="text-white/40 text-[10px] mt-2 font-black uppercase tracking-[0.2em]">
                  FRONT & BACK SIMULTANEOUS
                </p>
              </div>
            </button>

            <button 
              onClick={() => !isOptimizing && fileInputRef.current?.click()}
              disabled={isOptimizing}
              className="w-full h-24 glass-card flex items-center justify-center gap-4 group relative overflow-hidden transition-all hover:bg-white/[0.05] active:scale-[0.98] disabled:opacity-50"
            >
              <Upload size={20} className="text-white/40 group-hover:text-white transition-colors" />
              <span className="font-black text-sm uppercase tracking-widest">Library Upload</span>
            </button>
            
            <input type="file" ref={fileInputRef} className="hidden" accept="video/*,image/*" onChange={handleFileChange} />
          </div>
        )}

        {step === 'record' && (
          <div className="flex-1 flex flex-col relative overflow-hidden bg-black">
            <div className="flex-1 relative flex items-center justify-center">
              <canvas 
                ref={canvasRef} 
                width={720} 
                height={1280} 
                className="max-h-full max-w-full aspect-[9/16] bg-zinc-900 shadow-2xl rounded-3xl object-contain border border-white/10" 
              />
              
              {/* Hidden Video Elements and Audio */}
              <video ref={frontVideoRef} autoPlay muted playsInline className="hidden" />
              <video ref={backVideoRef} autoPlay muted playsInline className="hidden" />

              {/* Record Overlay */}
              <div className="absolute top-6 left-6 flex items-center gap-3">
                <div className={cn("w-3 h-3 rounded-full", recordingStatus === 'recording' ? "bg-red-500 animate-pulse" : "bg-white/20")} />
                <span className="font-mono text-sm font-bold tracking-widest">
                  {Math.floor(recordDuration / 60)}:{String(recordDuration % 60).padStart(2, '0')}
                </span>
              </div>

              {/* Controls */}
              <div className="absolute bottom-10 left-0 right-0 flex flex-col items-center gap-8">
                <div className="flex items-center gap-12">
                  <button onClick={() => setStep('select')} className="w-12 h-12 rounded-full glass-2 flex items-center justify-center text-white/60">
                    <X size={20} />
                  </button>
                  
                  <button 
                    onClick={recordingStatus === 'recording' ? stopRecording : startRecording}
                    className="w-20 h-20 rounded-full border-4 border-white flex items-center justify-center transition-all active:scale-90"
                  >
                    <div className={cn(
                      "transition-all",
                      recordingStatus === 'recording' 
                        ? "w-8 h-8 rounded-lg bg-red-500" 
                        : "w-14 h-14 rounded-full bg-white neon-blue-glow"
                    )} />
                  </button>

                  <button className="w-12 h-12 rounded-full glass-2 flex items-center justify-center text-white/60">
                    <RefreshCw size={20} />
                  </button>
                </div>

                <div className="flex gap-8">
                  <button className="text-[10px] font-black uppercase tracking-widest text-brand-primary">Dual Mode</button>
                  <button className="text-[10px] font-black uppercase tracking-widest opacity-20">Single Mode</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 'preview' && media && (
          <div className="flex-1 flex flex-col relative overflow-hidden">
            <div className="flex-1 relative bg-black overflow-hidden flex items-center justify-center">
              <div className="relative max-h-full max-w-full aspect-[9/16] bg-zinc-900 shadow-2xl overflow-hidden rounded-3xl">
                {media.type === 'video' ? (
                  <video 
                    ref={videoRef}
                    src={media.url} 
                    autoPlay 
                    loop 
                    muted 
                    playsInline
                    className="w-full h-full object-contain"
                    style={{ filter: selectedFilter }}
                    onLoadedMetadata={(e) => setVideoDuration(e.currentTarget.duration)}
                  />
                ) : (
                  <img src={media.url} className="w-full h-full object-contain" style={{ filter: selectedFilter }} alt="preview" />
                )}

                {/* Overlays Container */}
                <div className="absolute inset-0 pointer-events-none">
                  {overlays.map((overlay) => (
                    <motion.div
                      key={overlay.id}
                      drag
                      dragMomentum={false}
                      onDragStart={() => setSelectedOverlay(overlay.id)}
                      className={cn(
                        "absolute pointer-events-auto cursor-move select-none",
                        selectedOverlay === overlay.id && "ring-2 ring-brand-primary ring-offset-2 ring-offset-black rounded-lg p-2"
                      )}
                      style={{ 
                        left: '40%', 
                        top: '40%', 
                        color: overlay.color, 
                        fontSize: overlay.fontSize,
                        fontFamily: overlay.fontFamily || 'Plus Jakarta Sans'
                      }}
                    >
                      {overlay.content}
                    </motion.div>
                  ))}
                </div>

                {/* Interactive Sticker Preview */}
                {stickerType && (
                  <div className="absolute inset-x-8 top-1/2 -translate-y-1/2 pointer-events-none z-30">
                    <div className="glass-card border-white/20 p-4 shadow-2xl">
                      <h4 className="text-[8px] font-black uppercase tracking-widest text-brand-primary mb-1 text-center">{stickerType} Preview</h4>
                      <p className="text-xs font-bold text-center mb-4">{stickerQuestion || 'Question...'}</p>
                      <div className="space-y-2">
                        {stickerOptions.filter(o => o.trim() !== '').map((opt, i) => (
                          <div key={i} className={cn(
                            "h-10 rounded-xl border border-white/10 bg-white/5 flex items-center px-4 text-[10px] font-bold uppercase",
                            stickerType === 'quiz' && quizCorrectIndex === i && "border-green-500/50 text-green-500 bg-green-500/5"
                          )}>
                            {opt}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {selectedTrack && (
                  <div className="absolute top-4 left-4 glass-card border-brand-primary/30 p-3 min-w-[140px] flex flex-col gap-2 z-40 overflow-hidden">
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-lg bg-brand-primary/20 flex items-center justify-center">
                        <Music2 size={10} className="text-brand-primary animate-pulse" />
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[8px] font-black uppercase text-white tracking-widest leading-none mb-0.5">{selectedTrack.title}</span>
                        <span className="text-[6px] font-bold uppercase text-white/40 tracking-tight leading-none">{selectedTrack.artist}</span>
                      </div>
                    </div>
                    {analyser && <AudioVisualizer analyser={analyser} />}
                  </div>
                )}
              </div>

              {/* Toolbar */}
              <div className="absolute right-4 top-1/2 -translate-y-1/2 flex flex-col gap-4 z-40">
                <button onClick={() => setMode('filter')} className={cn("w-12 h-12 rounded-2xl glass-2 flex items-center justify-center transition-all", mode === 'filter' && "bg-brand-primary neon-pink-glow border-brand-primary")}>
                  <Palette size={20} />
                </button>
                {media.type === 'video' && (
                  <>
                    <button onClick={() => setMode('trim')} className={cn("w-12 h-12 rounded-2xl glass-2 flex items-center justify-center transition-all", mode === 'trim' && "bg-brand-primary neon-pink-glow border-brand-primary")}>
                      <Scissors size={20} />
                    </button>
                    <button onClick={() => setMode('music')} className={cn("w-12 h-12 rounded-2xl glass-2 flex items-center justify-center transition-all", mode === 'music' && "bg-brand-primary neon-pink-glow border-brand-primary")}>
                      <Music size={20} />
                    </button>
                  </>
                )}
                <button onClick={() => setMode('overlay')} className={cn("w-12 h-12 rounded-2xl glass-2 flex items-center justify-center transition-all", (mode === 'overlay' || mode === 'interactive') && "bg-brand-primary neon-pink-glow border-brand-primary")}>
                  <Smile size={20} />
                </button>
                {stickerType && (
                  <button onClick={() => setStickerType(null)} className="w-12 h-12 rounded-2xl bg-brand-secondary/20 text-brand-secondary border border-brand-secondary/30 flex items-center justify-center">
                    <CheckCircle2 size={20} />
                  </button>
                )}
                {selectedOverlay && (
                  <button onClick={() => removeOverlay(selectedOverlay)} className="w-12 h-12 rounded-2xl bg-red-500/20 text-red-500 border border-red-500/30 flex items-center justify-center">
                    <Trash2 size={20} />
                  </button>
                )}
              </div>
            </div>

            {/* Editing Controls Area */}
            <div className="h-44 glass-2 border-t border-white/10 px-6 flex items-center relative z-20">
              <AnimatePresence mode="wait">
                {mode === 'filter' && (
                  <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} className="flex gap-4 overflow-x-auto no-scrollbar py-4 w-full">
                    {FILTERS.map((f) => (
                      <button key={f.name} onClick={() => setSelectedFilter(f.filter)} className="flex flex-col items-center gap-2 flex-shrink-0">
                        <div className={cn("w-16 h-16 rounded-2xl border-2 transition-all overflow-hidden", selectedFilter === f.filter ? "border-brand-primary neon-pink-glow" : "border-white/10 opacity-60")}>
                          <div className="w-full h-full bg-zinc-800" style={{ filter: f.filter }} />
                        </div>
                        <span className="text-[9px] font-black uppercase tracking-widest opacity-60">{f.name}</span>
                      </button>
                    ))}
                  </motion.div>
                )}

                {mode === 'trim' && (
                  <motion.div key="trim" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} className="w-full space-y-6">
                    <div className="relative h-12 bg-white/5 rounded-2xl border border-white/10 overflow-hidden">
                      <div 
                        className="absolute inset-y-0 bg-brand-primary/20 border-x-4 border-brand-primary"
                        style={{ left: `${trimRange.start}%`, right: `${100 - trimRange.end}%` }}
                      />
                    </div>
                    <div className="flex justify-between items-center px-2">
                       <input type="range" value={trimRange.start} onChange={(e) => setTrimRange({ ...trimRange, start: Math.min(Number(e.target.value), trimRange.end - 10) })} className="w-[45%] h-1 bg-white/10 rounded-full appearance-none accent-brand-primary" />
                       <input type="range" value={trimRange.end} onChange={(e) => setTrimRange({ ...trimRange, end: Math.max(Number(e.target.value), trimRange.start + 10) })} className="w-[45%] h-1 bg-white/10 rounded-full appearance-none accent-brand-primary" />
                    </div>
                  </motion.div>
                )}

                {mode === 'music' && (
                  <motion.div key="music" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} className="w-full flex gap-4 overflow-x-auto no-scrollbar py-4">
                    {SAMPLE_TRACKS.map((track) => (
                      <button 
                        key={track.id} 
                        onClick={() => toggleTrack(track)}
                        className={cn(
                          "flex flex-col items-center gap-2 p-3 rounded-2xl glass-card shrink-0 min-w-[120px] transition-all",
                          selectedTrack?.id === track.id ? "bg-brand-primary/20 border-brand-primary" : "border-white/5"
                        )}
                      >
                        <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center text-white/40">
                          {selectedTrack?.id === track.id ? <Music2 className="text-brand-primary animate-bounce" /> : <Music size={24} />}
                        </div>
                        <div className="text-center">
                          <p className="text-[10px] font-black text-white uppercase truncate w-24 tracking-tighter">{track.title}</p>
                          <p className="text-[8px] text-white/40 font-bold uppercase truncate w-24">{track.artist}</p>
                        </div>
                      </button>
                    ))}
                  </motion.div>
                )}

                {mode === 'overlay' && (
                  <motion.div key="overlay" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} className="w-full space-y-4">
                    <div className="flex gap-4">
                      <button onClick={() => setIsAddingText(true)} className="flex-1 h-12 bg-white text-black rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2">
                        <Type size={14} /> Typography
                      </button>
                      <button onClick={() => addInteractiveSticker('poll')} className="flex-1 h-12 glass-2 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 text-brand-secondary border-brand-secondary/30">
                        <Palette size={14} /> Poll
                      </button>
                      <button onClick={() => addInteractiveSticker('quiz')} className="flex-1 h-12 glass-2 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 text-brand-primary border-brand-primary/30">
                        <CheckCircle2 size={14} /> Quiz
                      </button>
                    </div>
                    <div className="flex gap-4 overflow-x-auto no-scrollbar py-2">
                      {STICKERS.map(s => (
                        <button key={s} onClick={() => addSticker(s)} className="text-3xl hover:scale-125 transition-transform shrink-0 p-2">{s}</button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Next Button */}
            <button onClick={() => setStep('details')} className="absolute bottom-48 right-6 w-16 h-16 bg-white text-black rounded-full flex items-center justify-center shadow-2xl z-50 active:scale-90 transition-transform neon-blue-glow">
              <ArrowRight size={28} />
            </button>
          </div>
        )}

        {step === 'details' && (
          <div className="p-6 flex flex-col gap-8 flex-1 overflow-y-auto z-10">
            <div className="flex gap-6">
              <div className="w-28 h-40 bg-zinc-900 rounded-2xl overflow-hidden glass-card shrink-0 relative">
                {media?.type === 'image' ? (
                  <img src={media.url} className="w-full h-full object-cover" style={{ filter: selectedFilter }} alt="thumb" />
                ) : (
                  <video src={media?.url} className="w-full h-full object-cover" style={{ filter: selectedFilter }} />
                )}
                <div className="absolute inset-0 bg-black/20" />
              </div>
              <div className="flex-1 flex flex-col gap-2">
                <div className="relative group">
                  <textarea
                    placeholder="Compose secure caption..."
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    className="w-full bg-transparent border-none outline-none resize-none text-white pt-2 text-lg font-medium placeholder:text-white/20 min-h-[160px]"
                    rows={6}
                  />
                  <button 
                    onClick={handleGenerateAI}
                    disabled={isGeneratingAI}
                    className="absolute bottom-2 right-2 p-2 rounded-full glass-2 text-brand-primary hover:text-white hover:bg-brand-primary transition-all disabled:opacity-50 neon-pink-glow"
                    title="Generate AI Caption"
                  >
                    {isGeneratingAI ? <Loader2 className="animate-spin" size={18} /> : <Sparkles size={18} />}
                  </button>
                </div>
              </div>
            </div>

            <AnimatePresence>
              {(isGeneratingAI || aiSuggestions) && (
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="space-y-4"
                >
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-white/40 flex items-center gap-2">
                    <Sparkles size={12} className="text-brand-primary" /> AI Intelligence suggestions
                  </h4>
                  
                  {isGeneratingAI ? (
                    <div className="p-8 glass-card border-brand-primary/20 flex flex-col items-center justify-center gap-4">
                      <div className="relative">
                        <Loader2 className="animate-spin text-brand-primary" size={32} />
                        <Sparkles className="absolute inset-0 m-auto text-white/40" size={16} />
                      </div>
                      <p className="text-[10px] font-black uppercase tracking-[0.2em] animate-pulse">Analyzing Node Data...</p>
                    </div>
                  ) : aiSuggestions && (
                    <div className="space-y-3">
                      <div className="grid gap-3">
                        {aiSuggestions.captions.map((s, i) => (
                          <button
                            key={i}
                            onClick={() => applySuggestion(s)}
                            className="text-left p-4 glass-card border-white/5 hover:border-brand-primary/40 hover:bg-white/[0.05] transition-all group flex items-start gap-3"
                          >
                            <span className="text-brand-primary text-[10px] font-black mt-1">{i + 1}</span>
                            <span className="text-xs font-medium leading-relaxed opacity-80 group-hover:opacity-100">{s}</span>
                          </button>
                        ))}
                      </div>
                      
                      <div className="p-4 glass-2 border-white/5 rounded-2xl flex flex-wrap gap-2">
                        {aiSuggestions.hashtags.map((h, i) => (
                          <span key={i} className="text-[9px] font-mono text-brand-secondary/60 hover:text-brand-secondary cursor-default">
                            {h}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
            
            <button 
              onClick={handlePost}
              disabled={uploading}
              className="w-full bg-white text-black py-5 rounded-2xl font-black text-lg shadow-xl uppercase tracking-widest flex items-center justify-center gap-3 active:scale-95 transition-all disabled:opacity-50"
            >
              {uploading ? (
                <>
                  <Loader2 className="animate-spin" />
                  <span>Syncing Protocol</span>
                </>
              ) : (
                'Secure Publish'
              )}
            </button>

            <div className="p-6 rounded-3xl glass-card border-white/5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-neon-blue neon-blue-glow" />
                <h4 className="text-[10px] font-black uppercase tracking-widest opacity-60">Visibility Status: Public</h4>
              </div>
              <p className="text-xs text-white/40 leading-relaxed font-medium">
                Once broadcasted, your media enters the global decentralized feed. Metadata will be permanent within the ledger.
              </p>
            </div>
          </div>
        )}
      </main>

      {/* Text Modal */}
      <AnimatePresence>
        {isAddingText && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[100] bg-black/95 flex flex-col items-center justify-center p-8 backdrop-blur-xl">
            <div className="w-full max-w-sm space-y-8 flex flex-col items-center">
              <input 
                autoFocus 
                type="text" 
                value={newText} 
                onChange={(e) => setNewText(e.target.value)}
                className="w-full bg-transparent border-b-2 border-white/10 text-5xl font-black text-center focus:border-brand-primary outline-none transition-all py-6 placeholder:opacity-20"
                style={{ color: newTextColor, fontFamily: newTextFont }}
                placeholder="ENTER TEXT"
                onKeyDown={(e) => e.key === 'Enter' && addTextOverlay()}
              />
              
              <div className="w-full space-y-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-center opacity-40">Neon Spectrum</p>
                <div className="flex gap-4 flex-wrap justify-center">
                  {OVERLAY_COLORS.map(c => (
                    <button 
                      key={c} 
                      onClick={() => setNewTextColor(c)} 
                      className={cn("w-10 h-10 rounded-full border-2 transition-all p-1", newTextColor === c ? "border-white scale-125" : "border-transparent")}
                    >
                      <div className="w-full h-full rounded-full shadow-[inset_0_0_5px_rgba(0,0,0,0.5)]" style={{ backgroundColor: c }} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="w-full space-y-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-center opacity-40">Typography Core</p>
                <div className="flex gap-3 justify-center">
                  {FONTS.map(f => (
                    <button 
                      key={f.name} 
                      onClick={() => setNewTextFont(f.family)}
                      className={cn(
                        "px-4 py-2 rounded-xl glass-2 text-[10px] font-black uppercase transition-all",
                        newTextFont === f.family ? "bg-white text-black neon-blue-glow" : "text-white/40"
                      )}
                      style={{ fontFamily: f.family }}
                    >
                      {f.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-6 w-full pt-8">
                <button onClick={() => setIsAddingText(false)} className="flex-1 py-4 rounded-2xl glass-2 text-white/60 font-black uppercase tracking-widest text-[10px]">Discard</button>
                <button onClick={addTextOverlay} className="flex-1 py-4 bg-white text-black rounded-2xl font-black uppercase tracking-widest text-[10px] neon-blue-glow">Apply</button>
              </div>
            </div>
          </motion.div>
        )}

        {showStickerEditor && stickerType && (
          <StickerEditor 
            type={stickerType}
            question={stickerQuestion}
            setQuestion={setStickerQuestion}
            options={stickerOptions}
            setOptions={setStickerOptions}
            correctIndex={quizCorrectIndex}
            setCorrectIndex={setQuizCorrectIndex}
            onSave={() => {
              setShowStickerEditor(false);
              setMode('interactive');
            }}
            onCancel={() => {
              setShowStickerEditor(false);
              setStickerType(null);
            }}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function AudioVisualizer({ analyser }: { analyser: AnalyserNode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    let animationId: number;

    const draw = () => {
      analyser.getByteFrequencyData(dataArray);
      
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      const width = canvas.width;
      const height = canvas.height;
      const barCount = 16;
      const barGap = 2;
      const barWidth = (width - (barCount - 1) * barGap) / barCount;

      for (let i = 0; i < barCount; i++) {
        const val = dataArray[i % bufferLength] || 0;
        const normalizedVal = val / 255;
        const barHeight = Math.max(2, normalizedVal * height);
        
        ctx.fillStyle = i % 2 === 0 ? '#FF3B5C' : '#00f3ff';
        ctx.globalAlpha = 0.3 + (normalizedVal * 0.7);

        const x = i * (barWidth + barGap);
        const y = (height - barHeight) / 2; // Center vertically

        if (ctx.roundRect) {
          ctx.beginPath();
          ctx.roundRect(x, y, barWidth, barHeight, 2);
          ctx.fill();
        } else {
          ctx.fillRect(x, y, barWidth, barHeight);
        }
      }

      animationId = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(animationId);
  }, [analyser]);

  return <canvas ref={canvasRef} width={120} height={16} className="w-full h-4 opacity-80" />;
}

function StickerEditor({ type, question, setQuestion, options, setOptions, correctIndex, setCorrectIndex, onSave, onCancel }: any) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[110] bg-black/95 flex flex-col items-center justify-center p-8 backdrop-blur-xl">
      <div className="w-full max-w-sm space-y-6">
        <h3 className="text-xl font-black uppercase text-center tracking-widest text-brand-primary mb-8">
          Create {type === 'poll' ? 'Poll' : 'Quiz'}
        </h3>
        
        <div className="space-y-4">
          <label className="text-[10px] font-black uppercase tracking-widest opacity-40">Question</label>
          <input 
            type="text" 
            value={question} 
            onChange={(e) => setQuestion(e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-4 outline-none focus:border-brand-primary transition-all font-bold"
            placeholder="Ask something..."
          />
        </div>

        <div className="space-y-4">
          <label className="text-[10px] font-black uppercase tracking-widest opacity-40">Options</label>
          {options.map((opt: string, i: number) => (
            <div key={i} className="flex gap-3 items-center">
              <input 
                type="text" 
                value={opt} 
                onChange={(e) => {
                  const newOpts = [...options];
                  newOpts[i] = e.target.value;
                  setOptions(newOpts);
                }}
                className={cn(
                  "flex-1 bg-white/5 border rounded-2xl px-6 py-4 outline-none transition-all font-bold",
                  type === 'quiz' && correctIndex === i ? "border-brand-primary bg-brand-primary/10" : "border-white/10"
                )}
                placeholder={`Option ${i + 1}`}
              />
              {type === 'quiz' && (
                <button 
                  onClick={() => setCorrectIndex(i)}
                  className={cn(
                    "w-12 h-14 rounded-2xl flex items-center justify-center transition-all",
                    correctIndex === i ? "bg-brand-primary text-white" : "glass-2 text-white/20"
                  )}
                >
                  <CheckCircle2 size={20} />
                </button>
              )}
            </div>
          ))}
          {options.length < 4 && (
            <button 
              onClick={() => setOptions([...options, ''])}
              className="w-full py-4 rounded-2xl border border-dashed border-white/20 text-[10px] font-black uppercase tracking-widest opacity-40 hover:opacity-100 transition-opacity"
            >
              + Add Option
            </button>
          )}
        </div>

        <div className="flex gap-6 pt-8">
          <button onClick={onCancel} className="flex-1 py-4 rounded-2xl glass-2 text-white/60 font-black uppercase tracking-widest text-[10px]">Discard</button>
          <button onClick={onSave} className="flex-1 py-4 bg-white text-black rounded-2xl font-black uppercase tracking-widest text-[10px] neon-blue-glow">Apply Sticker</button>
        </div>
      </div>
    </motion.div>
  );
}
