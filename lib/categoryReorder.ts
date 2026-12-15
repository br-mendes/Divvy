type PositionedCategory = { id: string; sortorder: number | null };
type Direction = 'up' | 'down';

// The input is the visible active list in ascending position order (null displays with zero).
export function categorySwapAt(rows: readonly PositionedCategory[], index: number, direction: Direction) {
  const neighbor = index + (direction === 'up' ? -1 : 1);
  const first = rows[index];
  const second = rows[neighbor];
  if (!first || !second || first.sortorder === null || second.sortorder === null ||
      first.sortorder === second.sortorder) return null;

  const start = Math.min(index, neighbor);
  const end = Math.max(index, neighbor);
  const low = Math.min(first.sortorder, second.sortorder);
  const high = Math.max(first.sortorder, second.sortorder);
  // A third category sharing either endpoint also prevents the atomic swap.
  for (const adjacent of [rows[start - 1], rows[end + 1]]) {
    if (!adjacent) continue;
    const position = adjacent.sortorder ?? 0;
    if (position >= low && position <= high) return null;
  }
  return { firstId: first.id, secondId: second.id, firstOrder: first.sortorder, secondOrder: second.sortorder };
}
