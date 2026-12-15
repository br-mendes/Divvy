import type { SupabaseClient } from '@supabase/supabase-js';

// The canonical payment_methods relation does not have updated_at.
export async function updatePaymentMethod(db: SupabaseClient, id: string, ownerId: string, values: Record<string, unknown>) {
  return db.from('payment_methods')
    .update(values)
    .eq('id', id)
    .eq('user_id', ownerId)
    .select()
    .single();
}

// Confirm the deleted row without returning account information.
export async function deletePaymentMethod(db: SupabaseClient, id: string, ownerId: string) {
  return db.from('payment_methods')
    .delete()
    .eq('id', id)
    .eq('user_id', ownerId)
    .select('id')
    .maybeSingle();
}
