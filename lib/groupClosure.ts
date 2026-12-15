export function confirmedGroupClosure(value: unknown, id: string): boolean {
  return !!value && typeof value==='object' && 'id' in value && value.id===id.toLowerCase() &&
    'isarchived' in value && value.isarchived===true;
}

export function archiveFailure(code?:string) {
  if (code==='PDC01') return {status:409,message:'Há valores ou rateios que não fecham. Revise as despesas antes de concluir o grupo.'};
  if (code==='55P03' || code==='55000' || code==='40001')
    return {status:409,message:'Os dados financeiros estão sendo atualizados. Tente concluir o grupo novamente em instantes.'};
  if (code==='42501') return {status:403,message:'Somente o proprietário pode concluir este grupo.'};
  return {status:503,message:'Não foi possível concluir o grupo. Atualize os dados antes de tentar novamente.'};
}
