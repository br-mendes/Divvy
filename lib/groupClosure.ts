import { readBalanceListing } from './balanceListing';

export function confirmedGroupClosure(value: unknown, id: string): boolean {
  return !!value && typeof value==='object' && 'id' in value && value.id===id.toLowerCase() &&
    'isarchived' in value && value.isarchived===true;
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
  const outstanding=balances.filter(member=>member.cents!==0);
  const openCount=outstanding.length;
  const pendingCount=listing.settlement.pendingCount;
  return {outstanding,openCount,pendingCount,ready:openCount===0&&pendingCount===0};
}

export function settlementClosurePreview(input:unknown,groupId:string) {
  const details=groupClosureDetails(input,groupId);
  return details ? {openCount:details.openCount,pendingCount:details.pendingCount,ready:details.ready} : null;
}
