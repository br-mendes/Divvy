import type { createSupabaseServerClient } from '@/lib/supabase/server';

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type Actor = {divvy_id?:unknown;user_id?:unknown;role?:unknown};
type Expense = {id?:unknown;divvyid?:unknown;date?:unknown;locked?:unknown};

async function member(db:Supabase,actor:string,group:string) {
  const {data,error}=await db.from('divvy_members').select('divvy_id,user_id,role')
    .eq('divvy_id',group).eq('user_id',actor).maybeSingle();
  const row=data as Actor|null;
  if(error) return {status:503 as const};
  if(row===null) return {status:403 as const};
  if(row?.divvy_id!==group || row?.user_id!==actor ||
      (row.role!=='owner'&&row.role!=='admin'&&row.role!=='member')) return {status:503 as const};
  return {status:200 as const,role:row.role};
}
async function expenseRow(db:Supabase,group:string,expense:string) {
  const {data,error}=await db.from('expenses').select('id,divvyid,date,locked')
    .eq('id',expense).eq('divvyid',group).maybeSingle();
  const row=data as Expense|null;
  if(error) return {status:503 as const};
  if(row===null) return {status:404 as const};
  if(row?.id!==expense || row?.divvyid!==group) return {status:503 as const};
  return {status:200 as const,row};
}

// Current canonical membership is required even when old metadata policies
// reveal no rows (an empty list is not a denial receipt).
export async function attachmentReadAccess(db:Supabase,actor:string,group:string,expense:string) {
  try {
    const membership=await member(db,actor,group);
    if(membership.status!==200) return membership.status;
    return (await expenseRow(db,group,expense)).status;
  } catch { return 503; }
}

// Additional owner/open-group checks, not a replacement for Storage and DB RLS.
export async function attachmentWriteAccess(db: Supabase, actor: string, group: string, expense: string) {
  try {
    const { data: selectedRow, error: groupError } = await db.from('divvies')
      .select('id,creatorid,isarchived').eq('id',group).eq('creatorid',actor).maybeSingle();
    const selected = selectedRow as {id?:unknown;creatorid?:unknown;isarchived?:unknown} | null;
    if (groupError) return 503;
    if (selected===null) return 404;
    if (selected?.id !== group || selected?.creatorid !== actor) return 503;
    if (selected.isarchived !== false) return 409;

    const membership=await member(db,actor,group);
    if(membership.status!==200) return membership.status;
    if(membership.role!=='owner') return 403;

    const observed=await expenseRow(db,group,expense);
    if(observed.status!==200) return observed.status;
    const row=observed.row;
    if (row.locked !== false) return 409;
    if (typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) return 503;

    const { data: closed, error: periodError } = await db.from('divvy_periods').select('id')
      .eq('divvyid',group).eq('status','closed').lte('period_from',row.date).gte('period_to',row.date).limit(1);
    if (periodError || !Array.isArray(closed)) return 503;
    return closed.length ? 409 : 200;
  } catch { return 503; }
}
