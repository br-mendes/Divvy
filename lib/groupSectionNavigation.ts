export const GROUP_SECTIONS = [
  {key:'expenses',label:'Despesas'},
  {key:'recurring',label:'Recorrentes'},
  {key:'categories',label:'Categorias'},
  {key:'balances',label:'Saldos'},
  {key:'payments',label:'Pagamentos'},
  {key:'members',label:'Membros'},
  {key:'invites',label:'Convites'},
  {key:'requests',label:'Solicitações'},
  {key:'periods',label:'Períodos'},
] as const;
export type GroupTabKey = typeof GROUP_SECTIONS[number]['key'];

export function groupSections(recurring:boolean) {
  return recurring?GROUP_SECTIONS:GROUP_SECTIONS.filter(tab=>tab.key!=='recurring');
}

export function resolveGroupSection(params:Pick<URLSearchParams,'get'>,recurring:boolean):GroupTabKey {
  const raw=params.get('tab');
  return groupSections(recurring).find(section=>section.key===raw)?.key??'expenses';
}

export function groupSectionHref(groupId:string,query:string,section:GroupTabKey) {
  const params=new URLSearchParams(query);
  params.delete('new'); // Open the form only from the explicit add-expense action.
  params.set('tab',section);
  return '/groups/'+encodeURIComponent(groupId)+'?'+params.toString();
}
