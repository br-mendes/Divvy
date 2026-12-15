export type MemberOrder = 'default' | 'email' | 'recent';
type MemberRow = {email:string|null; joinedat:string|null};
const names=new Intl.Collator('pt-BR',{sensitivity:'base',numeric:true});
const dates=new Intl.DateTimeFormat('pt-BR',{dateStyle:'medium',timeZone:'America/Sao_Paulo'});

function joinedTime(value:string|null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}(?:[T ].+)?$/.test(value)) return undefined;
  const day=new Date(value.slice(0,10));
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0,10)!==value.slice(0,10)) return undefined;
  const iso=value.length===10?value+'T12:00:00Z':value.replace(' ','T');
  const zoned=/Z$|[+-]\d{2}(?::?\d{2})?$/i.test(iso);
  const parsed=Date.parse(zoned?iso.replace(/([+-]\d{2})$/,'$1:00'):iso+'Z');
  return Number.isFinite(parsed)?parsed:undefined;
}
export function joinedLabel(value:string|null) {
  const time=joinedTime(value);
  return time===undefined?undefined:dates.format(time);
}
export function sortMemberRows<T extends MemberRow>(rows:readonly T[],order:MemberOrder):readonly T[] {
  if (order==='default') return rows;
  return rows.map(row=>({row,email:row.email?.trim()??'',time:joinedTime(row.joinedat)}))
    .sort((a,b)=>{
      if(order==='recent'&&a.time!==b.time) return a.time===undefined?1:b.time===undefined?-1:b.time-a.time;
      return (Number(!a.email)-Number(!b.email))||names.compare(a.email,b.email);
    }).map(item=>item.row);
}
export function isMemberSelf(userId:string,viewerId?:string) {
  return Boolean(viewerId && typeof userId==='string' && userId.toLowerCase()===viewerId.toLowerCase());
}
