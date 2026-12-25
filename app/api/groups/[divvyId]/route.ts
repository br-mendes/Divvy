import { NextResponse } from 'next/server';
import { requireUser } from '@/app/api/_utils/supabase';
import { getMembershipRow, jsonError, privateHeaders, readCurrentRoster, requireMemberOrCreator } from '@/app/api/_utils/divvy';
import { uuid } from '@/lib/recurrence';

export const dynamic = 'force-dynamic';

const rosterFailure = () => jsonError(503,'DB_ERROR','Não foi possível confirmar os participantes do grupo.');
const profileFailure = () => jsonError(503,'DB_ERROR','Não foi possível confirmar os contatos do grupo.');
const forbidden = () => jsonError(403,'FORBIDDEN','Você não pertence a este grupo.');

export async function GET(_req: Request, ctx: { params: Promise<{ divvyId: string }> }) {
  try {
    const auth=await requireUser();
    if (auth.error) return auth.error;
    const { divvyId }=await ctx.params;
    const rules=process.env.DIVVY_RECURRING_RULES_ENABLED==='1';
    const permission=await requireMemberOrCreator(auth.supabase,divvyId,auth.user.id,rules?'rules':'overview');
    if (!permission.ok) return permission.error;

    const { group,membership,isCreator }=permission;
    const userId=membership.user_id;
    const members=await readCurrentRoster(auth.supabase,group);
    if (!members) return rosterFailure();
    // If RLS no longer exposes the roster, confirm a missing self-membership;
    // an incomplete roster while the actor is still a member is operational.
    const missingActor=async()=>{
      const current=await getMembershipRow(auth.supabase,group.id,userId);
      return !current.ok && !current.error ? forbidden() : rosterFailure();
    };
    const ownRole=members.find(m=>m.userid===userId)?.role;
    if (!ownRole) return missingActor();
    if (ownRole!==membership.role) return rosterFailure();

    const ids=members.map(m=>m.userid);
    const allowed=new Set(ids);
    const profiles=await auth.supabase.from('userprofiles').select('id,email',{count:'exact'}).in('id',ids);
    if (profiles.error || !Array.isArray(profiles.data) || profiles.count!==profiles.data.length) return profileFailure();
    const emails=new Map<string,string|null>();
    for (const profile of profiles.data) {
      if (!uuid(profile?.id) || (profile.email!==null && typeof profile.email!=='string')) return profileFailure();
      const id=profile.id.toLowerCase();
      if (!allowed.has(id) || emails.has(id)) return profileFailure();
      emails.set(id,profile.email);
    }
    // A second scoped roster read prevents disclosing stale contacts when
    // someone leaves while profiles are loading. No historical roster fallback.
    const latest=await readCurrentRoster(auth.supabase,group);
    if (!latest) return rosterFailure();
    if (!latest.some(m=>m.userid===userId)) return missingActor();
    const original=new Map(members.map(m=>[m.userid,m]));
    if (latest.length!==members.length || latest.some(m=>{
      const before=original.get(m.userid);
      return !before || before.id!==m.id || before.role!==m.role || before.joinedat!==m.joinedat;
    })) return rosterFailure();

    return NextResponse.json({
      ok:true,group,
      ...(rules && group.isarchived===false && isCreator?{canClose:true,canEditFixed:true}:{}),
      members:members.map(m=>({...m,email:emails.get(m.userid)??null})),
      authMode:'cookie',userId,
    },{headers:privateHeaders});
  } catch {
    return jsonError(503,'DB_ERROR','Não foi possível carregar o grupo.');
  }
}
