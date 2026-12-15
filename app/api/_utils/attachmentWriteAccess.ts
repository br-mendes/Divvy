import type { createSupabaseServerClient } from '@/lib/supabase/server';

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

// A separate application check in addition to the existing database and Storage policies.
export async function attachmentWriteAccess(db: Supabase, actor: string, group: string, expense: string) {
  const { data: selectedRow, error: groupError } = await db.from('divvies')
    .select('id,creatorid,isarchived').eq('id',group).eq('creatorid',actor).maybeSingle();
  const selected = selectedRow as {id?:unknown;creatorid?:unknown;isarchived?:unknown} | null;
  if (groupError) return 503;
  if (selected?.id !== group || selected?.creatorid !== actor) return 404;
  if (selected.isarchived !== false) return 409;

  const { data: memberRow, error: memberError } = await db.from('divvy_members').select('role')
    .eq('divvy_id',group).eq('user_id',actor).maybeSingle();
  const member = memberRow as {role?:unknown} | null;
  if (memberError) return 503;
  if (member?.role !== 'admin' && member?.role !== 'owner') return 404;

  const { data: expenseRow, error: expenseError } = await db.from('expenses').select('id,date,locked')
    .eq('id',expense).eq('divvyid',group).maybeSingle();
  const row = expenseRow as {id?:unknown;date?:unknown;locked?:unknown} | null;
  if (expenseError) return 503;
  if (row?.id !== expense) return 404;
  if (row.locked !== false) return 409;
  if (typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) return 503;

  const { data: closed, error: periodError } = await db.from('divvy_periods').select('id')
    .eq('divvyid',group).eq('status','closed').lte('period_from',row.date).gte('period_to',row.date).limit(1);
  if (periodError || !Array.isArray(closed)) return 503;
  return closed.length ? 409 : 200;
}
