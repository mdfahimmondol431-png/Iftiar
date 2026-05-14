import Dexie, { type Table } from 'dexie';

export interface Post {
  id?: number | string;
  type: 'video' | 'image';
  mediaUrl: string; // Cloud URL
  caption: string;
  filter: string;
  createdAt: number;
  likes: number;
  views: number;
  isVerified?: boolean;
  username: string;
  avatar: string;
  userId: string;
  blob?: Blob; // Optional local persistence
  sticker?: {
    type: 'poll' | 'quiz';
    question: string;
    options: string[];
    correctIndex: number | null;
  };
}

export class IftiarDatabase extends Dexie {
  posts!: Table<Post>;

  constructor() {
    super('IftiarDB');
    this.version(1).stores({
      posts: '++id, type, createdAt, username'
    });
  }
}

export const db = new IftiarDatabase();
