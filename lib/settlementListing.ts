import { calendarDate, uuid } from './recurrence';
import { settlementDecisionTime } from './settlementDecisionDetails';

const states = ['pending', 'confirmed', 'rejected', 'withdrawn'] as const;
export type SettlementState = typeof states[number];
type SettlementListingRow = {
  id: string;
  from_user_id: string;
  to_user_id: string;
  amount_cents: number;
  paid_on: string;
  status: SettlementState;
};
type SettlementLedgerRow = SettlementListingRow & {
  group_id: string; created_at:string; decided_at:string|null; decided_by:string|null;
};
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function validRow(value: unknown): value is Record<string,unknown> & SettlementListingRow {
  if (!object(value)) return false;
  return uuid(value.id) && uuid(value.from_user_id) && uuid(value.to_user_id)
    && value.from_user_id.toLowerCase()!==value.to_user_id.toLowerCase()
    && typeof value.amount_cents === 'number' && Number.isSafeInteger(value.amount_cents) && value.amount_cents > 0 && value.amount_cents<=999999999999
    && calendarDate(value.paid_on) && states.some(status => value.status === status);
}
function validAudit(value:Record<string,unknown> & SettlementListingRow) {
  if (!settlementDecisionTime(value.created_at)) return false;
  if (value.status==='pending') return value.decided_at===null&&value.decided_by===null;
  return Boolean(settlementDecisionTime(value.decided_at)) &&
    value.decided_by===(value.status==='withdrawn'?value.from_user_id:value.to_user_id);
}

export function readSettlementLedgerRow(value:unknown,groupId:string):SettlementLedgerRow|null {
  if (!object(value)||!validRow(value)||value.group_id!==groupId||!validAudit(value)
    || [value.id,value.from_user_id,value.to_user_id].some(id=>id!==id.toLowerCase())) return null;
  return value as SettlementLedgerRow;
}
/** Keep the request identifier private to its creating actor and omit internal group column. */
export function settlementRecord(row:SettlementLedgerRow) {
  const {id,from_user_id,to_user_id,amount_cents,paid_on,status,created_at,decided_at,decided_by}=row;
  return {id,from_user_id,to_user_id,amount_cents,paid_on,status,created_at,decided_at,decided_by};
}

export function readSettlementListing(value: unknown,scope?:{groupId:string;userId:string}) {
  if (!object(value) || !Array.isArray(value.records) || !value.records.every(validRow)
      || !uuid(value.currentUser) || !calendarDate(value.today)
      || value.records.length>25 || new Set(value.records.map(row=>row.id.toLowerCase())).size!==value.records.length
      || (scope && (value.groupId!==scope.groupId.toLowerCase()||value.currentUser!==scope.userId
        || !value.records.every(row=>object(row)&&validAudit(row))))
      || (value.nextCursor !== null
        && (typeof value.nextCursor !== 'string' || !/^[A-Za-z0-9_-]{1,160}$/.test(value.nextCursor)
          || value.records.length === 0 || scope&&value.records.length!==25))) return null;
  const records: SettlementListingRow[] = value.records;
  return { records, nextCursor: value.nextCursor, currentUser: value.currentUser, today: value.today };
}

export function scopedSettlementReceipt(value:unknown,scope:{groupId:string;userId:string;requestId?:string},status:number,operation:'POST'|'PATCH'|'GET') {
  if (!object(value)||value.groupId!==scope.groupId.toLowerCase()||value.currentUser!==scope.userId
    || value.requestId!==scope.requestId||value.ok===false) return false;
  if (operation==='GET'&&status===200&&value.record===null) return true;
  if ((operation==='POST'?status!==200&&status!==201:status!==200)) return false;
  if (!object(value.record)||!validRow(value.record)||!validAudit(value.record)) return false;
  if (operation==='POST'||operation==='GET') return value.record.from_user_id===scope.userId
    && (status!==201||value.record.status==='pending');
  return value.record.status!=='pending' && value.record.decided_by===scope.userId;
}
