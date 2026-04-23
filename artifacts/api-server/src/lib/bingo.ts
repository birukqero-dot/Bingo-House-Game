export type BingoGrid = (number | null)[][];

/**
 * Deterministic seeded PRNG (xmur3 + sfc32). Same seed → same sequence.
 */
function xmur3(str: string) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function () {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
  };
}

function sfc32(a: number, b: number, c: number, d: number) {
  return function () {
    a |= 0; b |= 0; c |= 0; d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}

function makeRng(seed: number | string) {
  const seedFn = xmur3(String(seed));
  return sfc32(seedFn(), seedFn(), seedFn(), seedFn());
}

function shuffleRangeWithRng(min: number, max: number, rng: () => number): number[] {
  const arr: number[] = [];
  for (let i = min; i <= max; i++) arr.push(i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Deterministic 5x5 bingo card seeded by a number (e.g. card slot number 1..400).
 * The same seed always returns the same card grid — used so previews match the claimed card.
 */
export function generateBingoCardSeeded(seed: number | string): BingoGrid {
  const rng = makeRng(`bingo-card-${seed}`);
  const ranges = [
    { min: 1, max: 15 },
    { min: 16, max: 30 },
    { min: 31, max: 45 },
    { min: 46, max: 60 },
    { min: 61, max: 75 },
  ];

  const grid: BingoGrid = [];
  for (let row = 0; row < 5; row++) {
    grid.push([]);
    for (let col = 0; col < 5; col++) grid[row].push(0);
  }

  for (let col = 0; col < 5; col++) {
    const { min, max } = ranges[col];
    const nums = shuffleRangeWithRng(min, max, rng).slice(0, 5);
    for (let row = 0; row < 5; row++) grid[row][col] = nums[row];
  }
  grid[2][2] = null; // FREE space
  return grid;
}

/** Random (non-seeded) variant — kept for backwards compat. Defers to seeded with random seed. */
export function generateBingoCard(): BingoGrid {
  return generateBingoCardSeeded(Math.floor(Math.random() * 1_000_000));
}

export function checkBingo(grid: BingoGrid, drawnNumbers: number[]): boolean {
  const drawn = new Set(drawnNumbers);
  const isMarked = (val: number | null) => val === null || drawn.has(val);
  for (let row = 0; row < 5; row++) if (grid[row].every(isMarked)) return true;
  for (let col = 0; col < 5; col++) if (grid.map(r => r[col]).every(isMarked)) return true;
  if ([0,1,2,3,4].every(i => isMarked(grid[i][i]))) return true;
  if ([0,1,2,3,4].every(i => isMarked(grid[i][4-i]))) return true;
  return false;
}

export function getNextNumber(drawnNumbers: number[]): number | null {
  const available: number[] = [];
  for (let i = 1; i <= 75; i++) if (!drawnNumbers.includes(i)) available.push(i);
  if (available.length === 0) return null;
  return available[Math.floor(Math.random() * available.length)];
}
