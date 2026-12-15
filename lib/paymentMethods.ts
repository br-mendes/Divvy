import type { SupabaseClient } from '@supabase/supabase-js';
import type { PaymentMethod } from '../types';

export const PAYMENT_METHOD_SUMMARY = 'id,type,bank_id,pix_key_type,is_primary,created_at';
const PAYMENT_METHOD_EDIT = 'id,type,bank_id,pix_key,pix_key_type,agency,account_number,account_digit,account_holder_name,account_holder_document';

export type PaymentMethodSummary = Pick<PaymentMethod, 'id' | 'type' | 'bank_id' | 'pix_key_type' | 'is_primary' | 'created_at'>;

export async function listPaymentMethods(db: SupabaseClient, ownerId: string) {
  return db.from('payment_methods').select(PAYMENT_METHOD_SUMMARY)
    .eq('user_id', ownerId).order('is_primary', { ascending: false }).order('created_at', { ascending: true });
}

export async function readPaymentMethodForEdit(db: SupabaseClient, id: string, ownerId: string) {
  return db.from('payment_methods').select(PAYMENT_METHOD_EDIT).eq('id', id).eq('user_id', ownerId).single();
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
  return db.from('payment_methods').delete().eq('id', id).eq('user_id', ownerId).select('id').maybeSingle();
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
    if (!pixKey) return { error: 'Informe a chave Pix.' };
    return { values: {
      type: 'pix', pix_key: pixKey, pix_key_type: input.pixKeyType, bank_id: null,
      agency: null, account_number: null, account_digit: null,
      account_holder_name: null, account_holder_document: null,
    } };
  }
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
