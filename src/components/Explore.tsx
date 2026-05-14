import { useState, useEffect } from 'react';
import { Search, TrendingUp, Users, Play, Image as ImageIcon, Heart, BadgeCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { collection, query, orderBy, limit, onSnapshot, where, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestore-utils';
import { cn } from '../lib/utils';
import { GridSkeleton } from './Skeletons';

interface UserData {
  uid: string;
  displayName: string;
  username: string;
  photoURL: string;
  isVerified?: boolean;
}

interface PostData {
  id: string;
  type: 'video' | 'image';
  mediaUrl: string;
  likes: number;
  views: number;
  tags?: string[];
  isVerified?: boolean;
  userId: string;
  username: string;
  createdAt: number;
}

interface TagTrend {
  name: string;
  count: number;
  views: number;
  posts: PostData[];
}

export default function ExploreView() {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserData[]>([]);
  const [trendingTags, setTrendingTags] = useState<TagTrend[]>([]);
  const [explorePosts, setExplorePosts] = useState<PostData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    // Fetch all recent posts to calculate trending tags and show in grid
    const qPosts = query(
      collection(db, 'posts'),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    
    const unsubscribe = onSnapshot(qPosts, (snapshot) => {
      const posts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as PostData));
      setExplorePosts(posts);
      
      // Calculate Trending Tags
      const tagMap: Record<string, TagTrend> = {};
      posts.forEach(post => {
        if (post.tags) {
          post.tags.forEach(tag => {
            if (!tagMap[tag]) {
              tagMap[tag] = { name: tag, count: 0, views: 0, posts: [] };
            }
            tagMap[tag].count += 1;
            tagMap[tag].views += (post.views || 0);
            tagMap[tag].posts.push(post);
          });
        }
      });
      
      const sortedTags = Object.values(tagMap)
        .sort((a, b) => b.count - a.count || b.views - a.views)
        .slice(0, 8);
      
      setTrendingTags(sortedTags);
      setLoading(false);
    }, (err) => handleFirestoreError(err, OperationType.GET, 'posts'));

    return () => unsubscribe();
  }, []);

  // Search logic
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    const delayDebounceFn = setTimeout(async () => {
      setSearching(true);
      try {
        // Simple search: case-sensitive prefix match or just fetch all and filter
        // Firestore prefix search: query(..., where('displayName', '>=', search), where('displayName', '<=', search + '\uf8ff'))
        const usersRef = collection(db, 'users');
        const q = query(
          usersRef,
          where('username', '>=', searchQuery.toLowerCase()),
          where('username', '<=', searchQuery.toLowerCase() + '\uf8ff'),
          limit(10)
        );
        const snapshot = await getDocs(q);
        const results = snapshot.docs.map(doc => doc.data() as UserData);
        setSearchResults(results);
      } catch (err) {
        console.error('Search failed:', err);
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto no-scrollbar pb-20">
      {/* Search Header */}
      <div className="sticky top-0 bg-bg-dark/80 backdrop-blur-xl z-30 p-4 border-b border-white/5 space-y-4">
        <div className="relative group">
          <div className="absolute inset-0 bg-brand-primary/5 blur-xl group-focus-within:bg-brand-primary/10 transition-all rounded-full" />
          <div className="relative glass-2 rounded-2xl flex items-center px-4 py-3 gap-3 border-white/5 focus-within:border-brand-primary/30 transition-all">
            <Search className="text-white/40" size={18} />
            <input 
              type="text" 
              placeholder="Search creators or tags..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-transparent border-none outline-none text-white w-full text-sm font-medium placeholder:text-white/20"
            />
            {searching && <div className="w-4 h-4 border-2 border-brand-primary border-t-transparent rounded-full animate-spin" />}
          </div>
        </div>

        {/* Search Results Dropdown */}
        <AnimatePresence>
          {searchQuery.trim() && (
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="absolute left-4 right-4 top-20 glass-card p-2 z-40 border-white/10"
            >
              {searchResults.length > 0 ? (
                searchResults.map(user => (
                  <div key={user.uid} className="flex items-center gap-3 p-3 hover:bg-white/5 rounded-xl cursor-pointer transition-colors group">
                    <div className="w-10 h-10 rounded-full border border-white/10 overflow-hidden glass-2">
                       {user.photoURL && <img src={user.photoURL} className="w-full h-full object-cover" alt="" />}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <div className="text-sm font-bold text-white group-hover:text-brand-primary transition-colors">{user.displayName || user.username}</div>
                        {user.isVerified && <BadgeCheck size={14} className="text-blue-400 fill-white" />}
                      </div>
                      <div className="text-[10px] text-white/40 font-mono uppercase tracking-widest">@{user.username}</div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-4 text-center text-xs text-white/40 font-medium">No nodes matching "{searchQuery}"</div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="p-4 space-y-8">
        {/* Trending Tags Section */}
        {trendingTags.length > 0 && !searchQuery && (
          <section className="space-y-4">
            <div className="flex items-center justify-between px-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="text-brand-primary" size={16} />
                <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-white/60">Flash Protocol Tags</h3>
              </div>
            </div>
            
            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
              {trendingTags.map((tag, idx) => (
                <motion.div 
                  key={tag.name}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  className="shrink-0 glass-2 border-white/5 rounded-2xl p-4 min-w-[140px] group cursor-pointer hover:border-brand-primary/30 transition-all"
                >
                  <div className="text-brand-primary font-black text-sm mb-1 group-hover:scale-105 transition-transform">{tag.name}</div>
                  <div className="flex justify-between items-end">
                    <div className="text-[8px] font-black text-white/30 uppercase tracking-widest">{tag.count} Post-Logs</div>
                    <div className="text-[10px] font-mono text-white/60">{tag.views.toLocaleString()}V</div>
                  </div>
                </motion.div>
              ))}
            </div>
          </section>
        )}

        {/* Explore Masonry Grid */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 px-2">
            <Users className="text-brand-secondary" size={16} />
            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-white/60">Global Mesh Feed</h3>
          </div>

          {loading ? (
            <GridSkeleton />
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {explorePosts.map((post, idx) => {
                // Determine layout spans for masonry effect
                // Pattern: every 7th item is large, 
                const isLarge = idx % 7 === 0;
                
                return (
                  <motion.div 
                    key={post.id}
                    initial={{ opacity: 0, scale: 0.95 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    className={cn(
                      "relative overflow-hidden rounded-2xl glass-2 border-white/5 cursor-pointer group",
                      isLarge ? "col-span-2 row-span-2 aspect-square" : "aspect-[3/4]"
                    )}
                  >
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity z-10 flex flex-col items-center justify-center gap-2">
                      <div className="flex items-center gap-1.5 translate-y-2 group-hover:translate-y-0 transition-transform">
                        <Heart fill="white" size={14} />
                        <span className="text-xs font-black text-white">{post.likes}</span>
                      </div>
                      <div className="text-[8px] font-black text-white/60 uppercase tracking-widest opacity-0 group-hover:opacity-100 transition-opacity">
                        {post.views} Views
                      </div>
                    </div>
                    
                    {post.type === 'image' ? (
                      <img src={post.mediaUrl} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" alt="" loading="lazy" />
                    ) : (
                      <>
                        <video src={post.mediaUrl} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" muted loop playsInline onMouseEnter={(e) => e.currentTarget.play()} onMouseLeave={(e) => {e.currentTarget.pause(); e.currentTarget.currentTime = 0;}} />
                        <div className="absolute top-4 right-4 z-20 p-1.5 glass-2 rounded-lg group-hover:bg-brand-primary transition-colors">
                          <Play fill="white" size={10} className="text-white" />
                        </div>
                      </>
                    )}
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
