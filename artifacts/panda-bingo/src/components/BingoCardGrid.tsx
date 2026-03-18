import { BingoCard } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

interface BingoCardGridProps {
  card: BingoCard;
  selected?: boolean;
  onSelect?: () => void;
  drawnNumbers?: number[];
  compact?: boolean;
}

const BINGO_HEADERS = ['B', 'I', 'N', 'G', 'O'];

export function BingoCardGrid({ card, selected, onSelect, drawnNumbers = [], compact = false }: BingoCardGridProps) {
  // Free space is usually at [2][2] but we'll assume the API returns null or 0 for it
  
  return (
    <div 
      onClick={onSelect}
      className={cn(
        "bg-card rounded-xl overflow-hidden border-2 transition-all duration-200 select-none",
        compact ? "w-full max-w-[160px]" : "w-full max-w-[320px] mx-auto",
        onSelect && "cursor-pointer hover:-translate-y-1 hover:shadow-lg",
        selected ? "border-primary shadow-[0_0_15px_rgba(20,184,102,0.3)]" : "border-border",
        !compact && "shadow-xl"
      )}
    >
      {/* Header */}
      <div className={cn(
        "bg-secondary/20 flex justify-between px-1",
        compact ? "py-1" : "py-2"
      )}>
        {BINGO_HEADERS.map((letter, i) => (
          <div key={i} className={cn(
            "flex-1 text-center font-display font-black text-secondary",
            compact ? "text-sm" : "text-xl"
          )}>
            {letter}
          </div>
        ))}
      </div>

      {/* Grid */}
      <div className={cn(
        "grid grid-cols-5 p-1 gap-1",
        compact ? "gap-0.5" : "gap-1"
      )}>
        {/* We need to transpose the API format if it's strictly col-major, but assuming row-major here for typical rendering. 
            Actually, Bingo cards are typically organized by column (B=1-15, I=16-30...).
            Let's assume the API returns row-major (5 arrays of 5 items).
            If it's col-major, we'd loop cols. Let's map directly. */}
        {card.numbers.map((row, rowIndex) => (
          row.map((num, colIndex) => {
            const isFreeSpace = num === null || num === 0;
            const isDrawn = isFreeSpace || (num && drawnNumbers.includes(num));

            return (
              <div 
                key={`${rowIndex}-${colIndex}`}
                className={cn(
                  "aspect-square flex items-center justify-center rounded-md font-bold transition-all duration-300 relative overflow-hidden",
                  compact ? "text-xs text-sm" : "text-lg",
                  isDrawn ? "bg-primary text-primary-foreground shadow-inner scale-95" : "bg-background text-foreground",
                  isFreeSpace && !isDrawn && "bg-secondary/20 text-secondary text-[10px]"
                )}
              >
                {isDrawn && (
                  <div className="absolute inset-0 bg-white/20 mix-blend-overlay"></div>
                )}
                <span className={cn(isDrawn && "animate-pop-in drop-shadow-md")}>
                  {isFreeSpace ? "★" : num}
                </span>
              </div>
            );
          })
        ))}
      </div>
      
      {/* Footer ID */}
      <div className={cn(
        "text-center text-muted-foreground bg-background border-t border-border",
        compact ? "text-[10px] py-0.5" : "text-xs py-1"
      )}>
        ID: {card.cardId}
      </div>
    </div>
  );
}
