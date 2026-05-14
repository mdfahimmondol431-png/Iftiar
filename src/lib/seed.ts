import { db, auth } from './firebase';
import { collection, addDoc, getDocs, query, limit } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from './firestore-utils';

const SAMPLE_POSTS = [
  {
    username: 'travel_vogue',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=travel',
    type: 'video',
    mediaUrl: 'https://assets.mixkit.co/videos/preview/mixkit-girl-in-neon-sign-1232-large.mp4',
    caption: 'Neon nights in Tokyo 🌃 #cyberpunk #travel #vibes',
    filter: 'none',
    likes: 1240,
    createdAt: Date.now() - 100000,
  },
  {
    username: 'nature_go',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=nature',
    type: 'image',
    mediaUrl: 'https://images.unsplash.com/photo-1493246507139-91e8bef99c02?auto=format&fit=crop&q=80&w=1000',
    caption: 'Breath-taking morning views. Mother Nature is the best artist. 🏔️✨',
    filter: 'brightness(110%) saturate(120%)',
    likes: 856,
    createdAt: Date.now() - 200000,
  },
  {
    username: 'urban_fit',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=fitness',
    type: 'video',
    mediaUrl: 'https://assets.mixkit.co/videos/preview/mixkit-woman-running-on-the-beach-1228-large.mp4',
    caption: 'Early morning runs are therapy. 🏃‍♀️🌊 #fitness #morningmotivation',
    filter: 'sepia(20%)',
    likes: 2100,
    createdAt: Date.now() - 300000,
  },
  {
    username: 'fashion_icon',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=fashion',
    type: 'image',
    mediaUrl: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=80&w=1000',
    caption: 'Summer collection is finally here! Which one is your favorite? 👗🔥',
    filter: 'none',
    likes: 432,
    createdAt: Date.now() - 400000,
  }
];

export async function seedPostsIfEmpty() {
  if (!auth.currentUser) return;

  const path = 'posts';
  try {
    const postsRef = collection(db, path);
    const q = query(postsRef, limit(1));
    const snapshot = await getDocs(q);

    if (snapshot.empty) {
      console.log('Seeding initial posts...');
      for (const post of SAMPLE_POSTS) {
        await addDoc(postsRef, {
          ...post,
          userId: auth.currentUser.uid
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
