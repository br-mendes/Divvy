type TypeOption = { value: string; label: string };

export function groupTypesWithSelection(options: TypeOption[], selected: string, selectedLabel: string | null) {
  if (!selected || options.some(option => option.value === selected)) return options;
  return [...options, { value: selected, label: `${selectedLabel ?? 'Tipo selecionado'} (sem grupos)` }];
}
