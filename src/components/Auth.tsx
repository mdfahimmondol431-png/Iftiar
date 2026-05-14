import { useState } from 'react';
import { motion } from 'motion/react';
import { LogIn, UserPlus, Fingerprint } from 'lucide-react';
import { loginWithGoogle } from '../lib/firebase';
import { cn } from '../lib/utils';

export default function Auth() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      await loginWithGoogle();
    } catch (err) {
      console.error(err);
      setError('Failed to login. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black flex flex-col items-center justify-center p-8 overflow-hidden">
      {/* Background Glow */}
      <div className="absolute top-1/4 -left-20 w-64 h-64 bg-brand-primary/20 rounded-full blur-[100px]" />
      <div className="absolute bottom-1/4 -right-20 w-64 h-64 bg-brand-secondary/20 rounded-full blur-[100px]" />

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm flex flex-col items-center gap-8 relative z-10"
      >
        <div className="flex flex-col items-center gap-4">
          <div className="w-20 h-20 bg-white rounded-[2rem] flex items-center justify-center shadow-2xl shadow-white/10 rotate-12">
            <h1 className="text-4xl font-black text-black tracking-tighter -rotate-12">I</h1>
          </div>
          <div className="text-center">
            <h2 className="text-3xl font-black tracking-tighter uppercase mb-2">Welcome to Iftiar</h2>
            <p className="text-white/40 font-medium tracking-wide text-sm">SECURE • LOCAL • SOCIAL</p>
          </div>
        </div>

        <div className="w-full flex flex-col gap-4 mt-8">
          <button 
            onClick={handleLogin}
            disabled={loading}
            className={cn(
              "w-full h-14 bg-white text-black rounded-2xl flex items-center justify-center gap-3 font-black uppercase tracking-widest transition-all active:scale-95 disabled:opacity-50",
              "hover:shadow-lg hover:shadow-white/5 active:bg-white/90"
            )}
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <Fingerprint size={20} />
                <span>Continue with Google</span>
              </>
            )}
          </button>

          <p className="text-[10px] text-white/30 text-center leading-relaxed px-4">
            By continuing, you agree to our Terms of Service and Privacy Policy. 
            All your interactions are encrypted and post-metadata is stored in our secure local nodes.
          </p>
        </div>

        {error && (
          <motion.p 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            className="text-brand-primary text-xs font-bold"
          >
            {error}
          </motion.p>
        )}
      </motion.div>

      {/* Decorative Footer */}
      <div className="absolute bottom-12 flex flex-col items-center gap-4 opacity-10">
        <div className="h-12 w-[1px] bg-white" />
        <span className="text-[8px] uppercase font-bold tracking-[0.4em]">Peer-to-Peer Social Protocol</span>
      </div>
    </div>
  );
}
