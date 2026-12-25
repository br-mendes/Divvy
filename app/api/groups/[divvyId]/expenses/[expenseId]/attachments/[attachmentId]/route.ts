import {attachmentShapes,attachmentColumns,confirmedAttachmentRow,attachmentColumnMismatch,confirmedStorageRemoval} from '../catalog';
import { NextResponse } from 'next/server';
import { requireUser } from '@/app/api/_utils/supabase';
import { attachmentWriteAccess } from '@/app/api/_utils/attachmentWriteAccess';
import { uuid } from '@/lib/recurrence';
import { attachmentDenial } from '@/lib/expenseAttachmentMutation';

export const dynamic = 'force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const jsonError=(status:number,code:string,message:string)=>NextResponse.json({ok:false,code,message},{status,headers});
const unavailable=()=>jsonError(503,'DB_ERROR','Não foi possível confirmar a remoção do comprovante.');

export async function DELETE(_req:Request,ctx:{params:Promise<{divvyId:string;expenseId:string;attachmentId:string}>}) {
  try {
    const auth=await requireUser();
    if(auth.error) return auth.error;
    const {divvyId,expenseId,attachmentId}=await ctx.params;
    if(!uuid(divvyId)||!uuid(expenseId)||!uuid(attachmentId))
      return jsonError(400,'BAD_REQUEST','Informe o grupo, a despesa e o comprovante.');
    if(!uuid(auth.user.id)) return unavailable();
    const supabase=auth.supabase,group=divvyId.toLowerCase(),expense=expenseId.toLowerCase(),id=attachmentId.toLowerCase(),actor=auth.user.id.toLowerCase();
    const access=await attachmentWriteAccess(supabase,actor,group,expense);
    if(access!==200) return jsonError(access,'ATTACHMENT_ACCESS_UNCONFIRMED',access===409
      ?'A despesa está bloqueada ou o período foi fechado.'
      :'Não foi possível confirmar a permissão para alterar este comprovante.');
    for(const shape of attachmentShapes) {
      const {data,error}=await supabase.from('expense_attachments').select(attachmentColumns(shape))
        .eq('id',id).eq(shape.group,group).eq(shape.expense,expense).maybeSingle();
      if(attachmentColumnMismatch(error)) continue;
      if(error) return unavailable();
      if(data===null) return jsonError(404,'NOT_FOUND','Comprovante não encontrado.');
      // The legacy bucket is read-only even when authorization is otherwise valid.
      const row=confirmedAttachmentRow(shape,data,group,expense,false);
      if(!row || row.id!==id || typeof row.bucket!=='string'||typeof row.path!=='string')
        return jsonError(409,'ATTACHMENT_PATH_INVALID','O arquivo não está no local esperado.');
      const {bucket,path}=row;
      const fresh=await attachmentWriteAccess(supabase,actor,group,expense);
      if(fresh!==200) return jsonError(fresh,'ATTACHMENT_ACCESS_UNCONFIRMED','Não foi possível confirmar a permissão para remover o comprovante.');
      const removed=await supabase.storage.from(bucket).remove([path]);
      const denied=attachmentDenial(removed.error);
      if(denied) return jsonError(denied,'ATTACHMENT_ACCESS_UNCONFIRMED','Não foi possível confirmar a permissão para remover o comprovante.');
      if(removed.error||!confirmedStorageRemoval(removed.data,path))
        return jsonError(503,'STORAGE_ERROR','Não foi possível confirmar a remoção do arquivo.');
      const {data:deleted,error:delErr}=await supabase.from('expense_attachments').delete()
        .eq('id',id).eq(shape.group,group).eq(shape.expense,expense).select('id').maybeSingle();
      const rejected=attachmentDenial(delErr);
      if(rejected) return jsonError(rejected,'ATTACHMENT_ACCESS_UNCONFIRMED','Não foi possível confirmar a permissão para remover o comprovante.');
      if(delErr||deleted?.id!==id) return unavailable();
      return NextResponse.json({ok:true,divvyId:group,expenseId:expense,attachmentId:id},{headers});
    }
    return unavailable();
  } catch { return unavailable(); }
}
