const format = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric',
});

export function groupHeaderDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const civilTimestamp = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?$/.test(value);
  if (!day && !civilTimestamp && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) return null;
  const civil = value.slice(0, 10);
  const parsedCivil = new Date(civil + 'T12:00:00Z');
  if (!Number.isFinite(parsedCivil.getTime()) || parsedCivil.toISOString().slice(0, 10) !== civil) return null;
  if (day || civilTimestamp) return civil.split('-').reverse().join('/');
  const instant = new Date(value);
  return Number.isFinite(instant.getTime()) ? format.format(instant) : null;
}
