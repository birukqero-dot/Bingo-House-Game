import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { TopBar } from "@/components/TopBar";
import { useGetGameState, useClaimBingo } from "@workspace/api-client-react";
import { BingoCardGrid } from "@/components/BingoCardGrid";
import { DrawnBalls } from "@/components/DrawnBalls";
import { formatCurrency } from "@/lib/utils";
import { Trophy, Users, AlertCircle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export function LiveGame() {
  const [, setLocation] = useLocation();
  const { data: gameState, error } = useGetGameState({ query: { refetchInterval: 2000 } });
  const claimMutation = useClaimBingo();

  const [winnerCountdown, setWinnerCountdown] = useState<number | null>(null);

  useEffect(() => {
    if (gameState?.status === 'finished' && gameState.winner) {
      setWinnerCountdown(5);
      const interval = setInterval(() => {
        setWinnerCountdown(prev => {
          if (prev && prev <= 1) {
            clearInterval(interval);
            setLocation("/lobby");
            return 0;
          }
          return prev ? prev - 1 : 0;
        });
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [gameState?.status, gameState?.winner, setLocation]);

  if (error) {
    return (
      <div className="min-h-screen flex flex-col bg-background items-center justify-center p-4 text-center">
        <AlertCircle className="w-12 h-12 text-destructive mb-4" />
        <h2 className="text-xl font-bold mb-2">Game Not Found</h2>
        <button onClick={() => setLocation("/lobby")} className="text-primary hover:underline">Return to Lobby</button>
      </div>
    );
  }

  const isFinished = gameState?.status === 'finished';

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <TopBar />
      
      {/* Game Header Stats */}
      <div className="bg-card border-b border-border px-4 py-3 flex items-center justify-between text-sm sticky top-[73px] z-30">
        <div className="flex items-center gap-4">
          <div className="flex flex-col">
            <span className="text-muted-foreground text-[10px] uppercase">Prize Pool</span>
            <span className="font-bold text-primary">{formatCurrency(gameState?.prizePool)}</span>
          </div>
          <div className="flex flex-col">
            <span className="text-muted-foreground text-[10px] uppercase">Stake</span>
            <span className="font-bold text-white">{formatCurrency(gameState?.stake)}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 bg-secondary/10 text-secondary px-2.5 py-1 rounded-md border border-secondary/20">
          <Users className="w-4 h-4" />
          <span className="font-bold">{gameState?.playerCount || 0}</span>
        </div>
      </div>

      {/* Drawn Numbers Bar */}
      <div className="sticky top-[125px] z-30 shadow-md">
        <DrawnBalls numbers={gameState?.drawnNumbers || []} />
      </div>

      {/* Main Content - Cards */}
      <main className="flex-1 p-4 pb-28 max-w-xl mx-auto w-full flex flex-col items-center gap-6 overflow-y-auto">
        {gameState?.myCards?.length === 0 ? (
          <div className="text-center text-muted-foreground my-12">
            No cards selected. Watching mode.
          </div>
        ) : (
          <div className={`w-full flex ${gameState?.myCards?.length === 2 ? 'flex-row justify-center gap-2' : 'flex-col items-center gap-4'}`}>
            {gameState?.myCards?.map(card => (
              <div key={card.cardId} className="flex flex-col items-center">
                <BingoCardGrid 
                  card={card} 
                  drawnNumbers={gameState.drawnNumbers} 
                  compact={gameState.myCards!.length === 2} 
                />
                
                {!isFinished && (
                  <button
                    onClick={() => claimMutation.mutate({ data: { cardId: card.cardId } })}
                    disabled={claimMutation.isPending}
                    className="mt-4 px-6 py-2 rounded-full font-display font-bold text-sm bg-gradient-to-r from-secondary to-accent text-white shadow-[0_0_15px_hsla(280,100%,60%,0.4)] hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:hover:scale-100"
                  >
                    BINGO!
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Winner Overlay Overlay */}
      <AnimatePresence>
        {isFinished && gameState?.winner && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center"
          >
            <motion.div
              initial={{ scale: 0.5, y: 50 }}
              animate={{ scale: 1, y: 0 }}
              transition={{ type: "spring", damping: 15 }}
              className="bg-card border-2 border-primary rounded-3xl p-8 max-w-sm w-full relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-primary to-secondary" />
              <div className="w-20 h-20 bg-primary/20 rounded-full flex items-center justify-center mx-auto mb-6 shadow-[0_0_30px_hsla(150,100%,50%,0.5)]">
                <Trophy className="w-10 h-10 text-primary" />
              </div>
              <h2 className="text-3xl font-display font-black mb-2 text-white">BINGO!</h2>
              <p className="text-muted-foreground mb-6">We have a winner!</p>
              
              <div className="bg-background rounded-xl p-4 mb-6 border border-border">
                <p className="text-sm text-muted-foreground mb-1">Winner</p>
                <p className="font-bold text-lg text-primary">{gameState.winner.firstName}</p>
                <div className="h-px bg-border my-2" />
                <p className="text-sm text-muted-foreground mb-1">Prize</p>
                <p className="font-bold text-2xl text-white">{formatCurrency(gameState.winner.prize)}</p>
              </div>

              <p className="text-sm text-muted-foreground animate-pulse">
                Returning to lobby in {winnerCountdown}...
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
