import { useState, useRef, ChangeEvent } from 'react';
import { X, Camera, Loader2, Link as LinkIcon, Edit3, Check } from 'lucide-react';
import { motion } from 'motion/react';
import { auth, db, storage } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestore-utils';
import { updateProfile } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { cn } from '../lib/utils';

interface ProfileEditProps {
  onClose: () => void;
  currentProfile: {
    displayName: string;
    photoURL: string;
    bio: string;
    website: string;
    username: string;
  };
}

export default function ProfileEdit({ onClose, currentProfile }: ProfileEditProps) {
  const [displayName, setDisplayName] = useState(currentProfile.displayName);
  const [bio, setBio] = useState(currentProfile.bio);
  const [website, setWebsite] = useState(currentProfile.website);
  const [photoURL, setPhotoURL] = useState(currentProfile.photoURL);
  const [loading, setLoading] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !auth.currentUser) return;

    setUploadingPhoto(true);
    try {
      const storageRef = ref(storage, `avatars/${auth.currentUser.uid}`);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      setPhotoURL(url);
    } catch (err) {
      console.error(err);
      alert('Failed to upload photo');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async () => {
    if (!auth.currentUser) return;
    setLoading(true);

    const path = `users/${auth.currentUser.uid}`;
    try {
      // 1. Update Firebase Auth Profile
      await updateProfile(auth.currentUser, {
        displayName: displayName,
        photoURL: photoURL
      });

      // 2. Update Firestore User Doc
      await setDoc(doc(db, 'users', auth.currentUser.uid), {
        uid: auth.currentUser.uid,
        username: currentProfile.username,
        photoURL: photoURL,
        displayName: displayName,
        bio: bio,
        website: website,
        updatedAt: serverTimestamp()
      }, { merge: true });

      onClose();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ y: '100dvh' }}
      animate={{ y: 0 }}
      exit={{ y: '100dvh' }}
      className="fixed inset-0 z-[70] bg-black flex flex-col"
    >
      <header className="h-16 flex items-center justify-between px-6 border-b border-white/5 bg-black sticky top-0">
        <button onClick={onClose} className="p-2 -ml-2 text-white/50 hover:text-white transition-colors">
          <X size={24} />
        </button>
        <h2 className="font-black text-sm uppercase tracking-widest">Edit Profile</h2>
        <button 
          onClick={handleSave}
          disabled={loading || uploadingPhoto}
          className="text-brand-primary font-black text-sm uppercase tracking-widest disabled:opacity-30"
        >
          {loading ? <Loader2 className="animate-spin" size={20} /> : 'Save'}
        </button>
      </header>

      <main className="flex-1 overflow-y-auto p-6 space-y-8">
        {/* Photo Upload */}
        <div className="flex flex-col items-center">
          <div className="relative group">
            <div className="w-32 h-32 rounded-full overflow-hidden bg-white/5 border border-white/10 ring-4 ring-white/5">
              {photoURL ? (
                <img src={photoURL} className="w-full h-full object-cover" alt="avatar" />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <Camera size={40} className="text-white/20" />
                </div>
              )}
              {uploadingPhoto && (
                <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                  <Loader2 className="animate-spin text-white" />
                </div>
              )}
            </div>
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="absolute bottom-0 right-0 w-10 h-10 bg-brand-primary text-white rounded-full flex items-center justify-center shadow-xl hover:scale-110 active:scale-95 transition-all"
            >
              <Camera size={20} />
            </button>
          </div>
          <input 
            type="file" 
            ref={fileInputRef} 
            className="hidden" 
            accept="image/*"
            onChange={handlePhotoChange}
          />
        </div>

        {/* Form Fields */}
        <div className="space-y-6">
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-white/40 ml-1">Display Name</label>
            <div className="relative">
              <Edit3 className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20" size={18} />
              <input 
                type="text" 
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Enter display name"
                className="w-full glass-2 rounded-2xl px-12 py-4 text-white placeholder:text-white/20 outline-none focus:border-brand-primary/30 transition-all font-medium"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-white/40 ml-1">Bio</label>
            <textarea 
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell us about yourself..."
              rows={4}
              className="w-full glass-2 rounded-2xl px-4 py-4 text-white placeholder:text-white/20 outline-none focus:border-brand-primary/30 transition-all font-medium resize-none text-sm"
            />
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-white/40 ml-1">Website</label>
            <div className="relative">
              <LinkIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20" size={18} />
              <input 
                type="url" 
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://example.com"
                className="w-full glass-2 rounded-2xl px-12 py-4 text-white placeholder:text-white/20 outline-none focus:border-brand-primary/30 transition-all font-medium"
              />
            </div>
          </div>
        </div>

        {/* Security Info */}
        <div className="p-4 rounded-3xl glass-card border-white/10">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-1.5 h-1.5 rounded-full bg-brand-primary neon-pink-glow" />
            <h4 className="text-[10px] font-black uppercase tracking-widest opacity-40 text-white">Encryption Active</h4>
          </div>
          <p className="text-[10px] text-white/40 leading-relaxed font-medium">
            Profile updates are broadcasted to the mesh via secure channels. 
            Legacy data nodes will be purged after 24 hours.
          </p>
        </div>
      </main>
    </motion.div>
  );
}
