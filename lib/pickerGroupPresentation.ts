import { searchGroups } from './groupSearch';

type PickerRow = {id:string; name:string; description?:string|null};

export function searchPickerGroups<T extends PickerRow>(groups:T[], query:string):T[] {
  const key = query.trim().toLowerCase();
  const matching = new Set(searchGroups(groups, query).map(group => group.id));
  return groups.filter(group => matching.has(group.id) || (key.length >= 4
    && /^[0-9a-f-]+$/.test(key) && group.id.toLowerCase().startsWith(key)));
}

export function pickerGroupLabels(groups:readonly PickerRow[]) {
  const label = (group:PickerRow) => group.name.trim() || 'Grupo sem nome';
  const nameKey = (group:PickerRow) => label(group).normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
  const counts = new Map<string,number>();
  for (const group of groups) {
    const key = nameKey(group);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return new Map(groups.map(group => [group.id, (counts.get(nameKey(group)) ?? 0) > 1
    ? label(group)+' · '+group.id.slice(0,8)+'…'+group.id.slice(-4) : label(group)]));
}
