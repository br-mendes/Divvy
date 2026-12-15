export function dashboardGroupTypeLabel(type: string | null | undefined): string | null {
  switch (type) {
    case 'trip': return 'Viagem';
    case 'group': return 'Grupo';
    case 'home': return 'Casa';
    default: return null;
  }
}
