import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { TopBar } from "@/components/TopBar";
import { useGetGameState, useClaimBingo } from "@workspace/api-client-react";
import { BingoCardGrid } from "@/components/BingoCardGrid";
import { DrawnBalls } from "@/components/DrawnBalls";
import { formatCurrency } from "@/lib/utils";
import { Trophy, Users, AlertCircle, Star } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export function LiveGame() {
  const [, setLocation] = useLocation();
  const { data: gameState, error } = useGetGameState({ query: { refetchInterval: 2000 } });
  const claimMutation = useClaimBingo();

  const [winnerCountdown, setWinnerCountdown] = useState<number | null>(null);
  const [claimError, setClaimError] = useState("");
  const [claimSuccess, setClaimSuccess] = useState("");

  // When game finishes, start 5-second countdown then return to Card Selection Room
  useEffect(() => {
    if (gameState?.status === "finished" && gameState.winner && winnerCountdown === null) {
      setWinnerCountdown(5);
      const interval = setInterval(() => {
        setWinnerCountdown((prev) => {
          if (prev !== null && prev <= 1) {
            clearInterval(interval);
            setLocation("/select-cards");
            return 0;
          }
          return prev !== null ? prev - 1 : 0;
        });
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [gameState?.status, gameState?.winner]);

  const handleClaimBingo = async (cardId: number) => {
    setClaimError("");
    setClaimSuccess("");
    try {
      const result = await claimMutation.mutateAsync({ data: { cardId } });
      if (result.valid) {
        setClaimSuccess(result.message || "Bingo confirmed!");
      } else {
        setClaimError(result.message || "No bingo yet.");
      }
    } catch (err: any) {
      setClaimError("Could not claim bingo. Try again.");
    }
  };

  if (error) {
    return (
      <div className="min-h-screen flex flex-col bg-background items-center justify-center p-6 text-center">
        <AlertCircle className="w-14 h-14 text-destructive mb-4" />
        <h2 className="text-2xl font-display font-bold mb-2">No Active Game</h2>
        <p className="text-muted-foreground mb-6">You're not currently in a game.</p>
        <button
          onClick={() => setLocation("/select-cards")}
          className="bg-primary text-primary-foreground font-bold px-8 py-3 rounded-xl hover:bg-primary/90 transition-all"
        >
          Join a Game
        </button>
      </div>
    );
  }

  const isFinished = gameState?.status === "finished";
  const isWaiting = gameState?.status === "waiting";
  const drawnNumbers = gameState?.drawnNumbers ?? [];

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <TopBar />

      {/* Sticky Game Stats Header */}
      <div className="sticky top-[0px] z-30 bg-card/95 backdrop-blur border-b border-border px-4 py-2.5 flex items-center justify-between text-sm">
        <div className="flex items-center gap-4">
          <div>
            <div className="text-[10px] text-muted-foreground uppercase tracking-wide">Prize Pool</div>
            <div className="font-display font-bold text-primary">{formatCurrency(gameState?.prizePool)}</div>
          </div>
          <div className="w-px h-8 bg-border" />
          <div>
            <div className="text-[10px] text-muted-foreground uppercase tracking-wide">Stake</div>
            <div className="font-bold">{formatCurrency(gameState?.stake)}</div>
          </div>
          <div className="w-px h-8 bg-border" />
          <div>
            <div className="text-[10px] text-muted-foreground uppercase tracking-wide">Drawn</div>
            <div className="font-bold">{drawnNumbers.length} / 75</div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 bg-secondary/10 text-secondary px-2.5 py-1 rounded-full border border-secondary/20 text-xs font-bold">
          <Users className="w-3.5 h-3.5" />
          {gameState?.playerCount ?? 0}
        </div>
      </div>

      {/* Drawn Balls */}
      <div className="sticky top-[56px] z-20">
        <DrawnBalls numbers={drawnNumbers} />
      </div>

      {/* Waiting State */}
      {isWaiting && (
        <div className="flex items-center justify-center py-6 px-4">
          <div className="bg-card border border-primary/20 rounded-xl px-4 py-3 flex items-center gap-3">
            <div className="w-2 h-2 bg-primary rounded-full animate-ping" />
            <span className="text-sm font-medium text-muted-foreground">Waiting for game to start...</span>
          </div>
        </div>
      )}

      {/* Claim result messages */}
      {claimError && (
        <div className="mx-4 mt-2 p-3 bg-destructive/10 border border-destructive/30 text-destructive rounded-xl text-sm text-center">
          {claimError}
        </div>
      )}
      {claimSuccess && (
        <div className="mx-4 mt-2 p-3 bg-primary/10 border border-primary/30 text-primary rounded-xl text-sm text-center font-bold">
          🎉 {claimSuccess}
        </div>
      )}

      {/* Cards */}
      <main className="flex-1 p-3 pb-20 max-w-lg mx-auto w-full">
        {!gameState?.myCards?.length ? (
          <div className="text-center text-muted-foreground py-12">
            <Star className="w-10 h-10 mx-auto mb-3 text-muted-foreground/40" />
            <p>Watching mode — no cards selected</p>
          </div>
        ) : (
          <div
            className={`w-full flex gap-3 ${
              gameState.myCards.length === 2 ? "flex-row justify-center" : "flex-col items-center"
            }`}
          >
            {gameState.myCards.map((card) => (
              <div key={card.cardId} className="flex flex-col items-center">
                <BingoCardGrid
                  card={card}
                  drawnNumbers={drawnNumbers}
                  compact={gameState.myCards!.length === 2}
                />

                {!isFinished && (
                  <button
                    onClick={() => handleClaimBingo(card.cardId)}
                    disabled={claimMutation.isPending}
                    className="mt-3 px-8 py-2.5 rounded-full font-display font-bold text-sm bg-gradient-to-r from-secondary to-accent text-white shadow-[0_0_15px_hsla(280,80%,60%,0.4)] hover:scale-105 active:scale-95 transition-all disabled:opacity-50"
                  >
                    🎯 BINGO!
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Winner Overlay */}
      <AnimatePresence>
        {isFinished && gameState?.winner && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center"
          >
            <motion.div
              initial={{ scale: 0.5, y: 60 }}
              animate={{ scale: 1, y: 0 }}
              transition={{ type: "spring", damping: 14, stiffness: 200 }}
              className="bg-card border-2 border-primary rounded-3xl p-8 max-w-sm w-full relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-primary via-secondary to-accent" />

              {/* Confetti-like dots */}
              {[...Array(8)].map((_, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, scale: 0 }}
                  animate={{ opacity: [0, 1, 0], scale: [0, 1.5, 0], x: Math.cos(i * 45 * Math.PI / 180) * 80, y: Math.sin(i * 45 * Math.PI / 180) * 80 }}
                  transition={{ duration: 1.2, delay: i * 0.05 }}
                  className="absolute top-1/4 left-1/2 w-3 h-3 rounded-full bg-primary"
                />
              ))}

              <div className="w-20 h-20 bg-primary/20 rounded-full flex items-center justify-center mx-auto mb-5 shadow-[0_0_30px_hsla(150,100%,50%,0.5)] relative z-10">
                <Trophy className="w-10 h-10 text-primary" />
              </div>
              <h2 className="text-3xl font-display font-black mb-1 text-white">🎉 BINGO!</h2>
              <p className="text-muted-foreground text-sm mb-5">We have a winner!</p>

              <div className="bg-background rounded-xl p-4 mb-5 border border-border space-y-3">
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-0.5">Winner</p>
                  <p className="font-bold text-lg text-primary">{gameState.winner.firstName}</p>
                </div>
                <div className="h-px bg-border" />
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-0.5">Card ID</p>
                  <p className="font-bold text-sm">Card #{gameState.winner.cardId}</p>
                </div>
                <div className="h-px bg-border" />
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-0.5">Prize</p>
                  <p className="font-display font-black text-3xl text-white">{formatCurrency(gameState.winner.prize)}</p>
                </div>
              </div>

              <div className="flex items-center justify-center gap-2">
                <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
              <p className="text-xs text-muted-foreground mt-2 animate-pulse">
                New round in {winnerCountdown}s...
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
