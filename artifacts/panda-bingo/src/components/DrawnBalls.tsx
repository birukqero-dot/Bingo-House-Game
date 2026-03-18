import { getBingoLetter } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

interface DrawnBallsProps {
  numbers: number[];
  maxVisible?: number;
}

export function DrawnBalls({ numbers, maxVisible = 7 }: DrawnBallsProps) {
  // Show only the most recent balls
  const recentNumbers = [...numbers].reverse().slice(0, maxVisible).reverse();
  const lastDrawn = numbers[numbers.length - 1];

  if (numbers.length === 0) {
    return (
      <div className="h-16 flex items-center justify-center border-y border-border/50 bg-background/50">
        <p className="text-muted-foreground text-sm font-display uppercase tracking-widest animate-pulse">Waiting for draw...</p>
      </div>
    );
  }

  return (
    <div className="h-20 flex items-center justify-end px-4 gap-2 border-y border-border/50 bg-background/50 overflow-hidden relative">
      <div className="absolute left-0 w-8 h-full bg-gradient-to-r from-background to-transparent z-10" />
      
      <AnimatePresence mode="popLayout">
        {recentNumbers.map((num, i) => {
          const isLatest = num === lastDrawn;
          return (
            <motion.div
              key={`${num}-${numbers.length - i}`}
              initial={{ scale: 0, x: 50, opacity: 0 }}
              animate={{ scale: isLatest ? 1.2 : 1, x: 0, opacity: 1 }}
              exit={{ scale: 0, x: -50, opacity: 0 }}
              transition={{ type: "spring", stiffness: 400, damping: 25 }}
              className={`
                relative flex-shrink-0 flex items-center justify-center rounded-full font-display font-bold shadow-lg
                ${isLatest ? 'w-12 h-12 bg-primary text-primary-foreground animate-glow z-20 border-2 border-white/20' : 'w-10 h-10 bg-card border border-border text-foreground opacity-60'}
              `}
            >
              <div className="flex flex-col items-center leading-none">
                <span className={`text-[8px] opacity-80 ${isLatest ? 'text-primary-foreground/80' : 'text-secondary'}`}>
                  {getBingoLetter(num)}
                </span>
                <span className={isLatest ? 'text-xl' : 'text-sm'}>{num}</span>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
