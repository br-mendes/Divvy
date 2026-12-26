import {attachmentShapes,attachmentColumns,confirmedAttachmentRow,scopedAttachmentPath,attachmentColumnMismatch} from './catalog';
import { NextResponse } from 'next/server';
import { requireUser } from '@/app/api/_utils/supabase';
import { attachmentReadAccess, attachmentWriteAccess } from '@/app/api/_utils/attachmentWriteAccess';
import { attachmentDenial, attachmentFileError } from '@/lib/expenseAttachmentMutation';
import { uuid } from '@/lib/recurrence';

export const dynamic = 'force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const jsonError=(status:number,code:string,message:string)=>NextResponse.json({ok:false,code,message},{status,headers});
const unavailable=()=>jsonError(503,'DB_ERROR','Não foi possível confirmar os comprovantes.');

async function context(ctx:{params:Promise<{divvyId:string;expenseId:string}>},write=false) {
  const auth=await requireUser();
  if(auth.error) return {ok:false as const,response:auth.error};
  const {divvyId,expenseId}=await ctx.params;
  if(!uuid(divvyId)||!uuid(expenseId)) return {ok:false as const,response:jsonError(400,'BAD_REQUEST','Informe o grupo e a despesa.')};
  if(!uuid(auth.user.id)) return {ok:false as const,response:unavailable()};
  const group=divvyId.toLowerCase(),expense=expenseId.toLowerCase(),actor=auth.user.id.toLowerCase();
  const access=await (write?attachmentWriteAccess:attachmentReadAccess)(auth.supabase,actor,group,expense);
  if(access!==200) return {ok:false as const,response:jsonError(access,'ATTACHMENT_ACCESS_UNCONFIRMED',access===409
    ?'A despesa está bloqueada ou o período foi fechado.'
    :'Não foi possível confirmar a permissão para acessar este comprovante.')};
  return {ok:true as const,supabase:auth.supabase,group,expense,actor};
}

export async function GET(_req: Request, ctx: { params: Promise<{ divvyId: string; expenseId: string }> }) {
  try {
    const c=await context(ctx);
    if(!c.ok) return c.response;
    const {supabase,group,expense,actor}=c;
    for (const shape of attachmentShapes) {
      const {data,error,count}=await supabase.from('expense_attachments').select(attachmentColumns(shape),{count:'exact'})
        .eq(shape.group,group).eq(shape.expense,expense).order(shape.created,{ascending:false}).limit(1001);
      if (attachmentColumnMismatch(error)) continue;
      if(error || !Array.isArray(data) || count!==data.length || data.length>1000) return unavailable();
      const attachments=data.map((r:unknown)=>confirmedAttachmentRow(shape,r,group,expense));
      if(attachments.some((row:unknown)=>row===null) ||
        new Set(attachments.map(row=>row?.id)).size!==attachments.length) return unavailable();
      const access=await attachmentReadAccess(supabase,actor,group,expense);
      if(access!==200) return jsonError(access,'ATTACHMENT_ACCESS_UNCONFIRMED','Não foi possível confirmar o acesso ao comprovante.');
      return NextResponse.json({ok:true,divvyId:group,expenseId:expense,attachments},{headers});
    }
    return unavailable();
  } catch { return unavailable(); }
}

export async function POST(req: Request, ctx: { params: Promise<{ divvyId: string; expenseId: string }> }) {
  try {
    const c=await context(ctx,true);
    if(!c.ok) return c.response;
    const {supabase,group,expense,actor}=c;
    const body=await req.json().catch(()=>null);
    const bucket=body?.bucket==='expense-attachments'?body.bucket:null;
    const path=body?.path;
    const filename=typeof body?.filename==='string'?body.filename:null;
    const mimetype=typeof body?.mimetype==='string'?body.mimetype:null;
    const sizebytes=Number.isSafeInteger(body?.sizebytes)&&body.sizebytes>0&&body.sizebytes<=10*1024*1024?body.sizebytes:null;
    if (!bucket || !scopedAttachmentPath(bucket,path,group,expense,false) || !filename || !mimetype || !sizebytes || attachmentFileError({type:mimetype,size:sizebytes}))
      return jsonError(400,'BAD_REQUEST','Confira o local, o nome, o tamanho e o tipo do comprovante.');
    const stored = await supabase.storage.from(bucket).exists(path).catch(()=>null);
    const denied=attachmentDenial(stored?.error);
    if(denied) return jsonError(denied,'ATTACHMENT_ACCESS_UNCONFIRMED','Não foi possível confirmar o acesso ao comprovante.');
    if (!stored || stored.error || stored.data !== true)
      return jsonError(409,'ATTACHMENT_OBJECT_UNCONFIRMED','O armazenamento não confirmou o arquivo.');
    for(const shape of attachmentShapes) {
      // Identify the catalog by a scoped read before the single write.
      const probe=await supabase.from('expense_attachments').select(attachmentColumns(shape))
        .eq(shape.group,group).eq(shape.expense,expense).limit(1);
      if(attachmentColumnMismatch(probe.error)) continue;
      if(probe.error) return unavailable();
      const fresh=await attachmentWriteAccess(supabase,actor,group,expense);
      if(fresh!==200) return jsonError(fresh,'ATTACHMENT_ACCESS_UNCONFIRMED','Não foi possível confirmar a permissão para vincular o comprovante.');
      const payload={
        [shape.group]:group,[shape.expense]:expense,[shape.bucket]:bucket,[shape.path]:path,
        [shape.filename]:filename,[shape.mime]:mimetype,[shape.bytes]:sizebytes,[shape.actor]:actor,
      };
      const {data,error}=await supabase.from('expense_attachments').insert(payload).select(attachmentColumns(shape)).single();
      const rejected=attachmentDenial(error);
      if(rejected) return jsonError(rejected,'ATTACHMENT_ACCESS_UNCONFIRMED','Não foi possível confirmar a permissão para vincular o comprovante.');
      const receipt=error?null:confirmedAttachmentRow(shape,data,group,expense,false);
      if(receipt?.bucket===bucket && receipt?.path===path) return NextResponse.json({ok:true,divvyId:group,expenseId:expense,attachment:receipt},{status:201,headers});
      // Never retry the insert on another shape: the response may be lost.
      return unavailable();
    }
    return unavailable();
  } catch { return unavailable(); }
}
