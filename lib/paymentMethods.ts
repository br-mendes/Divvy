import type { SupabaseClient } from '@supabase/supabase-js';
import type { PaymentMethod } from '../types';

export const PAYMENT_METHOD_SUMMARY = 'id,user_id,type,bank_id,pix_key_type,is_primary,created_at';
const PAYMENT_METHOD_EDIT = 'id,user_id,type,bank_id,pix_key,pix_key_type,agency,account_number,account_digit,account_holder_name,account_holder_document';

export type PaymentMethodSummary = {
  id: string; type: PaymentMethod['type']; bank_id: string | null; pix_key_type: string | null;
  is_primary: boolean; created_at: string | null;
};

type WithOwner = { id: string; user_id: string; type: PaymentMethod['type'] } & Record<string, unknown>;
function ownedMethod(row: unknown, ownerId: string, expectedId?: string): row is WithOwner {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return false;
  const item = row as Record<string, unknown>;
  return item.user_id === ownerId && typeof item.id === 'string' && Boolean(item.id)
    && (expectedId === undefined || item.id === expectedId)
    && (item.type === 'pix' || item.type === 'bank_account');
}
const nullableText = (value: unknown): value is string | null => value === null || typeof value === 'string';

export function paymentMethodSummary(row: unknown, ownerId: string, expectedId?: string): PaymentMethodSummary | null {
  if (!ownedMethod(row, ownerId, expectedId) || !nullableText(row.bank_id) || !nullableText(row.pix_key_type)
    || typeof row.is_primary !== 'boolean' || !nullableText(row.created_at)) return null;
  return { id: row.id, type: row.type, bank_id: row.bank_id, pix_key_type: row.pix_key_type,
    is_primary: row.is_primary, created_at: row.created_at };
}

export function paymentMethodList(data: unknown, count: unknown, ownerId: string): PaymentMethodSummary[] | null {
  if (!Array.isArray(data) || count !== data.length) return null;
  const rows = data.map(row => paymentMethodSummary(row, ownerId));
  if (!rows.every((row): row is PaymentMethodSummary => row !== null)
    || new Set(rows.map(row => row.id)).size !== rows.length) return null;
  return rows;
}

const editFields = ['bank_id','pix_key','pix_key_type','agency','account_number','account_digit',
  'account_holder_name','account_holder_document'] as const;
type EditField = typeof editFields[number];
export function validPaymentMethodEdit(row: unknown, ownerId: string, expectedId: string):
  row is WithOwner & Record<EditField, string | null> {
  return ownedMethod(row, ownerId, expectedId) && editFields.every(field => nullableText(row[field]));
}

export function paymentMethodMatches(row: unknown, ownerId: string, id: string, values: Record<string, string | null>) {
  return validPaymentMethodEdit(row, ownerId, id) && row.type === values.type
    && editFields.every(field => row[field] === values[field]);
}

export function knownPixType(value: unknown): value is 'cpf'|'email'|'phone'|'random' {
  return value === 'cpf' || value === 'email' || value === 'phone' || value === 'random';
}

export async function listPaymentMethods(db: SupabaseClient, ownerId: string) {
  return db.from('payment_methods').select(PAYMENT_METHOD_SUMMARY, { count: 'exact' })
    .eq('user_id', ownerId).order('is_primary', { ascending: false }).order('created_at', { ascending: true });
}

export async function readPaymentMethodForEdit(db: SupabaseClient, id: string, ownerId: string) {
  return db.from('payment_methods').select(PAYMENT_METHOD_EDIT).eq('id', id).eq('user_id', ownerId).single();
}

export async function readCreatedPaymentMethod(db: SupabaseClient, id: string, ownerId: string) {
  return db.from('payment_methods').select(PAYMENT_METHOD_EDIT+',is_primary,created_at').eq('id', id).eq('user_id', ownerId).maybeSingle();
}

export async function createPaymentMethod(db: SupabaseClient, values: Record<string, unknown>) {
  return db.from('payment_methods').insert({ ...values, is_visible_in_groups: false }).select(PAYMENT_METHOD_SUMMARY).single();
}

// The canonical payment_methods relation does not have updated_at.
export async function updatePaymentMethod(db: SupabaseClient, id: string, ownerId: string, values: Record<string, unknown>) {
  return db.from('payment_methods').update(values).eq('id', id).eq('user_id', ownerId).select(PAYMENT_METHOD_SUMMARY).single();
}

// Confirm the deleted row without returning account information.
export async function deletePaymentMethod(db: SupabaseClient, id: string, ownerId: string) {
  return db.from('payment_methods').delete().eq('id', id).eq('user_id', ownerId).select('id,user_id').maybeSingle();
}

type PaymentMethodInput = {
  type: PaymentMethod['type'];
  pixKey: string;
  pixKeyType: string;
  bankCode: string;
  agency: string;
  accountNumber: string;
  accountDigit: string;
  holderName: string;
  holderDoc: string;
};

export function paymentMethodValues(input: PaymentMethodInput):
  { error: string } | { values: Record<string, string | null> } {
  if (input.type === 'pix') {
    const pixKey = input.pixKey.trim();
    if (!knownPixType(input.pixKeyType)) return { error: 'Selecione o tipo de chave Pix.' };
    if (!pixKey) return { error: 'Informe a chave Pix.' };
    return { values: {
      type: 'pix', pix_key: pixKey, pix_key_type: input.pixKeyType, bank_id: null,
      agency: null, account_number: null, account_digit: null,
      account_holder_name: null, account_holder_document: null,
    } };
  }
  if (input.type !== 'bank_account') return { error: 'Selecione um método de pagamento válido.' };
  const [bank, agency, account, digit, name, doc] = [
    input.bankCode, input.agency, input.accountNumber, input.accountDigit, input.holderName, input.holderDoc,
  ].map(value => value.trim());
  if (!bank || !agency || !account || !digit || !name || !doc) {
    return { error: 'Preencha todos os dados bancários.' };
  }
  return { values: {
    type: 'bank_account', bank_id: bank, agency, account_number: account,
    account_digit: digit, account_holder_name: name, account_holder_document: doc,
    pix_key: null, pix_key_type: null,
  } };
}

export function samePaymentMethodValues(
  baseline: Record<string,string|null>|null,
  draft: Record<string,string|null>,
) {
  return baseline!==null && Object.keys(baseline).length===Object.keys(draft).length
    && Object.entries(baseline).every(([field,value])=>draft[field]===value);
}
