import { dashboardGroupTypeLabel } from './dashboardGroupPresentation';

type TypedGroup = {type?:string|null};
const COLLATOR=new Intl.Collator('pt-BR',{sensitivity:'base'});
export const DASHBOARD_GROUP_LIMIT=8;

function groupKind(type:string|null|undefined) {
  return dashboardGroupTypeLabel(type) ? type! : 'other';
}

export function dashboardTypeOptions(rows:readonly TypedGroup[]) {
  const kinds=new Set(rows.map(row=>groupKind(row.type)));
  return [...kinds].map(value=>({value,label:dashboardGroupTypeLabel(value)??'Outros tipos'}))
    .sort((a,b)=>COLLATOR.compare(a.label,b.label));
}

export function filterDashboardType<T extends TypedGroup>(rows:T[],filter:string) {
  return filter ? rows.filter(row=>groupKind(row.type)===filter) : rows;
}

export function dashboardGroupPath(id:string,tab?:'expenses'|'balances') {
  return '/groups/'+encodeURIComponent(id)+(tab?'?tab='+tab:'');
}
