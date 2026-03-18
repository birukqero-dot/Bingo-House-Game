import { useState } from "react";
import { useLocation } from "wouter";
import { TopBar } from "@/components/TopBar";
import { useGetCards, useSelectCards, useGetLobby } from "@workspace/api-client-react";
import { BingoCardGrid } from "@/components/BingoCardGrid";
import { AlertCircle, Shuffle, CheckCircle2 } from "lucide-react";

export function CardSelection() {
  const [, setLocation] = useLocation();
  const { data: cards, isLoading } = useGetCards();
  const { data: lobby } = useGetLobby();
  const selectMutation = useSelectCards();
  
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const toggleCard = (id: number) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(prev => prev.filter(x => x !== id));
    } else {
      if (selectedIds.length < 2) {
        setSelectedIds(prev => [...prev, id]);
      }
    }
  };

  const autoPick = () => {
    if (!cards || cards.length < 2) return;
    const shuffled = [...cards].sort(() => 0.5 - Math.random());
    setSelectedIds(shuffled.slice(0, 2).map(c => c.cardId));
  };

  const handleConfirm = async () => {
    if (selectedIds.length === 0 || selectedIds.length > 2) return;
    
    try {
      await selectMutation.mutateAsync({ data: { cardIds: selectedIds } });
      setLocation("/game");
    } catch (err) {
      console.error(err);
    }
  };

  const stake = lobby?.stake || 0;
  const totalCost = selectedIds.length * stake;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <TopBar />
      
      <main className="flex-1 p-4 max-w-2xl mx-auto w-full flex flex-col">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-xl font-display font-bold text-foreground">Select Cards</h2>
            <p className="text-muted-foreground text-sm">Choose up to 2 cards</p>
          </div>
          <button 
            onClick={autoPick}
            className="flex items-center gap-2 bg-secondary/10 text-secondary px-3 py-1.5 rounded-lg border border-secondary/30 hover:bg-secondary/20 transition-colors text-sm font-semibold"
          >
            <Shuffle className="w-4 h-4" /> Auto-Pick
          </button>
        </div>

        {isLoading ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full"></div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-24">
            {cards?.map(card => (
              <div key={card.cardId} className="relative">
                <BingoCardGrid 
                  card={card} 
                  compact 
                  selected={selectedIds.includes(card.cardId)}
                  onSelect={() => toggleCard(card.cardId)}
                />
                {selectedIds.includes(card.cardId) && (
                  <div className="absolute -top-2 -right-2 w-6 h-6 bg-primary rounded-full flex items-center justify-center text-primary-foreground border-2 border-background shadow-lg">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Sticky Bottom Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-card border-t border-border p-4 shadow-[0_-10px_20px_rgba(0,0,0,0.5)] z-40">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-4">
          <div className="flex flex-col">
            <span className="text-xs text-muted-foreground">Total Cost</span>
            <span className="font-display font-bold text-xl text-primary">{totalCost} ETB</span>
          </div>
          
          <button
            onClick={handleConfirm}
            disabled={selectedIds.length === 0 || selectMutation.isPending}
            className={`
              flex-1 py-3 rounded-xl font-display font-bold text-lg flex items-center justify-center gap-2 transition-all
              ${selectedIds.length > 0 
                ? 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-[0_0_15px_hsla(150,100%,50%,0.4)]' 
                : 'bg-muted text-muted-foreground cursor-not-allowed'}
            `}
          >
            {selectMutation.isPending ? "Confirming..." : `Confirm ${selectedIds.length} Card${selectedIds.length !== 1 ? 's' : ''}`}
          </button>
        </div>
      </div>
    </div>
  );
}
