import { readBalanceListing } from './balanceListing';

export function confirmedGroupClosure(value: unknown, id: string): boolean {
  return !!value && typeof value==='object' && 'id' in value && value.id===id.toLowerCase() &&
    'isarchived' in value && value.isarchived===true;
}

export function readGroupClosureState(input:unknown,id:string): 'closed'|'open'|'unavailable' {
  if (!input || typeof input!=='object' || !('ok' in input) || input.ok!==true || !('group' in input)) return 'unavailable';
  const group=input.group;
  if (confirmedGroupClosure(group,id)) return 'closed';
  if (group && typeof group==='object' && 'id' in group && group.id===id.toLowerCase()
    && 'isarchived' in group && group.isarchived===false && 'canClose' in input && input.canClose===true) return 'open';
  return 'unavailable';
}

export function groupClosureRecoveryMessage(status:'open'|'unavailable',rejection?:string):string {
  if (status==='unavailable') return 'Ainda não foi possível confirmar se o grupo foi concluído. Consulte o estado do grupo antes de enviar outro pedido.';
  const summary='O grupo ainda está aberto. Confira os saldos atualizados antes de tentar novamente.';
  return rejection ? rejection+' '+summary : summary;
}

export function archiveFailure(code?:string) {
  if (code==='PDS01') return {status:409,message:'Há pagamentos aguardando confirmação. Cada recebedor precisa confirmar sua parte na aba Pagamentos.'};
  if (code==='PDS02') return {status:409,message:'Ainda há saldos em aberto. Registre os pagamentos restantes e aguarde a confirmação dos recebedores.'};
  if (code==='PDS03') return {status:409,message:'Um pagamento confirmado não pôde ser conciliado com os integrantes atuais. Confira o histórico do grupo.'};
  if (code==='PDC01') return {status:409,message:'Há valores ou rateios que não fecham. Revise as despesas antes de concluir o grupo.'};
  if (code==='55P03' || code==='55000' || code==='40001')
    return {status:409,message:'Os dados financeiros estão sendo atualizados. Tente concluir o grupo novamente em instantes.'};
  if (code==='42501') return {status:403,message:'Somente o proprietário pode concluir este grupo.'};
  return {status:503,message:'Não foi possível concluir o grupo. Atualize os dados antes de tentar novamente.'};
}

export function groupClosureReadFailure(status:number):'session'|'forbidden'|'error' {
  return status===401?'session':status===403?'forbidden':'error';
}

export function groupClosureDetails(input:unknown,groupId:string) {
  const listing=readBalanceListing(input,groupId);
  if (!listing||listing.members.length===0||listing.settlement.basis!=='confirmed_payments') return null;
  const balances=listing.members.map(member=>({
    id:member.user_id,
    name:member.full_name,
    cents:Math.round(member.net_balance*100),
  }));
  if (balances.some(({cents},index)=>!Number.isSafeInteger(cents)
    || Math.abs(balances[index].cents/100-listing.members[index].net_balance)>0.0000001)) return null;
  const outstanding=balances.filter(member=>member.cents!==0)
    .sort((a,b)=>Math.abs(b.cents)-Math.abs(a.cents));
  const openCount=outstanding.length;
  const pendingCount=listing.settlement.pendingCount;
  return {outstanding,openCount,pendingCount,ready:openCount===0&&pendingCount===0};
}

export function settlementClosurePreview(input:unknown,groupId:string) {
  const details=groupClosureDetails(input,groupId);
  return details ? {openCount:details.openCount,pendingCount:details.pendingCount,ready:details.ready} : null;
}
