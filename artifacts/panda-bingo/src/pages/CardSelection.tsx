import { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { TopBar } from "@/components/TopBar";
import {
  useGetCards,
  useSelectCards,
  useJoinGame,
  useGetGameState,
  useGetBalance,
} from "@workspace/api-client-react";
import { BingoCardGrid } from "@/components/BingoCardGrid";
import {
  Shuffle,
  CheckCircle2,
  Coins,
  Timer,
  Users,
  ChevronRight,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

type Step = "stake" | "cards" | "waiting";

export function CardSelection() {
  const [, setLocation] = useLocation();
  const [step, setStep] = useState<Step>("stake");
  const [selectedStake, setSelectedStake] = useState<10 | 20 | 30 | 50 | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [gameId, setGameId] = useState<number | null>(null);
  const [countdown, setCountdown] = useState<number>(40);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const countdownRef = useRef<NodeJS.Timeout | null>(null);

  const { data: balance } = useGetBalance();
  const { data: cards, isLoading: cardsLoading, refetch: refetchCards } = useGetCards({
    query: { enabled: step === "cards" },
  });
  const joinMutation = useJoinGame();
  const selectMutation = useSelectCards();
  const { data: gameState } = useGetGameState({
    query: {
      enabled: step === "waiting",
      refetchInterval: 2000,
    },
  });

  // Watch game state — when active, redirect to game
  useEffect(() => {
    if (step === "waiting" && gameState?.status === "active") {
      if (countdownRef.current) clearInterval(countdownRef.current);
      setLocation("/game");
    }
  }, [gameState?.status, step, setLocation]);

  // Countdown timer starts when we enter waiting step
  useEffect(() => {
    if (step !== "waiting") return;
    setCountdown(40);

    countdownRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(countdownRef.current!);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, [step]);

  // When countdown hits 0 and game is not active yet, stay waiting (backend triggers when ≥2 players)
  useEffect(() => {
    if (countdown === 0 && step === "waiting" && gameState?.status !== "active") {
      // Backend handles game start - keep polling
    }
  }, [countdown, step, gameState?.status]);

  const handleStakeSelect = async (stake: 10 | 20 | 30 | 50) => {
    const total = (balance?.totalBalance ?? 0);
    if (total < stake) {
      setErrorMsg("Insufficient balance. Please deposit first.");
      return;
    }
    setErrorMsg("");
    setSelectedStake(stake);
    try {
      const result = await joinMutation.mutateAsync({ data: { stake } });
      if (result.gameId) setGameId(result.gameId);
      await refetchCards();
      setStep("cards");
    } catch (err: any) {
      setErrorMsg(err?.data?.error || "Failed to join. Please try again.");
    }
  };

  const toggleCard = (id: number) => {
    if (selectedIds.includes(id)) {
      setSelectedIds((prev) => prev.filter((x) => x !== id));
    } else if (selectedIds.length < 2) {
      setSelectedIds((prev) => [...prev, id]);
    }
  };

  const autoPick = () => {
    if (!cards || cards.length === 0) return;
    const shuffled = [...cards].sort(() => 0.5 - Math.random());
    setSelectedIds(shuffled.slice(0, Math.min(2, shuffled.length)).map((c) => c.cardId));
  };

  const handleConfirmCards = async () => {
    if (selectedIds.length === 0) return;
    setErrorMsg("");
    try {
      await selectMutation.mutateAsync({ data: { cardIds: selectedIds } });
      setStep("waiting");
    } catch (err: any) {
      setErrorMsg(err?.data?.error || "Failed to confirm cards.");
    }
  };

  const totalCost = (selectedStake ?? 0) * selectedIds.length;

  const stakes: Array<10 | 20 | 30 | 50> = [10, 20, 30, 50];

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <TopBar />

      {/* Step indicator */}
      <div className="px-4 pt-4 pb-2 max-w-xl mx-auto w-full">
        <div className="flex items-center gap-2">
          {(["stake", "cards", "waiting"] as Step[]).map((s, i) => (
            <div key={s} className="flex items-center gap-2 flex-1">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-all ${
                  step === s
                    ? "border-primary bg-primary text-primary-foreground"
                    : i < ["stake", "cards", "waiting"].indexOf(step)
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                {i + 1}
              </div>
              {i < 2 && <div className={`flex-1 h-0.5 rounded ${i < ["stake", "cards", "waiting"].indexOf(step) ? "bg-primary/40" : "bg-border"}`} />}
            </div>
          ))}
        </div>
        <div className="flex justify-between mt-1">
          <span className="text-[10px] text-muted-foreground">Stake</span>
          <span className="text-[10px] text-muted-foreground">Cards</span>
          <span className="text-[10px] text-muted-foreground">Waiting</span>
        </div>
      </div>

      {/* Error */}
      {errorMsg && (
        <div className="mx-4 mb-2 p-3 bg-destructive/10 border border-destructive/30 text-destructive rounded-xl text-sm max-w-xl mx-auto w-full">
          {errorMsg}
        </div>
      )}

      <AnimatePresence mode="wait">
        {/* ── STEP 1: Stake Selection ── */}
        {step === "stake" && (
          <motion.main
            key="stake"
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            className="flex-1 p-4 max-w-xl mx-auto w-full flex flex-col"
          >
            <div className="mb-6">
              <h2 className="text-2xl font-display font-bold text-foreground">Select Stake</h2>
              <p className="text-muted-foreground text-sm">
                Balance: <span className="text-primary font-bold">{formatCurrency(balance?.totalBalance)}</span>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-6">
              {stakes.map((stake) => {
                const canAfford = (balance?.totalBalance ?? 0) >= stake;
                return (
                  <button
                    key={stake}
                    onClick={() => handleStakeSelect(stake)}
                    disabled={!canAfford || joinMutation.isPending}
                    className={`relative p-5 rounded-2xl border-2 transition-all flex flex-col items-center gap-2
                      ${!canAfford
                        ? "border-border/50 bg-card/50 opacity-50 cursor-not-allowed"
                        : "border-border bg-card hover:border-primary/60 hover:shadow-[0_0_15px_hsla(150,100%,50%,0.15)] active:scale-95"
                      }`}
                  >
                    <Coins className="w-8 h-8 text-primary" />
                    <span className="font-display font-black text-2xl">{stake}</span>
                    <span className="text-xs text-muted-foreground">ETB</span>
                    {!canAfford && (
                      <span className="text-[10px] text-destructive">Low balance</span>
                    )}
                  </button>
                );
              })}
            </div>

            {joinMutation.isPending && (
              <p className="text-center text-primary animate-pulse font-semibold">Joining game...</p>
            )}
          </motion.main>
        )}

        {/* ── STEP 2: Card Selection ── */}
        {step === "cards" && (
          <motion.main
            key="cards"
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            className="flex-1 p-4 max-w-xl mx-auto w-full flex flex-col pb-32"
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl font-display font-bold">Choose Your Cards</h2>
                <p className="text-muted-foreground text-xs">
                  Stake: <span className="text-primary font-bold">{selectedStake} ETB</span> · Select 1–2 cards
                </p>
              </div>
              <button
                onClick={autoPick}
                className="flex items-center gap-1.5 bg-secondary/10 text-secondary px-3 py-1.5 rounded-lg border border-secondary/30 hover:bg-secondary/20 transition-colors text-sm font-semibold"
              >
                <Shuffle className="w-4 h-4" /> Auto
              </button>
            </div>

            {cardsLoading ? (
              <div className="flex-1 flex items-center justify-center">
                <div className="w-10 h-10 rounded-full border-2 border-primary border-t-transparent animate-spin" />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {cards?.map((card) => {
                  const selected = selectedIds.includes(card.cardId);
                  return (
                    <div
                      key={card.cardId}
                      onClick={() => toggleCard(card.cardId)}
                      className={`relative cursor-pointer rounded-xl border-2 transition-all overflow-hidden
                        ${selected
                          ? "border-primary shadow-[0_0_12px_hsla(150,100%,50%,0.3)]"
                          : "border-border hover:border-primary/40"
                        }`}
                    >
                      <BingoCardGrid card={card} compact selected={selected} />
                      {selected && (
                        <div className="absolute top-1 right-1 w-5 h-5 bg-primary rounded-full flex items-center justify-center shadow-lg">
                          <CheckCircle2 className="w-3 h-3 text-primary-foreground" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </motion.main>
        )}

        {/* ── STEP 3: Waiting Room ── */}
        {step === "waiting" && (
          <motion.main
            key="waiting"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex-1 p-4 max-w-xl mx-auto w-full flex flex-col items-center justify-center py-10"
          >
            {/* Countdown Ring */}
            <div className="relative w-36 h-36 mb-8">
              <svg className="absolute inset-0 w-full h-full -rotate-90">
                <circle cx="72" cy="72" r="60" fill="none" stroke="hsl(var(--border))" strokeWidth="8" />
                <circle
                  cx="72" cy="72" r="60" fill="none"
                  stroke="hsl(var(--primary))" strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 60}`}
                  strokeDashoffset={`${2 * Math.PI * 60 * (1 - countdown / 40)}`}
                  className="transition-all duration-1000"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display font-black text-4xl text-primary">{countdown}</span>
                <span className="text-xs text-muted-foreground">seconds</span>
              </div>
            </div>

            <h3 className="text-2xl font-display font-bold text-white mb-2 text-center">
              {countdown > 0 ? "Waiting for players..." : "Starting soon..."}
            </h3>
            <p className="text-muted-foreground text-sm text-center mb-8">
              {countdown > 0
                ? "Game starts when timer ends (min. 2 players)"
                : "Waiting for enough players to join"}
            </p>

            {/* Info Box */}
            <div className="bg-card border border-border rounded-2xl p-4 w-full max-w-xs space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground text-sm">Your Stake</span>
                <span className="font-bold text-primary">{selectedStake} ETB</span>
              </div>
              <div className="h-px bg-border" />
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground text-sm">Cards Selected</span>
                <span className="font-bold">{selectedIds.length}</span>
              </div>
              <div className="h-px bg-border" />
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground text-sm">Total Cost</span>
                <span className="font-bold text-accent">{totalCost} ETB</span>
              </div>
              <div className="h-px bg-border" />
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground text-sm flex items-center gap-1.5">
                  <Users className="w-4 h-4" /> Players
                </span>
                <span className="font-bold">{gameState?.playerCount ?? "..."}</span>
              </div>
            </div>

            {/* Animated dots */}
            <div className="flex gap-2 mt-8">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="w-2.5 h-2.5 rounded-full bg-primary animate-bounce"
                  style={{ animationDelay: `${i * 0.2}s` }}
                />
              ))}
            </div>
          </motion.main>
        )}
      </AnimatePresence>

      {/* ── Sticky Confirm Bar (cards step) ── */}
      {step === "cards" && (
        <div className="fixed bottom-0 left-0 right-0 bg-card/95 backdrop-blur border-t border-border p-4 shadow-[0_-8px_24px_rgba(0,0,0,0.6)] z-40">
          <div className="max-w-xl mx-auto flex items-center gap-4">
            <div className="flex flex-col">
              <span className="text-[10px] text-muted-foreground uppercase">Total Cost</span>
              <span className="font-display font-bold text-xl text-primary">{totalCost} ETB</span>
            </div>
            <button
              onClick={handleConfirmCards}
              disabled={selectedIds.length === 0 || selectMutation.isPending}
              className={`flex-1 py-3.5 rounded-xl font-display font-bold text-lg flex items-center justify-center gap-2 transition-all
                ${selectedIds.length > 0
                  ? "bg-primary text-primary-foreground hover:bg-primary/90 shadow-[0_0_20px_hsla(150,100%,50%,0.4)]"
                  : "bg-muted text-muted-foreground cursor-not-allowed"
                }`}
            >
              {selectMutation.isPending ? (
                <span className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  Confirming...
                </span>
              ) : (
                <>
                  Confirm {selectedIds.length > 0 ? `${selectedIds.length} Card${selectedIds.length !== 1 ? "s" : ""}` : "Cards"}
                  <ChevronRight className="w-5 h-5" />
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
