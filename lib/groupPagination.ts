export function paginateGroups<T>(items: T[], requestedPage: number) {
  const size = 12;
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / size));
  const page = Math.max(1, Math.min(pageCount, Number.isFinite(requestedPage) ? Math.floor(requestedPage) : 1));
  const offset = (page - 1) * size;
  return { page, pageCount, total, start: total ? offset + 1 : 0, end: Math.min(offset + size, total), rows: items.slice(offset, offset + size) };
}
