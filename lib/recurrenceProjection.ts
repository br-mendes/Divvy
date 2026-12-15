import { asSafeCents } from './dashboardMonthlyObligations';
import { uuid } from './recurrence';

export const fixedGroupType=(type:unknown)=>type==='home'||type==='roommate'||type==='couple';
export function recurrenceProjection(data: unknown) {
  if (!Array.isArray(data)) return null;
  const pairs=new Set<string>();let total=0;
  const rows:Array<{month:string;memberId:string;cents:number}>=[];
  for (const row of data) {
    if (!row || !uuid(row.member_id) || typeof row.month!=='string' || !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(row.month)) return null;
    const cents=asSafeCents(row.amount_cents),key=row.month+'|'+row.member_id;
    if (cents===null||pairs.has(key)) return null;
    pairs.add(key);total+=cents;
    if (!Number.isSafeInteger(total)) return null;
    rows.push({month:row.month,memberId:row.member_id,cents});
  }
  if (new Set(rows.map(row=>row.month)).size>12) return null;
  return rows.sort((a,b)=>a.month.localeCompare(b.month)||a.memberId.localeCompare(b.memberId));
}
