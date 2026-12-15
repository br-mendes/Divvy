export function parseCategoryInput(body: unknown, mode: 'create' | 'update', slugify: (s: string) => string) {
  const bad = (error: string) => ({ ok: false as const, error });
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return bad('Envie um objeto JSON.');
  const input = body as Record<string, unknown>;
  const patch: Record<string, string | number | boolean | null> = {};
  if (mode === 'create' || input.name !== undefined) {
    if (typeof input.name !== 'string' || !input.name.trim()) return bad('Informe o nome da categoria.');
    const name = input.name.trim();
    patch.name = name;
    if (input.slug != null && typeof input.slug !== 'string') return bad('Slug deve ser texto.');
    patch.slug = slugify(input.slug ?? name);
  }
  for (const field of ['icon', 'color'] as const) {
    const value = input[field];
    if (value !== undefined && value !== null && typeof value !== 'string') return bad(field + ' deve ser texto ou nulo.');
    if (value !== undefined || mode === 'create') patch[field] = value ?? null;
  }
  if (input.sortorder !== undefined) {
    const n = input.sortorder;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < -2147483648 || n > 2147483647) {
      return bad('A ordem deve ser um número inteiro de 32 bits.');
    }
    patch.sortorder = n;
  }
  if (input.isarchived !== undefined && typeof input.isarchived !== 'boolean') return bad('isarchived deve ser booleano.');
  if (mode === 'create') patch.isarchived = false;
  else if (typeof input.isarchived === 'boolean') patch.isarchived = input.isarchived;
  if (Object.keys(patch).length === 0) return bad('Nenhum campo para atualizar.');
  return { ok: true as const, value: patch };
}
