import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { TopBar } from "@/components/TopBar";
import { useGetLobby, useJoinGame, useGetBalance } from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils";
import { Users, Timer, ChevronRight, AlertCircle, Coins } from "lucide-react";

export function Lobby() {
  const [, setLocation] = useLocation();
  const [selectedStake, setSelectedStake] = useState<10 | 20 | 30 | 50 | null>(null);
  
  // Poll lobby state
  const { data: lobby } = useGetLobby({ query: { refetchInterval: 2000 } });
  const { data: balanceData } = useGetBalance();
  const joinMutation = useJoinGame();

  const stakes = [10, 20, 30, 50];

  // Auto-redirect if game becomes active and we have joined
  useEffect(() => {
    if (lobby?.activeGame?.status === 'active') {
      // Game started, go to card selection
      setLocation("/select-cards");
    }
  }, [lobby?.activeGame?.status, setLocation]);

  const handleJoin = async () => {
    if (!selectedStake) return;
    try {
      await joinMutation.mutateAsync({ data: { stake: selectedStake } });
      // On success, we wait for the lobby polling to see our join and countdown
    } catch (error) {
      console.error("Failed to join:", error);
      // Handled by toast/error system normally
    }
  };

  const isJoined = lobby?.stake != null;
  const waitingText = lobby?.countdown !== null ? `Starting in ${lobby?.countdown}s...` : "Looking for opponents...";

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <TopBar />
      
      <main className="flex-1 p-4 max-w-md mx-auto w-full flex flex-col">
        
        <div className="text-center mb-8 mt-4">
          <h2 className="text-2xl font-display font-bold text-foreground">Game Lobby</h2>
          <p className="text-muted-foreground text-sm">Join the next round to win</p>
        </div>

        {!isJoined ? (
          <div className="flex-1 flex flex-col">
            <h3 className="font-semibold mb-4 text-sm uppercase tracking-wider text-muted-foreground">Select Your Stake</h3>
            
            <div className="grid grid-cols-2 gap-4 mb-8">
              {stakes.map((stake) => {
                const canAfford = (balanceData?.totalBalance || 0) >= stake;
                return (
                  <button
                    key={stake}
                    onClick={() => canAfford && setSelectedStake(stake as any)}
                    disabled={!canAfford}
                    className={`
                      relative p-4 rounded-2xl border-2 transition-all flex flex-col items-center justify-center gap-2
                      ${selectedStake === stake 
                        ? 'border-primary bg-primary/10 shadow-[0_0_15px_hsla(150,100%,50%,0.2)]' 
                        : canAfford ? 'border-border bg-card hover:border-primary/50' : 'border-border/50 bg-card/50 opacity-50 cursor-not-allowed'}
                    `}
                  >
                    <Coins className={`w-8 h-8 ${selectedStake === stake ? 'text-primary' : 'text-muted-foreground'}`} />
                    <span className="font-display font-bold text-xl">{stake} ETB</span>
                    {!canAfford && <span className="text-[10px] text-destructive absolute bottom-2">Insufficient Funds</span>}
                  </button>
                )
              })}
            </div>

            <div className="mt-auto pb-8">
              <button
                onClick={handleJoin}
                disabled={!selectedStake || joinMutation.isPending}
                className={`
                  w-full py-4 rounded-xl font-display font-bold text-lg flex items-center justify-center gap-2 transition-all
                  ${selectedStake 
                    ? 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-[0_0_20px_hsla(150,100%,50%,0.4)]' 
                    : 'bg-muted text-muted-foreground cursor-not-allowed'}
                `}
              >
                {joinMutation.isPending ? "Joining..." : "JOIN GAME"}
                {selectedStake && <ChevronRight className="w-5 h-5" />}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center py-12">
            <div className="w-32 h-32 relative mb-8 flex items-center justify-center">
              <div className="absolute inset-0 border-4 border-primary/30 border-t-primary rounded-full animate-spin"></div>
              <Timer className="w-12 h-12 text-primary animate-pulse" />
            </div>
            
            <h3 className="text-2xl font-display font-bold text-white mb-2">{waitingText}</h3>
            
            <div className="bg-card border border-border rounded-xl p-4 mt-8 w-full max-w-xs flex flex-col gap-4">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground text-sm">Your Stake</span>
                <span className="font-bold text-primary">{lobby.stake} ETB</span>
              </div>
              <div className="h-px w-full bg-border"></div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground text-sm flex items-center gap-2">
                  <Users className="w-4 h-4" /> Players Joined
                </span>
                <span className="font-bold">{lobby.waitingPlayers}</span>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
