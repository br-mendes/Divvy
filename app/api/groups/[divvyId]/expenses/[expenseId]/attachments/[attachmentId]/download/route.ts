import {attachmentShapes,attachmentColumns,confirmedAttachmentRow,attachmentColumnMismatch} from '../../catalog';
import { NextResponse } from 'next/server';
import { requireUser } from '@/app/api/_utils/supabase';
import { attachmentReadAccess } from '@/app/api/_utils/attachmentWriteAccess';
import { uuid } from '@/lib/recurrence';
import { attachmentAccess } from '@/lib/expenseAttachmentView';
import { attachmentDenial } from '@/lib/expenseAttachmentMutation';

export const dynamic = 'force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const jsonError=(status:number,code:string,message:string)=>NextResponse.json({ok:false,code,message},{status,headers});
const unavailable=()=>jsonError(503,'DB_ERROR','Não foi possível consultar o comprovante.');

export async function GET(_req:Request,ctx:{params:Promise<{divvyId:string;expenseId:string;attachmentId:string}>}) {
  try {
    const auth=await requireUser();
    if(auth.error) return auth.error;
    const {divvyId,expenseId,attachmentId}=await ctx.params;
    if(!uuid(divvyId)||!uuid(expenseId)||!uuid(attachmentId))
      return jsonError(400,'BAD_REQUEST','Informe o grupo, a despesa e o comprovante.');
    if(!uuid(auth.user.id)) return unavailable();
    const supabase=auth.supabase,group=divvyId.toLowerCase(),expense=expenseId.toLowerCase(),id=attachmentId.toLowerCase(),actor=auth.user.id.toLowerCase();
    const access=await attachmentReadAccess(supabase,actor,group,expense);
    if(access!==200) return jsonError(access,'ATTACHMENT_ACCESS_UNCONFIRMED','Não foi possível confirmar o acesso ao comprovante.');
    for(const shape of attachmentShapes) {
      const {data,error}=await supabase.from('expense_attachments').select(attachmentColumns(shape))
        .eq('id',id).eq(shape.group,group).eq(shape.expense,expense).maybeSingle();
      if(attachmentColumnMismatch(error)) continue;
      if(error) return unavailable();
      if(data===null) return jsonError(404,'NOT_FOUND','Comprovante não encontrado.');
      const row=confirmedAttachmentRow(shape,data,group,expense);
      if(!row || row.id!==id || typeof row.bucket!=='string'||typeof row.path!=='string')
        return jsonError(409,'ATTACHMENT_PATH_INVALID','O arquivo não está no local esperado.');
      const {bucket,path}=row;
      const expiresIn=300;
      const signed=await supabase.storage.from(bucket).createSignedUrl(path,expiresIn);
      const denied=attachmentDenial(signed.error);
      if(denied) return jsonError(denied,'ATTACHMENT_ACCESS_UNCONFIRMED','Não foi possível confirmar o acesso ao comprovante.');
      const body={ok:true,url:signed.data?.signedUrl,expiresIn};
      if(signed.error || !attachmentAccess(body,process.env.NEXT_PUBLIC_SUPABASE_URL,Date.now(),{bucket,path}))
        return jsonError(503,'STORAGE_ERROR','Não foi possível gerar o link do comprovante.');
      const fresh=await attachmentReadAccess(supabase,actor,group,expense);
      if(fresh!==200) return jsonError(fresh,'ATTACHMENT_ACCESS_UNCONFIRMED','Não foi possível confirmar o acesso ao comprovante.');
      return NextResponse.json(body,{headers});
    }
    return unavailable();
  } catch { return unavailable(); }
}
