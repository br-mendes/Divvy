export type FixedGroupRead =
  | {kind:'ready';fixed:boolean}
  | {kind:'session'|'denied'|'unconfirmed'};

function fixedGroupReceipt(input:unknown,groupId:string) {
  if (!input || typeof input!=='object' || !('ok' in input) || input.ok!==true || !('group' in input)) return;
  const row=input.group;
  if (!row || typeof row!=='object' || !('id' in row) || row.id!==groupId.toLowerCase() ||
    !('is_fixed' in row) || typeof row.is_fixed!=='boolean') return;
  return row as {id:string;is_fixed:boolean;isarchived?:unknown};
}

export function confirmsFixedGroupSave(input:unknown,id:string,requested:boolean) {
  return fixedGroupReceipt(input,id)?.is_fixed===requested;
}

export function readFixedGroupState(status:number,input:unknown,id:string):FixedGroupRead {
  if (status===401) return {kind:'session'};
  if (status===403||status===404) return {kind:'denied'};
  if (status<200||status>=300) return {kind:'unconfirmed'};
  const row=fixedGroupReceipt(input,id);
  if (!row) return {kind:'unconfirmed'};
  if (row.isarchived===true) return {kind:'denied'};
  if (row.isarchived!==false || !input || typeof input!=='object') return {kind:'unconfirmed'};
  if (!('canEditFixed' in input) || input.canEditFixed!==true) return {kind:'denied'};
  return {kind:'ready',fixed:row.is_fixed};
}
