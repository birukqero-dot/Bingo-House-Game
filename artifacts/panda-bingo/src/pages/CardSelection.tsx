import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { TopBar } from "@/components/TopBar";
import {
  useGetCards,
  useSelectCards,
  useJoinGame,
  useGetGameState,
  useGetBalance,
  useGetLobby,
  usePreviewCard,
} from "@workspace/api-client-react";
import {
  CheckCircle2, Coins, Users, Clock, Lock, ChevronRight, AlertCircle,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

type Step = "stake" | "cards" | "waiting" | "blocked";

export function CardSelection() {
  const [, setLocation] = useLocation();
  const [step, setStep] = useState<Step>("stake");
  const [selectedStake, setSelectedStake] = useState<10 | 20 | 30 | 50 | null>(null);
  const [pickedNumber, setPickedNumber] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [pollStake, setPollStake] = useState<number | null>(null);

  const { data: balance } = useGetBalance();
  const { data: cardPool, isLoading: cardsLoading, refetch: refetchCards } = useGetCards({
    query: { enabled: step === "cards", refetchInterval: step === "cards" ? 2000 : false },
  });
  const joinMutation = useJoinGame();
  const selectMutation = useSelectCards();
  const { data: gameState } = useGetGameState({
    query: { enabled: step === "waiting", refetchInterval: 1500 },
  });
  // Poll the lobby for the picked stake while user is in "blocked" mode (waiting for round to end)
  const { data: lobbyState } = useGetLobby(
    pollStake ? { stake: pollStake } : undefined,
    { query: { enabled: step === "blocked", refetchInterval: 3000 } }
  );

  // When game becomes active → go to live game
  useEffect(() => {
    if (step === "waiting" && gameState?.status === "active") {
      setLocation("/game");
    }
  }, [gameState?.status, step, setLocation]);

  // When blocked, poll the lobby — once gameInProgress=false, jump back to stake selection so they can re-pick
  useEffect(() => {
    if (step === "blocked" && lobbyState && !lobbyState.gameInProgress) {
      setErrorMsg("");
      setStep("stake");
      setPickedNumber(null);
      setSelectedStake(null);
      setPollStake(null);
    }
  }, [step, lobbyState]);

  const handleStakeSelect = async (stake: 10 | 20 | 30 | 50) => {
    const total = balance?.totalBalance ?? 0;
    if (total < stake) {
      setErrorMsg("Insufficient balance. Please deposit first.");
      return;
    }
    setErrorMsg("");
    setSelectedStake(stake);
    try {
      const result = await joinMutation.mutateAsync({ data: { stake } });
      if (result.status === "in_progress") {
        // A round is already running for this stake — show the late-entry block screen
        setPollStake(stake);
        setStep("blocked");
        return;
      }
      await refetchCards();
      setPickedNumber(null);
      setStep("cards");
    } catch (err: any) {
      setErrorMsg(err?.data?.error || "Failed to join. Please try again.");
    }
  };

  const handlePick = (n: number) => setPickedNumber(n);

  const handleConfirm = async () => {
    if (!pickedNumber) return;
    setErrorMsg("");
    try {
      await selectMutation.mutateAsync({ data: { cardNumber: pickedNumber } });
      setStep("waiting");
    } catch (err: any) {
      setErrorMsg(err?.data?.error || "Card unavailable. Try another.");
      refetchCards();
    }
  };

  const stakes: Array<10 | 20 | 30 | 50> = [10, 20, 30, 50];

  // Picked card's grid (for preview when claimed in cards step)
  const myClaimedEntry = cardPool?.find(c => c.isMine);

  // Live preview of the deterministic 5x5 grid for the currently picked card slot.
  // The same seed → same grid → identical to whatever gets persisted on claim.
  const { data: previewData } = usePreviewCard(
    pickedNumber ? { cardNumber: pickedNumber } : ({} as any),
    { query: { enabled: !!pickedNumber && !myClaimedEntry } }
  );

  // Choose which grid to show: live preview before claim, the persisted grid after claim.
  const previewCardNumber = myClaimedEntry?.cardNumber ?? pickedNumber;
  const previewNumbers = (myClaimedEntry?.numbers as (number | null)[][] | null | undefined)
    ?? (previewData?.numbers as (number | null)[][] | undefined)
    ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <TopBar />

      {/* Step indicator */}
      <div className="px-4 pt-4 pb-2 max-w-xl mx-auto w-full">
        <div className="flex items-center gap-2">
          {(["stake", "cards", "waiting"] as Step[]).map((s, i) => {
            const order = ["stake", "cards", "waiting"];
            const idx = order.indexOf(step === "blocked" ? "stake" : step);
            return (
              <div key={s} className="flex items-center gap-2 flex-1">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-all ${
                    step === s
                      ? "border-primary bg-primary text-primary-foreground"
                      : i < idx
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  {i + 1}
                </div>
                {i < 2 && <div className={`flex-1 h-0.5 rounded ${i < idx ? "bg-primary/40" : "bg-border"}`} />}
              </div>
            );
          })}
        </div>
        <div className="flex justify-between mt-1">
          <span className="text-[10px] text-muted-foreground">Stake</span>
          <span className="text-[10px] text-muted-foreground">Pick Card</span>
          <span className="text-[10px] text-muted-foreground">Waiting</span>
        </div>
      </div>

      {errorMsg && (
        <div className="mx-4 mb-2 p-3 bg-destructive/10 border border-destructive/30 text-destructive rounded-xl text-sm max-w-xl mx-auto w-full flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMsg}</span>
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
                    {!canAfford && <span className="text-[10px] text-destructive">Low balance</span>}
                  </button>
                );
              })}
            </div>

            {joinMutation.isPending && (
              <p className="text-center text-primary animate-pulse font-semibold">Joining lobby...</p>
            )}
          </motion.main>
        )}

        {/* ── STEP 2: 400-Card Grid Picker ── */}
        {step === "cards" && (
          <motion.main
            key="cards"
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            className="flex-1 p-4 max-w-xl mx-auto w-full flex flex-col pb-32"
          >
            <div className="mb-3">
              <h2 className="text-xl font-display font-bold">Pick a Card (1–400)</h2>
              <p className="text-muted-foreground text-xs">
                Stake: <span className="text-primary font-bold">{selectedStake} ETB</span> · Tap any open number to claim it
              </p>
            </div>

            {/* Legend */}
            <div className="flex gap-3 text-[10px] text-muted-foreground mb-3 flex-wrap">
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded bg-card border border-border" /> Available
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded bg-muted border border-border opacity-60" /> Taken
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded bg-primary" /> Selected
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded bg-secondary" /> Yours
              </div>
            </div>

            {cardsLoading || !cardPool ? (
              <div className="flex-1 flex items-center justify-center">
                <div className="w-10 h-10 rounded-full border-2 border-primary border-t-transparent animate-spin" />
              </div>
            ) : (
              <div className="grid grid-cols-10 gap-1.5">
                {cardPool.map((entry) => {
                  const isPicked = pickedNumber === entry.cardNumber;
                  const isMine = entry.isMine;
                  const taken = !entry.available && !isMine;
                  return (
                    <button
                      key={entry.cardNumber}
                      onClick={() => entry.available && handlePick(entry.cardNumber)}
                      disabled={!entry.available || !!myClaimedEntry}
                      className={`aspect-square rounded text-[11px] font-bold flex items-center justify-center transition-all
                        ${isMine
                          ? "bg-secondary text-secondary-foreground shadow-[0_0_8px_hsla(280,90%,60%,0.6)] ring-2 ring-secondary"
                          : isPicked
                          ? "bg-primary text-primary-foreground shadow-[0_0_8px_hsla(150,100%,50%,0.6)] ring-2 ring-primary"
                          : taken
                          ? "bg-muted/40 text-muted-foreground/60 cursor-not-allowed line-through"
                          : "bg-card border border-border hover:border-primary/60 hover:bg-primary/10"}`}
                      title={entry.claimedBy ? `Taken by ${entry.claimedBy.firstName}` : `Card #${entry.cardNumber}`}
                    >
                      {entry.cardNumber}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Card preview — live as soon as the player taps a number, persisted after claim */}
            {previewCardNumber && previewNumbers && (
              <div className={`mt-6 bg-card border rounded-2xl p-4 ${myClaimedEntry ? "border-secondary/40" : "border-primary/40"}`}>
                <p className="text-xs text-muted-foreground mb-2 flex items-center gap-1.5">
                  <CheckCircle2 className={`w-3.5 h-3.5 ${myClaimedEntry ? "text-secondary" : "text-primary"}`} />
                  {myClaimedEntry ? `Your card #${previewCardNumber}` : `Preview: card #${previewCardNumber}`}
                </p>
                <div className="grid grid-cols-5 gap-1">
                  {(["B", "I", "N", "G", "O"] as const).map(l => (
                    <div key={l} className="text-center font-display font-bold text-primary text-sm">{l}</div>
                  ))}
                  {previewNumbers.flatMap((row: any[], r: number) =>
                    row.map((n, c) => (
                      <div key={`${r}-${c}`} className={`aspect-square rounded text-xs font-bold flex items-center justify-center
                        ${n === null ? "bg-primary/20 text-primary" : "bg-background border border-border"}`}>
                        {n ?? "★"}
                      </div>
                    ))
                  )}
                </div>
                {myClaimedEntry && (
                  <button
                    onClick={() => setStep("waiting")}
                    className="w-full mt-3 bg-primary text-primary-foreground py-2.5 rounded-lg font-bold text-sm flex items-center justify-center gap-1.5"
                  >
                    Continue to Waiting Room <ChevronRight className="w-4 h-4" />
                  </button>
                )}
                {!myClaimedEntry && (
                  <p className="text-[10px] text-muted-foreground mt-2 text-center">
                    This is the exact card you'll play with once you claim it.
                  </p>
                )}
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
            <div className="relative w-36 h-36 mb-8">
              <svg className="absolute inset-0 w-full h-full -rotate-90">
                <circle cx="72" cy="72" r="60" fill="none" stroke="hsl(var(--border))" strokeWidth="8" />
                <circle
                  cx="72" cy="72" r="60" fill="none"
                  stroke="hsl(var(--primary))" strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 60}`}
                  strokeDashoffset={`${2 * Math.PI * 60 * (1 - (gameState?.countdown ?? 40) / 40)}`}
                  className="transition-all duration-1000"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display font-black text-4xl text-primary">
                  {gameState?.countdown ?? 40}
                </span>
                <span className="text-xs text-muted-foreground">seconds</span>
              </div>
            </div>

            <h3 className="text-2xl font-display font-bold text-white mb-2 text-center">
              {(gameState?.playerCount ?? 0) >= 2 ? "Starting soon..." : "Waiting for second player..."}
            </h3>
            <p className="text-muted-foreground text-sm text-center mb-8">
              Game starts when timer ends and at least 2 players have joined.
            </p>

            <div className="bg-card border border-border rounded-2xl p-4 w-full max-w-xs space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground text-sm">Your Stake</span>
                <span className="font-bold text-primary">{selectedStake} ETB</span>
              </div>
              <div className="h-px bg-border" />
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground text-sm flex items-center gap-1.5">
                  <Users className="w-4 h-4" /> Players
                </span>
                <span className="font-bold">{gameState?.playerCount ?? "..."}</span>
              </div>
              <div className="h-px bg-border" />
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground text-sm">Prize Pool</span>
                <span className="font-bold text-accent">{formatCurrency(gameState?.prizePool ?? 0)}</span>
              </div>
            </div>

            {/* Same card grid carries through into the waiting room */}
            {previewCardNumber && previewNumbers && (
              <div className="mt-6 bg-card border border-secondary/40 rounded-2xl p-4 w-full max-w-xs">
                <p className="text-xs text-muted-foreground mb-2 flex items-center gap-1.5 justify-center">
                  <CheckCircle2 className="w-3.5 h-3.5 text-secondary" />
                  Your card #{previewCardNumber}
                </p>
                <div className="grid grid-cols-5 gap-1">
                  {(["B", "I", "N", "G", "O"] as const).map(l => (
                    <div key={l} className="text-center font-display font-bold text-primary text-sm">{l}</div>
                  ))}
                  {previewNumbers.flatMap((row: any[], r: number) =>
                    row.map((n, c) => (
                      <div key={`${r}-${c}`} className={`aspect-square rounded text-xs font-bold flex items-center justify-center
                        ${n === null ? "bg-primary/20 text-primary" : "bg-background border border-border"}`}>
                        {n ?? "★"}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            <div className="flex gap-2 mt-6">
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

        {/* ── BLOCKED: Game in progress ── */}
        {step === "blocked" && (
          <motion.main
            key="blocked"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex-1 p-6 max-w-xl mx-auto w-full flex flex-col items-center justify-center py-16"
          >
            <div className="w-20 h-20 rounded-full bg-accent/15 flex items-center justify-center mb-6 ring-2 ring-accent/30">
              <Lock className="w-9 h-9 text-accent" />
            </div>
            <h3 className="text-2xl font-display font-bold text-white mb-3 text-center">
              Game in Progress
            </h3>
            <p className="text-muted-foreground text-sm text-center mb-6 max-w-xs">
              A {selectedStake} ETB round has already started. Waiting for the next round to open...
            </p>

            <div className="flex items-center gap-2 text-primary">
              <Clock className="w-4 h-4 animate-pulse" />
              <span className="text-sm font-semibold">Checking every few seconds</span>
            </div>

            <div className="flex gap-2 mt-8">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="w-2.5 h-2.5 rounded-full bg-accent animate-bounce"
                  style={{ animationDelay: `${i * 0.2}s` }}
                />
              ))}
            </div>

            <button
              onClick={() => {
                setStep("stake");
                setPollStake(null);
                setSelectedStake(null);
              }}
              className="mt-10 text-xs text-muted-foreground hover:text-foreground underline"
            >
              ← Pick a different stake
            </button>
          </motion.main>
        )}
      </AnimatePresence>

      {/* Sticky confirm bar (cards step, only before claim) */}
      {step === "cards" && !myClaimedEntry && (
        <div className="fixed bottom-0 left-0 right-0 bg-card/95 backdrop-blur border-t border-border p-4 shadow-[0_-8px_24px_rgba(0,0,0,0.6)] z-40">
          <div className="max-w-xl mx-auto flex items-center gap-4">
            <div className="flex flex-col">
              <span className="text-[10px] text-muted-foreground uppercase">Stake Cost</span>
              <span className="font-display font-bold text-xl text-primary">
                {pickedNumber ? `${selectedStake} ETB` : "—"}
              </span>
            </div>
            <button
              onClick={handleConfirm}
              disabled={!pickedNumber || selectMutation.isPending}
              className={`flex-1 py-3.5 rounded-xl font-display font-bold text-lg flex items-center justify-center gap-2 transition-all
                ${pickedNumber
                  ? "bg-primary text-primary-foreground hover:bg-primary/90 shadow-[0_0_20px_hsla(150,100%,50%,0.4)]"
                  : "bg-muted text-muted-foreground cursor-not-allowed"
                }`}
            >
              {selectMutation.isPending
                ? "Claiming..."
                : pickedNumber
                ? <>Claim Card #{pickedNumber} <ChevronRight className="w-5 h-5" /></>
                : "Tap a number to pick"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
