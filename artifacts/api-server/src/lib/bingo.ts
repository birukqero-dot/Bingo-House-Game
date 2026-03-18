export type BingoGrid = (number | null)[][];

export function generateBingoCard(): BingoGrid {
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
    for (let col = 0; col < 5; col++) {
      grid[row].push(0);
    }
  }

  for (let col = 0; col < 5; col++) {
    const { min, max } = ranges[col];
    const nums = shuffleRange(min, max).slice(0, 5);
    for (let row = 0; row < 5; row++) {
      grid[row][col] = nums[row];
    }
  }

  grid[2][2] = null;

  return grid;
}

function shuffleRange(min: number, max: number): number[] {
  const arr: number[] = [];
  for (let i = min; i <= max; i++) arr.push(i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function checkBingo(grid: BingoGrid, drawnNumbers: number[]): boolean {
  const drawn = new Set(drawnNumbers);

  const isMarked = (val: number | null) => val === null || drawn.has(val);

  for (let row = 0; row < 5; row++) {
    if (grid[row].every(isMarked)) return true;
  }

  for (let col = 0; col < 5; col++) {
    if (grid.map(r => r[col]).every(isMarked)) return true;
  }

  if ([0,1,2,3,4].every(i => isMarked(grid[i][i]))) return true;
  if ([0,1,2,3,4].every(i => isMarked(grid[i][4-i]))) return true;

  return false;
}

export function getNextNumber(drawnNumbers: number[]): number | null {
  const available: number[] = [];
  for (let i = 1; i <= 75; i++) {
    if (!drawnNumbers.includes(i)) available.push(i);
  }
  if (available.length === 0) return null;
  return available[Math.floor(Math.random() * available.length)];
}
