export function categoryInputColor(value: string | null): string {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '#64748b';
}

export function categoryEditPatch(original: { name: string; color: string | null }, name: string, color: string | null, explicitColor = false) {
  const patch: { name?: string; color?: string | null } = {};
  if (name.trim() !== original.name.trim()) patch.name = name.trim();
  if (color === null) {
    if (original.color !== null) patch.color = null;
  } else if (color.toLowerCase() !== categoryInputColor(original.color)
    || (explicitColor && color.toLowerCase() !== original.color?.toLowerCase())) {
    patch.color = color.toLowerCase();
  }
  return patch;
}
