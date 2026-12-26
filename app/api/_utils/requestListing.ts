import { NextResponse } from 'next/server';
import { requireUser } from '@/app/api/_utils/supabase';
import { failure } from '@/app/api/_utils/removalDecision';

const uuid = (value: unknown): value is string => typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
const unavailable = () => failure(503, 'Não foi possível confirmar a lista completa de solicitações.');
const nullableText = (value: unknown) => value === null || typeof value === 'string';
const nonemptyText = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
const maxRows = 1000;

async function adminStatus(supabase: any, group: string) {
  // Caller-bound canonical helper; never trust legacy roster roles nor accept
  // explicit identity supplied by the client.
  const {data, error} = await supabase.rpc('is_divvy_admin_or_creator', {p_divvy_id: group});
  if (error || typeof data !== 'boolean') return unavailable();
  return data ? null : failure(403, 'Acesso negado às solicitações administrativas.');
}

function exactRows(data: unknown, count: unknown): data is any[] {
  return Array.isArray(data) && typeof count === 'number' && Number.isSafeInteger(count)
    && count >= 0 && count === data.length && count <= maxRows;
}

export async function listRequests(rawGroup: string, pendingOnly: boolean) {
  try {
    const auth = await requireUser();
    if (auth.error) {
      return auth.error.status === 401 ? failure(401, 'Entre novamente para consultar as solicitações.') : unavailable();
    }
    const {supabase} = auth;
    const group = rawGroup.toLowerCase();
    if (!uuid(group)) return failure(400, 'Grupo inválido.');
    const denied = await adminStatus(supabase, group);
    if (denied) return denied;

    let query = supabase.from('divvy_requests')
      .select('id,divvyid,type,status,requested_by,target_userid,reason,createdat,note,decided_by,decidedat,updatedat,receipt_verified', {count: 'exact'})
      .eq('divvyid', group);
    if (pendingOnly) query = query.eq('type', 'remove_member').eq('status', 'pending');
    const {data, count, error} = await query.order('createdat', {ascending: false})
      .order('id', {ascending: false}).limit(maxRows);
    if (error || !exactRows(data, count)) return unavailable();
    const ids = new Set<string>();
    for (const row of data) {
      if (!uuid(row?.id) || ids.has(row.id) || row.divvyid !== group ||
        !uuid(row.requested_by) || !uuid(row.target_userid) ||
        !nonemptyText(row.type) || !nonemptyText(row.status) ||
        !nullableText(row.reason) || !nullableText(row.createdat) ||
        !nullableText(row.note) || (row.decided_by !== null && !uuid(row.decided_by)) ||
        !nullableText(row.decidedat) || !nullableText(row.updatedat) ||
        typeof row.receipt_verified !== 'boolean' ||
        (pendingOnly && (row.type !== 'remove_member' || row.status !== 'pending'))) return unavailable();
      ids.add(row.id);
    }

    // Return only the selected contract; unexpected provider fields are not
    // propagated to the caller.
    let requests: unknown[] = data.map(({id,divvyid,type,status,requested_by,target_userid,reason,createdat,note,
      decided_by,decidedat,updatedat,receipt_verified}) => ({
      id,divvyid,type,status,requested_by,target_userid,reason,createdat,note,decided_by,decidedat,updatedat,receipt_verified,
    }));
    if (pendingOnly) {
      // Keep the existing email decoration, but only from canonical scoped
      // IDs. Absent profiles are legitimately unavailable under RLS.
      const profileIds = [...new Set<string>(data.flatMap(row => [row.requested_by, row.target_userid]))];
      const profiles = new Map<string, string | null>();
      for (let i = 0; i < profileIds.length; i += 100) {
        const chunk = profileIds.slice(i, i + 100);
        const {data: profileRows, count: profileCount, error: profileError} = await supabase
          .from('userprofiles').select('id,email', {count: 'exact'}).in('id', chunk);
        if (profileError || !exactRows(profileRows, profileCount)) return unavailable();
        for (const profile of profileRows) {
          if (!uuid(profile?.id) || !chunk.includes(profile.id) || profiles.has(profile.id) ||
            !nullableText(profile.email)) return unavailable();
          profiles.set(profile.id, profile.email);
        }
      }
      requests = data.map(row => ({
        id: row.id, requestedby: row.requested_by, targetuserid: row.target_userid,
        reason: row.reason, status: row.status, createdat: row.createdat,
        requestedbyemail: profiles.get(row.requested_by) ?? null,
        targetuseremail: profiles.get(row.target_userid) ?? null,
      }));
    }

    // Current authorization is checked again after the reads. A member who
    // is no longer admin must not get a partial own-receipt list as history.
    const changed = await adminStatus(supabase, group);
    if (changed) return changed;
    return NextResponse.json({ok: true, divvyId: rawGroup, requests, source: {table: 'divvy_requests', divvyCol: 'divvyid'}},
      {headers: {'Cache-Control': 'private, no-store'}});
  } catch {
    return unavailable();
  }
}
