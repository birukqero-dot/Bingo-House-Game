import { Link } from "wouter";
import { TopBar } from "@/components/TopBar";
import { useGetMe } from "@workspace/api-client-react";
import { PlayCircle, Wallet, History, Users, ShieldAlert, Sparkles } from "lucide-react";
import { motion } from "framer-motion";

export function Home() {
  const { data: user } = useGetMe();

  return (
    <div className="min-h-screen flex flex-col pb-24">
      <TopBar />
      
      <main className="flex-1 p-4 max-w-md mx-auto w-full">
        {/* Hero Section */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative rounded-3xl overflow-hidden mb-8 aspect-[4/3] flex items-end p-6 border border-border shadow-2xl"
        >
          <img 
            src={`${import.meta.env.BASE_URL}images/bingo-bg.png`} 
            alt="Background" 
            className="absolute inset-0 w-full h-full object-cover opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/80 to-transparent" />
          
          <div className="relative z-10 w-full">
            <div className="inline-flex items-center gap-2 bg-primary/20 text-primary border border-primary/30 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-4">
              <Sparkles className="w-3 h-3" /> Live Now
            </div>
            <h2 className="font-display font-black text-4xl leading-none mb-2">WIN REAL CASH</h2>
            <p className="text-muted-foreground mb-6 text-sm">Join the multiplayer lobby and play for the jackpot!</p>
            
            <Link href="/select-cards" className="block w-full">
              <button className="w-full py-4 rounded-xl bg-primary text-primary-foreground font-display font-bold text-lg flex items-center justify-center gap-2 hover:bg-primary/90 transition-all active:scale-95 shadow-[0_0_20px_hsla(150,100%,50%,0.4)]">
                <PlayCircle className="w-6 h-6" />
                START PLAYING
              </button>
            </Link>
          </div>
        </motion.div>

        {/* Menu Grid */}
        <div className="grid grid-cols-2 gap-3">
          <Link href="/wallet">
            <div className="bg-card hover:bg-card/80 border border-border p-4 rounded-2xl flex flex-col items-center gap-3 transition-all active:scale-95 text-center h-full">
              <div className="w-12 h-12 rounded-full bg-secondary/10 text-secondary flex items-center justify-center">
                <Wallet className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-sm">Wallet</h3>
                <p className="text-[10px] text-muted-foreground">Deposit & Withdraw</p>
              </div>
            </div>
          </Link>

          <Link href="/history">
            <div className="bg-card hover:bg-card/80 border border-border p-4 rounded-2xl flex flex-col items-center gap-3 transition-all active:scale-95 text-center h-full">
              <div className="w-12 h-12 rounded-full bg-accent/10 text-accent flex items-center justify-center">
                <History className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-sm">History</h3>
                <p className="text-[10px] text-muted-foreground">Recent games & tx</p>
              </div>
            </div>
          </Link>

          <Link href="/referral">
            <div className="bg-card hover:bg-card/80 border border-border p-4 rounded-2xl flex flex-col items-center gap-3 transition-all active:scale-95 text-center h-full">
              <div className="w-12 h-12 rounded-full bg-blue-500/10 text-blue-400 flex items-center justify-center">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-sm">Invite Friends</h3>
                <p className="text-[10px] text-muted-foreground">Earn 2 ETB bonus</p>
              </div>
            </div>
          </Link>

          {user?.isAdmin && (
            <Link href="/admin">
              <div className="bg-destructive/10 hover:bg-destructive/20 border border-destructive/30 p-4 rounded-2xl flex flex-col items-center gap-3 transition-all active:scale-95 text-center h-full">
                <div className="w-12 h-12 rounded-full bg-destructive/20 text-destructive flex items-center justify-center">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-destructive-foreground">Admin Panel</h3>
                  <p className="text-[10px] text-destructive-foreground/70">Manage everything</p>
                </div>
              </div>
            </Link>
          )}
        </div>
      </main>
    </div>
  );
}
