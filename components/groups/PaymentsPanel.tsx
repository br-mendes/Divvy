'use client';

import { useEffect, useState } from 'react';

type Payment = {
  id: string;
  divvyid: string;
  createdby: string;
  from_userid: string;
  to_userid: string;
  amount_cents: number;
  currency: string;
  paid_at: string;
  note?: string | null;
  createdat: string;
};

type PaymentsPanelProps = {
  divvyId: string;
};

export function PaymentsPanel({ divvyId }: PaymentsPanelProps) {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!divvyId) return;

    const controller=new AbortController();
    setLoading(true);
    setFailed(false);
    async function load() {
      const sp = new URLSearchParams(window.location.search);
      const from = sp.get('from') || '';
      const to = sp.get('to') || '';
      const q = new URLSearchParams();
      if (from) q.set('from', from);
      if (to) q.set('to', to);

      try {
        const res = await fetch(`/api/groups/${divvyId}/payments?${q.toString()}`,{cache:'no-store',signal:controller.signal});
        const data = await res.json();
        if (res.status!==200||data?.ok!==true||data.divvyId!==divvyId.toLowerCase()||!Array.isArray(data.payments)) throw new Error('Histórico não confirmado');
        if (!controller.signal.aborted) setPayments(data.payments);
      } catch {
        if (!controller.signal.aborted) { setFailed(true); setPayments([]); }
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }

    void load();
    return ()=>controller.abort();
  }, [divvyId]);

  if (loading) {
    return <div>Carregando...</div>;
  }

  if (failed) return <p role="alert">Não foi possível carregar o histórico antigo de pagamentos.</p>;

  return (
    <div>
      <div className="text-sm text-gray-500">{payments.length} pagamentos</div>
    </div>
  );
}
