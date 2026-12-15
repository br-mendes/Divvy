import { categorySwapAt } from './categoryReorder';

export function categoryMoveOptions(
  rows: Parameters<typeof categorySwapAt>[0],
  index: number,
) {
  const up = categorySwapAt(rows, index, 'up') !== null;
  const down = categorySwapAt(rows, index, 'down') !== null;
  if (rows.length <= 1 || index < 0 || index >= rows.length || (up && down)) {
    return { up, down, hint: null };
  }
  const blockedUp = index > 0 && !up;
  const blockedDown = index < rows.length - 1 && !down;
  const hint = blockedUp && blockedDown
    ? 'Nenhuma troca possível com as categorias vizinhas: há ordem ausente ou repetida.'
    : blockedUp
      ? 'Não é possível subir: há ordem ausente ou repetida.'
      : blockedDown
        ? 'Não é possível descer: há ordem ausente ou repetida.'
        : null;
  return { up, down, hint };
}
