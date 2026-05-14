import { motion } from 'motion/react';

export function PostSkeleton() {
  return (
    <div className="h-full w-full snap-start relative bg-surface-dark flex items-center justify-center overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-b from-white/5 to-transparent animate-pulse" />
      
      <div className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between z-10 w-full">
        <div className="w-[70%] space-y-4">
          <div className="flex items-center gap-2">
            <div className="h-4 w-24 bg-white/10 rounded-full animate-pulse" />
            <div className="h-6 w-16 bg-white/5 rounded-full animate-pulse" />
          </div>
          <div className="space-y-2">
            <div className="h-3 w-full bg-white/5 rounded-full animate-pulse" />
            <div className="h-3 w-2/3 bg-white/5 rounded-full animate-pulse" />
          </div>
          <div className="h-3 w-32 bg-white/5 rounded-full animate-pulse" />
        </div>

        <div className="flex flex-col gap-5 items-center">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <div className="w-12 h-12 rounded-full bg-white/5 animate-pulse" />
              <div className="h-2 w-4 bg-white/5 rounded-full animate-pulse" />
            </div>
          ))}
          <div className="w-12 h-12 rounded-full bg-white/10 animate-pulse mt-2" />
        </div>
      </div>
    </div>
  );
}

export function GridSkeleton() {
  return (
    <div className="grid grid-cols-3 gap-1">
      {[...Array(9)].map((_, i) => (
        <div key={i} className="aspect-[3/4] bg-white/5 rounded-xl animate-pulse" />
      ))}
    </div>
  );
}
