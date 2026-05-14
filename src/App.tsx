/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, ReactNode } from 'react';
import { Home, Search, PlusCircle, User, Heart, MessageCircle, Share2, Music2, LogOut, Bookmark, BadgeCheck, MoreVertical, Link, Settings as SettingsIcon, Shield, Zap } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { db as localDb, Post } from './lib/db';
import { useLiveQuery } from 'dexie-react-hooks';
import { cn } from './lib/utils';
import PostCreate from './components/PostCreate';
import PostCard from './components/PostCard';
import InboxView from './components/Inbox';
import ExploreView from './components/Explore';
import ProfileEdit from './components/ProfileEdit';
import Settings from './components/Settings';
import { PostSkeleton, GridSkeleton } from './components/Skeletons';
import { auth, db as cloudDb } from './lib/firebase';
import { handleFirestoreError, OperationType } from './lib/firestore-utils';
import { seedPostsIfEmpty } from './lib/seed';
import { onAuthStateChanged, User as FirebaseUser, signOut } from 'firebase/auth';
import { collection, query, orderBy, limit, onSnapshot, where, getCountFromServer, getDocs, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import Auth from './components/Auth';
import { languages, translations, Language } from './lib/i18n';

type Tab = 'home' | 'search' | 'create' | 'inbox' | 'profile';

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('home');
  const [isCreating, setIsCreating] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const [lang, setLang] = useState<Language>(
    (localStorage.getItem('lang') as Language) || 'en'
  );
  const t = translations[lang];

  useEffect(() => {
    const handleStorageChange = () => {
      const newLang = (localStorage.getItem('lang') as Language) || 'en';
      if (newLang !== lang) {
        setLang(newLang);
      }
    };
    window.addEventListener('storage', handleStorageChange);
    // Also listen for a custom event if we want intra-tab updates without refresh
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [lang]);

  useEffect(() => {
    const handleClickOutside = (event: any) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target)) {
        setShowProfileMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const copyProfileLink = () => {
    navigator.clipboard.writeText(window.location.origin);
    setShowProfileMenu(false);
  };
  const [userMetadata, setUserMetadata] = useState<{ bio: string; website: string; username: string; isVerified: boolean } | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(true);
  const [cloudPosts, setCloudPosts] = useState<any[]>([]);
  const [activePostIndex, setActivePostIndex] = useState(0);

  // Predictive Video Prefetch Logic
  useEffect(() => {
    if (activeTab !== 'home' || cloudPosts.length === 0) return;
    
    // We want to pre-load the next 5 videos
    const nextFive = cloudPosts.slice(activePostIndex + 1, activePostIndex + 6);
    nextFive.forEach(post => {
      if (post.type === 'video' && post.mediaUrl) {
        const link = document.createElement('link');
        link.rel = 'prefetch';
        link.as = 'video';
        link.href = post.mediaUrl;
        document.head.appendChild(link);
        
        // Remove after a while to avoid cluttering DOM
        setTimeout(() => {
          if (document.head.contains(link)) {
            document.head.removeChild(link);
          }
        }, 30000); // Keep for 30s
      }
    });
  }, [activePostIndex, cloudPosts, activeTab]);
  const [savedPosts, setSavedPosts] = useState<any[]>([]);
  const [profileSubTab, setProfileSubTab] = useState<'posts' | 'saved'>('posts');
  const [followerCount, setFollowerCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'light') {
      document.documentElement.classList.add('light-mode');
    }
    
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      setAuthLoading(false);
      if (user) {
        // Initialize user profile in Firestore if needed
        const userDocRef = doc(cloudDb, 'users', user.uid);
        try {
          await setDoc(userDocRef, {
            uid: user.uid,
            username: user.email?.split('@')[0] || 'user',
            photoURL: user.photoURL || '',
            displayName: user.displayName || '',
            bio: '',
            website: '',
            isVerified: false,
            updatedAt: serverTimestamp()
          }, { merge: true });
        } catch (err) {
          console.error('Failed to init user doc:', err);
        }
        seedPostsIfEmpty();
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!currentUser) return;

    // Notification Listener
    const notifPath = 'notifications';
    const notifQ = query(
      collection(cloudDb, notifPath),
      where('recipientId', '==', currentUser.uid),
      where('isRead', '==', false)
    );
    const unsubscribeNotifs = onSnapshot(notifQ, (snapshot) => {
      setUnreadNotifications(snapshot.size);
    }, (err) => handleFirestoreError(err, OperationType.GET, notifPath));

    // Fetch counts
    const followersQueryPath = 'follows';
    const followersQuery = query(collection(cloudDb, followersQueryPath), where('followingId', '==', currentUser.uid));
    const followingQuery = query(collection(cloudDb, followersQueryPath), where('followerId', '==', currentUser.uid));

    getCountFromServer(followersQuery)
      .then(snapshot => setFollowerCount(snapshot.data().count))
      .catch(err => handleFirestoreError(err, OperationType.GET, followersQueryPath));

    getCountFromServer(followingQuery)
      .then(snapshot => setFollowingCount(snapshot.data().count))
      .catch(err => handleFirestoreError(err, OperationType.GET, followersQueryPath));

    // Fetch User Metadata
    const userDocPath = `users/${currentUser.uid}`;
    const userDocRef = doc(cloudDb, 'users', currentUser.uid);
    const unsubscribeMetadata = onSnapshot(userDocRef, (doc) => {
      if (doc.exists()) {
        const data = doc.data();
        setUserMetadata({
          bio: data.bio || '',
          website: data.website || '',
          username: data.username || '',
          isVerified: data.isVerified || false
        });
      }
    }, (err) => handleFirestoreError(err, OperationType.GET, userDocPath));

    // Fetch Saved Posts
    const savedPath = 'bookmarks';
    const savedQ = query(
      collection(cloudDb, savedPath),
      where('userId', '==', currentUser.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribeSaved = onSnapshot(savedQ, async (snapshot) => {
      const savedIds = snapshot.docs.map(doc => doc.data().postId);
      if (savedIds.length === 0) {
        setSavedPosts([]);
        return;
      }
      
      // Batch fetch posts that are bookmarked
      // Firestore 'in' query is limited to 10-30 items, for now we will just use the available posts or fetch them
      // To keep it simple, we'll filter from cloudPosts if loaded, or fetch specifically
      const postsRef = collection(cloudDb, 'posts');
      // Using 'in' query for up to 10 latest bookmarks
      const bookmarkedPostsQ = query(postsRef, where('__name__', 'in', savedIds.slice(0, 10)));
      const bookmarkedDocs = await getDocs(bookmarkedPostsQ);
      setSavedPosts(bookmarkedDocs.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (err) => handleFirestoreError(err, OperationType.GET, savedPath));

    const postsPath = 'posts';
    const q = query(
      collection(cloudDb, postsPath),
      orderBy('createdAt', 'desc'),
      limit(20)
    );

    const unsubscribePosts = onSnapshot(q, (snapshot) => {
      const postsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setCloudPosts(postsData);
      setPostsLoading(false);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, postsPath);
      setPostsLoading(false);
    });

    return () => {
      unsubscribeMetadata();
      unsubscribePosts();
      unsubscribeNotifs();
      unsubscribeSaved();
    };
  }, [currentUser]);

  if (authLoading) {
    return (
      <div className="h-[100dvh] bg-black flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-brand-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!currentUser) {
    return <Auth />;
  }

  return (
    <div className="flex flex-col h-[100dvh] bg-bg-dark select-none max-w-md mx-auto relative border-x border-white/10 overflow-hidden">
      {/* Background Shapes */}
      <div className="absolute top-[-10%] left-[-20%] w-[80%] h-[40%] bg-neon-blue/20 blur-[120px] rounded-full pointer-events-none z-0" />
      <div className="absolute bottom-[10%] right-[-20%] w-[80%] h-[40%] bg-brand-primary/20 blur-[120px] rounded-full pointer-events-none z-0" />
      
      {/* Top Bar */}
      <header className="absolute top-0 w-full z-20 flex justify-between items-center px-6 h-16 bg-gradient-to-b from-black/80 to-transparent border-b border-white/5 shrink-0">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-black tracking-tighter text-white">IFTIAR</h1>
          {activeTab === 'home' && (
            <>
              <div className="h-4 w-[1px] bg-white/20"></div>
              <nav className="flex gap-4 text-[10px] font-bold uppercase tracking-widest text-white/40">
                <button onClick={() => setActiveTab('home')} className={cn(activeTab === 'home' && "text-white")}>{t.home}</button>
                <span>Following</span>
              </nav>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          {localStorage.getItem('dataSaver') === 'true' && (
            <div className="flex items-center gap-1.5 bg-brand-secondary/10 border border-brand-secondary/20 px-2 py-1 rounded-full text-brand-secondary">
              <Zap size={10} className="fill-brand-secondary" />
              <span className="text-[8px] font-black uppercase tracking-widest">SAVER</span>
            </div>
          )}
          <div className="flex items-center gap-2 bg-white/5 border border-white/10 px-3 py-1.5 rounded-full">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
            <span className="text-[9px] font-mono uppercase tracking-widest text-white/60">Local Node</span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 relative overflow-hidden">
        <AnimatePresence mode="wait">
          {activeTab === 'home' && (
            <motion.div
              key="home"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="h-full overflow-y-scroll snap-y snap-mandatory no-scrollbar relative z-10"
            >
              {postsLoading ? (
                <>
                  <PostSkeleton />
                  <PostSkeleton />
                  <PostSkeleton />
                </>
              ) : cloudPosts.length > 0 ? (
                (cloudPosts as Post[]).map((post, index) => (
                  <PostCard key={post.id} post={post} onVisible={() => setActivePostIndex(index)} />
                ))
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-gray-500 p-8 text-center">
                  <div className="w-20 h-20 rounded-full border-2 border-white/10 mb-4 flex items-center justify-center">
                    <PlusCircle className="opacity-20" size={40} />
                  </div>
                  <p className="text-sm font-black uppercase tracking-widest opacity-20">Global Mesh Empty</p>
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'search' && (
            <motion.div
              key="search"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="h-full"
            >
              <ExploreView />
            </motion.div>
          )}

          {activeTab === 'profile' && (
            <motion.div
              key="profile"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="p-4 pt-16 h-full overflow-y-auto no-scrollbar pb-20 relative"
            >
              <div className="absolute top-4 right-4 z-40" ref={profileMenuRef}>
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  onClick={() => setShowProfileMenu(!showProfileMenu)}
                  className="w-10 h-10 rounded-full glass-2 flex items-center justify-center text-white/70 hover:text-white transition-colors"
                >
                  <MoreVertical size={20} />
                </motion.button>

                <AnimatePresence>
                  {showProfileMenu && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95, y: -10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: -10 }}
                      className="absolute right-0 mt-2 w-52 glass-2 border border-white/10 rounded-2xl overflow-hidden shadow-2xl z-50 origin-top-right"
                    >
                      <div className="py-1">
                        <button
                          onClick={() => { setIsSettingsOpen(true); setShowProfileMenu(false); }}
                          className="w-full px-4 py-3 text-left text-[10px] font-black uppercase tracking-widest text-white/70 hover:bg-white/5 flex items-center gap-3 transition-colors"
                        >
                          <SettingsIcon size={14} />
                          <span>Protocol Settings</span>
                        </button>
                        <button
                          onClick={copyProfileLink}
                          className="w-full px-4 py-3 text-left text-[10px] font-black uppercase tracking-widest text-white/70 hover:bg-white/5 flex items-center gap-3 transition-colors"
                        >
                          <Link size={14} />
                          <span>Copy Handle Link</span>
                        </button>
                        <button
                          onClick={() => setShowProfileMenu(false)}
                          className="w-full px-4 py-3 text-left text-[10px] font-black uppercase tracking-widest text-white/70 hover:bg-white/5 flex items-center gap-3 transition-colors"
                        >
                          <Shield size={14} />
                          <span>Privacy Log</span>
                        </button>
                        <button
                          onClick={() => signOut(auth)}
                          className="w-full px-4 py-3 text-left text-[10px] font-black uppercase tracking-widest text-brand-primary hover:bg-brand-primary/10 flex items-center gap-3 transition-colors border-t border-white/5"
                        >
                          <LogOut size={14} />
                          <span>Terminate Session</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="flex flex-col items-center">
                <div className="relative group p-1 rounded-full">
                  <div className="absolute inset-0 bg-brand-primary/10 blur-xl group-hover:bg-brand-primary/20 transition-all rounded-full" />
                  <div className="w-24 h-24 rounded-full bg-white/5 border border-white/10 flex items-center justify-center overflow-hidden relative glass-card">
                    {currentUser.photoURL ? (
                      <img src={currentUser.photoURL} className="w-full h-full object-cover" alt="profile" />
                    ) : (
                      <div className="w-full h-full bg-white/[0.02] flex items-center justify-center animate-pulse">
                        <User size={48} className="text-white/10" />
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 mt-4">
                  <h2 className="text-xl font-black tracking-tighter uppercase">@{currentUser.displayName || currentUser.email?.split('@')[0]}</h2>
                  {userMetadata?.isVerified && <BadgeCheck size={18} className="text-blue-400 fill-white" />}
                </div>
                
                {userMetadata?.bio && (
                  <p className="mt-2 text-sm text-center text-white/50 px-8 max-w-xs font-medium">{userMetadata.bio}</p>
                )}

                {userMetadata?.website && (
                  <a 
                    href={userMetadata.website.startsWith('http') ? userMetadata.website : `https://${userMetadata.website}`}
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="mt-3 text-[10px] text-brand-primary font-black uppercase tracking-widest hover:underline px-4 py-1.5 glass-2 rounded-full"
                  >
                    {userMetadata.website.replace(/^https?:\/\//, '')}
                  </a>
                )}

                <div className="flex gap-12 mt-10">
                  <div className="text-center">
                    <div className="text-lg font-black">{cloudPosts.filter(p => p.userId === currentUser.uid).length}</div>
                    <div className="text-xs text-white/20 font-black uppercase tracking-widest text-[8px]">Logs</div>
                  </div>
                  <div className="text-center cursor-pointer group">
                    <div className="text-lg font-black group-hover:text-brand-primary transition-colors">{followerCount}</div>
                    <div className="text-xs text-white/20 font-black uppercase tracking-widest text-[8px]">Mesh</div>
                  </div>
                  <div className="text-center cursor-pointer group">
                    <div className="text-lg font-black group-hover:text-brand-primary transition-colors">{followingCount}</div>
                    <div className="text-xs text-white/20 font-black uppercase tracking-widest text-[8px]">Link</div>
                  </div>
                </div>
              </div>
              
              <div className="mt-12">
                <div className="flex items-center gap-8 mb-6 border-b border-white/5">
                  <button 
                    onClick={() => setProfileSubTab('posts')}
                    className={cn(
                      "flex items-center gap-2 pb-4 text-[10px] font-black uppercase tracking-widest transition-all relative",
                      profileSubTab === 'posts' ? "text-white" : "text-white/20"
                    )}
                  >
                    {profileSubTab === 'posts' && <motion.div layoutId="profile-tab" className="absolute bottom-[-1px] left-0 right-0 h-[2px] bg-brand-primary neon-pink-glow" />}
                    <PlusCircle size={14} />
                    <span>Ledger</span>
                  </button>
                  <button 
                    onClick={() => setProfileSubTab('saved')}
                    className={cn(
                      "flex items-center gap-2 pb-4 text-[10px] font-black uppercase tracking-widest transition-all relative",
                      profileSubTab === 'saved' ? "text-white" : "text-white/20"
                    )}
                  >
                    {profileSubTab === 'saved' && <motion.div layoutId="profile-tab" className="absolute bottom-[-1px] left-0 right-0 h-[2px] bg-brand-primary neon-pink-glow" />}
                    <Bookmark size={14} />
                    <span>Saved</span>
                  </button>
                </div>

                {postsLoading ? (
                  <GridSkeleton />
                ) : profileSubTab === 'posts' ? (
                  <div className="grid grid-cols-3 gap-2">
                    {(cloudPosts as Post[]).filter(p => p.userId === currentUser.uid).map((p) => (
                      <motion.div 
                        key={p.id} 
                        initial={{ opacity: 0, scale: 0.9 }}
                        whileInView={{ opacity: 1, scale: 1 }}
                        viewport={{ once: true }}
                        className="aspect-[3/4] glass-card relative overflow-hidden group border-white/5"
                      >
                        {p.type === 'image' ? (
                          <img src={p.mediaUrl} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                        ) : (
                          <video src={p.mediaUrl} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                        )}
                        <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/80 to-transparent flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity">
                           <div className="flex items-center gap-1">
                             <Heart size={10} className="text-white fill-white" />
                             <span className="text-[9px] font-black text-white">{p.likes}</span>
                           </div>
                           <div className="text-[9px] font-mono text-white/60">{p.views}V</div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {savedPosts.map((p) => (
                      <motion.div 
                        key={p.id} 
                        initial={{ opacity: 0, scale: 0.9 }}
                        whileInView={{ opacity: 1, scale: 1 }}
                        viewport={{ once: true }}
                        className="aspect-[3/4] glass-card relative overflow-hidden group border-white/5"
                      >
                        {p.type === 'image' ? (
                          <img src={p.mediaUrl} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                        ) : (
                          <video src={p.mediaUrl} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                        )}
                        <div className="absolute top-2 right-2 z-20">
                          <Bookmark size={12} className="text-brand-primary fill-brand-primary" />
                        </div>
                      </motion.div>
                    ))}
                    {savedPosts.length === 0 && (
                      <div className="col-span-3 py-20 text-center">
                        <Bookmark size={40} className="mx-auto mb-4 opacity-10" />
                        <p className="text-[10px] font-black uppercase tracking-widest text-white/20">No archived nodes</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'inbox' && (
            <motion.div
              key="inbox"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="h-full"
            >
              <InboxView />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Navigation */}
      <footer className="h-16 flex items-center justify-around bg-bg-dark/80 backdrop-blur-xl border-t border-white/10 px-4 shrink-0 relative z-50">
        <NavButton active={activeTab === 'home'} onClick={() => setActiveTab('home')} icon={<Home size={20} />} label={t.home} />
        <NavButton active={activeTab === 'search'} onClick={() => setActiveTab('search')} icon={<Search size={20} />} label={t.explore} />
        <div className="relative">
          <div className="absolute inset-0 bg-brand-primary/20 blur-lg scale-110" />
          <button 
            onClick={() => setIsCreating(true)}
            className="relative w-12 h-10 bg-white rounded-xl flex items-center justify-center text-black font-black text-xl shadow-2xl ring-4 ring-white/5 active:scale-95 transition-all z-10"
          >
            +
          </button>
        </div>
        <NavButton 
          active={activeTab === 'inbox'} 
          onClick={() => setActiveTab('inbox')} 
          icon={<MessageCircle size={20} />} 
          label={t.inbox} 
          badge={unreadNotifications > 0 ? unreadNotifications : undefined} 
        />
        <NavButton 
          active={activeTab === 'profile'} 
          onClick={() => setActiveTab('profile')} 
          icon={
            currentUser?.photoURL ? (
              <div className="w-5 h-5 rounded-full overflow-hidden border border-white/20">
                <img src={currentUser.photoURL} className="w-full h-full object-cover" alt="" />
              </div>
            ) : (
              <User size={20} />
            )
          } 
          label={t.profile} 
        />
        {isSettingsOpen && (
          <Settings 
            onClose={() => setIsSettingsOpen(false)} 
            onEditProfile={() => setIsEditingProfile(true)}
          />
        )}
      </footer>

      {/* Post Creation Modal */}
      <AnimatePresence>
        {isCreating && (
          <PostCreate onClose={() => setIsCreating(false)} />
        )}
        {isEditingProfile && (
          <ProfileEdit 
            onClose={() => setIsEditingProfile(false)} 
            currentProfile={{
              displayName: currentUser?.displayName || '',
              photoURL: currentUser?.photoURL || '',
              bio: userMetadata?.bio || '',
              website: userMetadata?.website || '',
              username: userMetadata?.username || ''
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}


function NavButton({ active, icon, label, onClick, badge }: { active: boolean; icon: ReactNode; label: string, onClick: () => void, badge?: number }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "flex flex-col items-center justify-center transition-all px-4 py-2 gap-1 rounded-2xl relative",
        active ? "text-white" : "text-white/40 hover:text-white/60"
      )}
    >
      {badge !== undefined && (
        <div className="absolute top-2 right-4 w-4 h-4 bg-brand-primary rounded-full flex items-center justify-center text-[8px] font-black text-white neon-pink-glow z-20 border border-black">
          {badge > 9 ? '9+' : badge}
        </div>
      )}
      {active && (
        <motion.div 
          layoutId="nav-glow"
          className="absolute inset-0 bg-white/[0.05] rounded-2xl border border-white/20 neon-blue-glow z-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        />
      )}
      <div className="leading-none z-10">{icon}</div>
      <span className={cn(
        "text-[8px] uppercase font-black tracking-widest leading-none z-10",
        active ? "opacity-100" : "opacity-40"
      )}>{label}</span>
    </button>
  );
}

