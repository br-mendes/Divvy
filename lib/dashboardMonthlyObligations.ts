export type ObligationGroup = {id:string;name:string;bookedDebtCents:number;projectedRecurrenceCents:number};
export type Obligations =
  | {kind:'ready';month:string;groups:ObligationGroup[];booked:number;projected:number;total:number}
  | {kind:'unauthenticated'|'unavailable'};

const monthPattern = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/;

export function asSafeCents(value: unknown) {
  const parsed = typeof value==='string' && /^\d+$/.test(value) ? Number(value) : value;
  return typeof parsed==='number' && Number.isSafeInteger(parsed) && parsed>=0 ? parsed : null;
}

export function parseMonthlyObligations(body: unknown): Obligations {
  if (!body || typeof body!=='object' || !('ok' in body) || body.ok!==true || !('month' in body) ||
      typeof body.month!=='string' || !monthPattern.test(body.month) || !('groups' in body) || !Array.isArray(body.groups))
    return {kind:'unavailable'};
  const seen = new Set<string>(); const groups:ObligationGroup[] = [];
  let booked=0,projected=0;
  for (const row of body.groups) {
    if (!row || typeof row.id!=='string' || !row.id.trim() || seen.has(row.id) || typeof row.name!=='string' ||
        typeof row.bookedDebtCents!=='number' || typeof row.projectedRecurrenceCents!=='number' ||
        asSafeCents(row.bookedDebtCents)===null || asSafeCents(row.projectedRecurrenceCents)===null)
      return {kind:'unavailable'};
    seen.add(row.id); booked+=row.bookedDebtCents; projected+=row.projectedRecurrenceCents;
    if (!Number.isSafeInteger(booked+projected)) return {kind:'unavailable'};
    groups.push({id:row.id,name:row.name,bookedDebtCents:row.bookedDebtCents,projectedRecurrenceCents:row.projectedRecurrenceCents});
  }
  return {kind:'ready',month:body.month,groups,booked,projected,total:booked+projected};
}

export async function readMonthlyObligations(response: Response): Promise<Obligations> {
  if (response.status===401) return {kind:'unauthenticated'};
  if (!response.ok) return {kind:'unavailable'};
  return parseMonthlyObligations(await response.json().catch(()=>null));
}

export function coversAllActiveGroups(summary: ObligationGroup[], ids: string[]) {
  const unique=new Set(ids);
  return unique.size===ids.length && summary.length===ids.length && new Set(summary.map(row=>row.id)).size===summary.length
    && summary.every(row=>unique.has(row.id));
}
const hundred=BigInt(100);
const brl=new Intl.NumberFormat('pt-BR',{currency:'BRL',style:'currency'});
export function formatDebtCents(cents:number) {
  const value=BigInt(cents);
  return brl.formatToParts(value/hundred).map(part=>part.type==='fraction'?String(value%hundred).padStart(2,'0'):part.value).join('');
}
export const dashboardMonthLabel=(month:string)=>new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'})
  .format(new Date(month+'-01T00:00:00Z'));
