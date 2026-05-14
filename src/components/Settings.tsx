import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ChevronLeft, 
  Moon, 
  Sun, 
  User, 
  Shield, 
  Trash2, 
  LogOut, 
  Bell, 
  Globe, 
  Lock,
  ExternalLink,
  Info,
  Zap,
  Languages
} from 'lucide-react';
import { auth, db } from '../lib/firebase';
import { signOut, deleteUser } from 'firebase/auth';
import { doc, deleteDoc, collection, query, where, getDocs, writeBatch } from 'firebase/firestore';
import { cn } from '../lib/utils';
import { languages, translations, Language } from '../lib/i18n';

interface SettingsProps {
  onClose: () => void;
  onEditProfile: () => void;
}

export default function Settings({ onClose, onEditProfile }: SettingsProps) {
  const [theme, setTheme] = useState<'dark' | 'light'>(
    (localStorage.getItem('theme') as 'dark' | 'light') || 'dark'
  );
  const [lang, setLang] = useState<Language>(
    (localStorage.getItem('lang') as Language) || 'en'
  );
  const [dataSaver, setDataSaver] = useState(
    localStorage.getItem('dataSaver') === 'true'
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const [showLangSelector, setShowLangSelector] = useState(false);

  const t = translations[lang];

  useEffect(() => {
    localStorage.setItem('lang', lang);
    // Force a minor delay to ensure localStorage is set before potential re-renders elsewhere
  }, [lang]);

  useEffect(() => {
    localStorage.setItem('dataSaver', String(dataSaver));
  }, [dataSaver]);

  useEffect(() => {
    if (theme === 'light') {
      document.documentElement.classList.add('light-mode');
      localStorage.setItem('theme', 'light');
    } else {
      document.documentElement.classList.remove('light-mode');
      localStorage.setItem('theme', 'dark');
    }
  }, [theme]);

  const handleDeleteAccount = async () => {
    if (!auth.currentUser) return;
    
    const confirmDelete = window.confirm(
      "EXTREME WARNING: This will permanently purge your identity and all associated memory nodes from the protocol. This action is irreversible. Proceed?"
    );

    if (!confirmDelete) return;

    setIsDeleting(true);
    try {
      const uid = auth.currentUser.uid;
      const batch = writeBatch(db);

      // 1. Delete User Doc
      batch.delete(doc(db, 'users', uid));

      // 2. Delete Posts
      const postsRef = collection(db, 'posts');
      const postsQuery = query(postsRef, where('userId', '==', uid));
      const postsSnap = await getDocs(postsQuery);
      postsSnap.forEach((doc) => batch.delete(doc.ref));

      // 3. Delete Bookmarks
      const bookmarksRef = collection(db, 'bookmarks');
      const bookmarksQuery = query(bookmarksRef, where('userId', '==', uid));
      const bookmarksSnap = await getDocs(bookmarksQuery);
      bookmarksSnap.forEach((doc) => batch.delete(doc.ref));

      await batch.commit();
      
      // 4. Delete Auth User
      await deleteUser(auth.currentUser);
      window.location.reload();
    } catch (err) {
      console.error("Account termination failed:", err);
      alert("Termination failed. You may need to re-authenticate to perform this sensitive operation.");
      setIsDeleting(false);
    }
  };

  return (
    <motion.div 
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
      className="fixed inset-0 z-[100] bg-black no-scrollbar overflow-y-auto"
    >
      {/* Header */}
      <div className="sticky top-0 z-10 p-4 glass-2 border-b border-white/5 flex items-center gap-4">
        <button 
          onClick={onClose}
          className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/5 transition-colors"
        >
          <ChevronLeft size={24} />
        </button>
        <h2 className="font-black text-sm uppercase tracking-[0.2em]">{t.settings_title}</h2>
      </div>

      <div className="p-6 max-w-lg mx-auto space-y-10 pb-20">
        
        {/* Language Section */}
        <section className="space-y-4">
          <h3 className="text-[10px] font-black uppercase tracking-widest text-white/30 flex items-center gap-2">
            <Languages size={12} /> {t.language}
          </h3>
          <div className="relative">
            <button 
              onClick={() => setShowLangSelector(!showLangSelector)}
              className="w-full p-4 glass-card border-white/5 flex items-center justify-between group hover:bg-white/5 transition-all text-left"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-brand-secondary/20 flex items-center justify-center text-brand-secondary">
                  <Globe size={16} />
                </div>
                <div>
                  <div className="text-xs font-black uppercase">{languages.find(l => l.code === lang)?.name}</div>
                  <div className="text-[9px] text-white/40 font-mono tracking-widest">{languages.find(l => l.code === lang)?.native}</div>
                </div>
              </div>
              <ChevronLeft size={16} className={cn("transition-transform", showLangSelector ? "rotate-90" : "-rotate-90")} />
            </button>

            <AnimatePresence>
              {showLangSelector && (
                <motion.div 
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="absolute top-full left-0 right-0 mt-2 z-50 glass-2 border border-white/10 rounded-2xl overflow-hidden shadow-2xl max-h-60 overflow-y-auto no-scrollbar"
                >
                  <div className="grid grid-cols-1 divide-y divide-white/5">
                    {languages.map((l) => (
                      <button
                        key={l.code}
                        onClick={() => { setLang(l.code); setShowLangSelector(false); window.location.reload(); }}
                        className={cn(
                          "px-4 py-3 text-left flex items-center justify-between hover:bg-white/5 transition-colors",
                          lang === l.code ? "bg-white/5" : ""
                        )}
                      >
                        <div className="flex flex-col">
                          <span className="text-[10px] font-black uppercase tracking-widest">{l.name}</span>
                          <span className="text-[8px] font-mono opacity-40">{l.native}</span>
                        </div>
                        {lang === l.code && <div className="w-1.5 h-1.5 rounded-full bg-brand-primary neon-pink-glow" />}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>

        {/* Appearance Section */}
        <section className="space-y-4">
          <h3 className="text-[10px] font-black uppercase tracking-widest text-white/30 flex items-center gap-2">
            <Globe size={12} /> {t.appearance}
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <button 
              onClick={() => setTheme('dark')}
              className={cn(
                "p-4 rounded-2xl border transition-all flex flex-col items-center gap-2",
                theme === 'dark' 
                  ? "bg-brand-primary/10 border-brand-primary text-white neon-pink-glow" 
                  : "bg-white/5 border-white/5 text-white/40 hover:bg-white/10"
              )}
            >
              <Moon size={20} />
              <span className="text-[10px] font-black uppercase">Deep Obsidian</span>
            </button>
            <button 
              onClick={() => setTheme('light')}
              className={cn(
                "p-4 rounded-2xl border transition-all flex flex-col items-center gap-2",
                theme === 'light' 
                  ? "bg-white text-black border-white shadow-[0_0_20px_rgba(255,255,255,0.3)]" 
                  : "bg-white/5 border-white/5 text-white/40 hover:bg-white/10"
              )}
            >
              <Sun size={20} />
              <span className="text-[10px] font-black uppercase">Prism White</span>
            </button>
          </div>
        </section>

        {/* Protocol Optimization */}
        <section className="space-y-4">
          <h3 className="text-[10px] font-black uppercase tracking-widest text-white/30 flex items-center gap-2">
            <Zap size={12} /> Protocol Optimization
          </h3>
          <div className="space-y-2">
            <button 
              onClick={() => setDataSaver(!dataSaver)}
              className={cn(
                "w-full p-4 glass-card border flex items-center justify-between group transition-all",
                dataSaver ? "border-brand-secondary/50 bg-brand-secondary/5" : "border-white/5 bg-white/5"
              )}
            >
              <div className="flex items-center gap-3">
                <div className={cn(
                  "w-8 h-8 rounded-full flex items-center justify-center transition-colors",
                  dataSaver ? "bg-brand-secondary/20 text-brand-secondary" : "bg-white/10 text-white/40"
                )}>
                  <Zap size={16} />
                </div>
                <div>
                  <div className="text-xs font-black uppercase">{t.data_saver}</div>
                  <div className="text-[9px] text-white/40 font-mono">Compresses video & disables auto-play</div>
                </div>
              </div>
              <div className={cn(
                "w-10 h-5 rounded-full relative transition-colors p-1",
                dataSaver ? "bg-brand-secondary" : "bg-white/20"
              )}>
                <div className={cn(
                  "w-3 h-3 bg-white rounded-full transition-transform",
                  dataSaver ? "translate-x-5" : "translate-x-0"
                )} />
              </div>
            </button>

            <div className="p-4 glass-2 border border-white/5 rounded-2xl">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase text-white/70">Predictive Node Caching</span>
                <span className="text-[8px] font-mono text-brand-secondary px-1.5 py-0.5 bg-brand-secondary/10 rounded">ACTIVE</span>
              </div>
              <p className="text-[9px] text-white/40 leading-relaxed">
                Applet will automatically pre-load the next 5 nodes in the protocol mesh for seamless offline viewing.
              </p>
            </div>
          </div>
        </section>

        {/* Account Management */}
        <section className="space-y-4">
          <h3 className="text-[10px] font-black uppercase tracking-widest text-white/30 flex items-center gap-2">
            <User size={12} /> {t.identity}
          </h3>
          <div className="space-y-2">
            <button 
              onClick={() => { onClose(); onEditProfile(); }}
              className="w-full p-4 glass-card border-white/5 flex items-center justify-between group hover:bg-white/5 transition-all text-left"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-brand-primary/20 flex items-center justify-center text-brand-primary">
                  <User size={16} />
                </div>
                <div>
                  <div className="text-xs font-black uppercase">Edit Public Node</div>
                  <div className="text-[9px] text-white/40 font-mono">Username, bio, and visual intel</div>
                </div>
              </div>
              <ChevronLeft size={16} className="rotate-180 opacity-20 group-hover:opacity-100 transition-opacity" />
            </button>

            <button className="w-full p-4 glass-card border-white/5 flex items-center justify-between group hover:bg-white/5 transition-all text-left opacity-50 cursor-not-allowed">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center text-blue-500">
                  <Lock size={16} />
                </div>
                <div>
                  <div className="text-xs font-black uppercase">Encryption Keys</div>
                  <div className="text-[9px] text-white/40 font-mono">Manage password and security</div>
                </div>
              </div>
              <Info size={14} className="opacity-40" />
            </button>
          </div>
        </section>

        {/* Legal & About */}
        <section className="space-y-4">
          <h3 className="text-[10px] font-black uppercase tracking-widest text-white/30 flex items-center gap-2">
            <Shield size={12} /> {t.compliance}
          </h3>
          <div className="space-y-2">
            <a 
              href="#" 
              className="block w-full p-4 glass-card border-white/5 flex items-center justify-between group hover:bg-white/5 transition-all"
            >
              <span className="text-[10px] font-black uppercase tracking-widest">Privacy Policy</span>
              <ExternalLink size={14} className="opacity-20" />
            </a>
            <a 
              href="#" 
              className="block w-full p-4 glass-card border-white/5 flex items-center justify-between group hover:bg-white/5 transition-all"
            >
              <span className="text-[10px] font-black uppercase tracking-widest">Terms of Service</span>
              <ExternalLink size={14} className="opacity-20" />
            </a>
          </div>
        </section>

        {/* Danger Zone */}
        <section className="space-y-4 pt-4">
          <h3 className="text-[10px] font-black uppercase tracking-widest text-red-500/50 flex items-center gap-2">
            <Trash2 size={12} /> {t.critical}
          </h3>
          <div className="p-4 rounded-2xl border border-red-500/20 bg-red-500/5 space-y-4">
            <p className="text-[10px] text-red-500/80 font-medium leading-relaxed">
              Once initiated, account self-destruction deletes all data associated with your UID. This cannot be undone.
            </p>
            <button 
              onClick={handleDeleteAccount}
              disabled={isDeleting}
              className="w-full py-3 bg-red-500 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-red-600 transition-colors disabled:opacity-50"
            >
              {isDeleting ? "Purging Mesh Data..." : t.delete_account}
            </button>
          </div>
        </section>

        <div className="flex flex-col items-center gap-4 pt-10">
          <button 
            onClick={() => signOut(auth)}
            className="flex items-center gap-2 text-white/30 hover:text-white transition-colors text-[10px] font-black uppercase tracking-[0.2em]"
          >
            <LogOut size={14} /> {t.logout}
          </button>
          <div className="text-[8px] font-mono text-white/20 tracking-widest">
            FLASH_PROTOCOL v2.4.0-STABLE
          </div>
        </div>

      </div>
    </motion.div>
  );
}
