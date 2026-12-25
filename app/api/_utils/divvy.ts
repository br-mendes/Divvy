import { NextResponse } from 'next/server';
import { uuid } from '@/lib/recurrence';

export const privateHeaders = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const groupShape = { table: 'divvies', idCol: 'id', ownerCol: 'creatorid' } as const;
const membershipShape = { table: 'divvy_members', groupIdCol: 'divvy_id', userIdCol: 'user_id', roleCol: 'role' } as const;
type Detail = 'scope' | 'overview' | 'rules';
type Group = { id: string; creatorid: string; name?: string; description?: string | null; type?: string | null;
  createdat?: string | null; isarchived?: boolean; is_fixed?: boolean };
type Role = 'owner' | 'admin' | 'member';
type Membership = { divvy_id: string; user_id: string; role: Role };
const object = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === 'object' && !Array.isArray(v));
const optionalText = (v: unknown): v is string | null => v===null || typeof v==='string';
const role = (v: unknown): v is Role => v==='owner' || v==='admin' || v==='member';

export async function tryQuery<T>(fn: () => Promise<{ data: T | null; error: any }>) {
  try {
    const r = await fn();
    if (!r.error) return { ok: true as const, data: r.data };
    const msg = String(r.error?.message || '').toLowerCase();
    const retry = msg.includes('does not exist') || msg.includes('relation') || msg.includes('schema cache');
    return { ok: false as const, data: null, retry, error: r.error };
  } catch (e: any) {
    return { ok: false as const, data: null, retry: true as const, error: e };
  }
}

export function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status, headers: privateHeaders });
}

const unavailable = () => jsonError(503,'DB_ERROR','Não foi possível confirmar o acesso ao grupo.');
const notFound = () => jsonError(404,'NOT_FOUND','Grupo não encontrado.');
const forbidden = () => jsonError(403,'FORBIDDEN','Você não pertence a este grupo.');
const groupFailure = (status: 400 | 404 | 503, message: string) =>
  ({ok:false as const,status,error:{message},shape:null,group:null});

function canonicalGroup(data: unknown, divvyId: string, detail: Detail): Group | null {
  if (!object(data) || !uuid(data.id) || data.id.toLowerCase()!==divvyId || !uuid(data.creatorid)) return null;
  const scope={id:divvyId,creatorid:data.creatorid.toLowerCase()};
  if (detail==='scope') return scope;
  if (typeof data.name!=='string' || !data.name.trim() || !optionalText(data.description) ||
      !optionalText(data.type) || !optionalText(data.createdat) || typeof data.isarchived!=='boolean' ||
      (detail==='rules' && typeof data.is_fixed!=='boolean')) return null;
  return {...scope,name:data.name,description:data.description,type:data.type,createdat:data.createdat,
    isarchived:data.isarchived,...(detail==='rules'?{is_fixed:data.is_fixed as boolean}:{})};
}

export async function getGroupRow(supabase: any, divvyId: string, detail: Detail = 'scope') {
  if (!uuid(divvyId)) return groupFailure(400,'Grupo inválido.');
  const id=divvyId.toLowerCase();
  const select='id,creatorid'+(detail==='scope'?'':',name,description,type,createdat,isarchived')+(detail==='rules'?',is_fixed':'');
  try {
    const { data, error } = await supabase.from(groupShape.table).select(select).eq(groupShape.idCol,id).maybeSingle();
    if (!error && data===null) return groupFailure(404,'Grupo não encontrado.');
    const group=error?null:canonicalGroup(data,id,detail);
    if (group) return {ok:true as const,status:200 as const,error:null,shape:groupShape,group};
  } catch { /* Do not retry against a legacy schema. */ }
  return groupFailure(503,'Não foi possível consultar o grupo.');
}

function canonicalMembership(data: unknown, divvyId: string): Membership | null {
  if (!object(data) || !uuid(data.divvy_id) || data.divvy_id.toLowerCase()!==divvyId ||
      !uuid(data.user_id) || !role(data.role)) return null;
  return {divvy_id:divvyId,user_id:data.user_id.toLowerCase(),role:data.role};
}

export async function getMembershipRow(supabase: any, divvyId: string, userId: string) {
  if (uuid(divvyId) && uuid(userId)) {
    const id=divvyId.toLowerCase(),user=userId.toLowerCase();
    try {
      const { data, error } = await supabase.from(membershipShape.table).select('divvy_id,user_id,role')
        .eq(membershipShape.groupIdCol,id).eq(membershipShape.userIdCol,user).maybeSingle();
      if (!error && data===null) return {ok:false as const,row:null,shape:membershipShape,error:null};
      const row=error?null:canonicalMembership(data,id);
      if (row?.user_id===user) return {ok:true as const,row,shape:membershipShape,error:null};
    } catch { /* A failed canonical read cannot establish membership. */ }
  }
  return {ok:false as const,row:null,shape:membershipShape,error:{message:'Não foi possível confirmar o vínculo com o grupo.'}};
}

export async function requireMemberOrCreator(supabase: any, divvyId: string, userId: string, detail: Detail = 'scope') {
  if (!uuid(divvyId)) return {ok:false as const,error:jsonError(400,'VALIDATION','Grupo inválido.')};
  if (!uuid(userId)) return {ok:false as const,error:unavailable()};
  const g=await getGroupRow(supabase,divvyId,detail);
  if (!g.ok) return {ok:false as const,error:g.status===404?notFound():unavailable()};
  const mem=await getMembershipRow(supabase,g.group.id,userId);
  if (!mem.ok) return {ok:false as const,error:mem.error?unavailable():forbidden()};
  const isCreator=g.group.creatorid===mem.row.user_id;
  // The creator and the one canonical owner are the same identity.
  if (isCreator!==(mem.row.role==='owner')) return {ok:false as const,error:unavailable()};
  return {ok:true as const,group:g.group,groupShape:g.shape,membership:mem.row,membershipShape:mem.shape,
    role:mem.row.role,isCreator,isAdmin:mem.row.role==='owner'||mem.row.role==='admin'};
}

export async function readCurrentRoster(supabase: any, group: Group) {
  try {
    const { data,error,count }=await supabase.from(membershipShape.table)
      .select('id,divvy_id,user_id,role,created_at',{count:'exact'}).eq(membershipShape.groupIdCol,group.id).limit(1001);
    if (error || !Array.isArray(data) || count!==data.length || data.length>1000) return null;
    if (data.length===0) return [];
    const members=[];
    const ids=new Set<string>(), users=new Set<string>();
    let owners=0;
    for (const row of data) {
      const m=canonicalMembership(row,group.id);
      if (!m || !uuid(row.id) || !optionalText(row.created_at) ||
          ids.has(row.id.toLowerCase()) || users.has(m.user_id) ||
          (m.role==='owner')!==(m.user_id===group.creatorid)) return null;
      if (m.role==='owner') owners++;
      ids.add(row.id.toLowerCase());users.add(m.user_id);
      members.push({id:row.id.toLowerCase(),userid:m.user_id,role:m.role,joinedat:row.created_at});
    }
    return owners===1?members:null;
  } catch { return null; }
}

export function slugify(input: string) {
  return input
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60);
}
