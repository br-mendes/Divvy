
"use client";

import React, { useState, useEffect, useLayoutEffect, useRef, useId } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { CreditCard, Plus, Trash2, Banknote, QrCode, Pencil } from 'lucide-react';
import { POPULAR_BANKS } from '../../lib/constants';
import { createPaymentMethod, deletePaymentMethod, listPaymentMethods, paymentMethodValues, samePaymentMethodValues, readPaymentMethodForEdit, updatePaymentMethod, paymentMethodSummary, paymentMethodList, validPaymentMethodEdit, knownPixType, readCreatedPaymentMethod, paymentMethodMatches, type PaymentMethodSummary } from '../../lib/paymentMethods';
import toast from 'react-hot-toast';
import { paymentMethodLabel, pixKeyFields } from '../../lib/paymentMethodPresentation';
import { createMutationGate } from '../../lib/mutationGate';

export default function PaymentMethodsForm() {
  const { user, loading } = useAuth();
  if (loading) return <p role="status">Carregando sessão...</p>;
  if (!user) return <p role="status">Entre novamente para acessar seus métodos de pagamento.</p>;
  return <OwnerPaymentMethodsForm key={user.id} ownerId={user.id} />;
}

function OwnerPaymentMethodsForm({ ownerId }: { ownerId: string }) {
  const [methods, setMethods] = useState<PaymentMethodSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  type PendingCreate = {id: string; checkedAbsent: boolean};
  const pendingRef = useRef<PendingCreate | null>(null);
  const [pendingCreate, setPendingCreate] = useState<PendingCreate | null>(null);
  function setPending(value: PendingCreate | null) {
    pendingRef.current = value;
    setPendingCreate(value);
  }
  const fieldsDisabled = saving || pendingCreate !== null;
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const mutation = useRef(createMutationGate());
  const busy = loading || saving || deletingId !== null || openingId !== null;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const modalTrigger = useRef<HTMLButtonElement | null>(null);
  const retrying = useRef(false);
  const formId = useId();
  const [formError, setFormError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingBaseline,setEditingBaseline] = useState<Record<string,string|null>|null>(null);
  const [reviewId,setReviewId] = useState<string|null>(null);
  const reviewCancel=useRef<HTMLButtonElement>(null);
  const reviewTrigger=useRef<HTMLButtonElement|null>(null);

  // Form States
  const [type, setType] = useState<'pix' | 'bank_account'>('pix');
  const [pixKey, setPixKey] = useState('');
  const [pixKeyType, setPixKeyType] = useState('cpf'); // cpf, email, phone, random

  const [bankCode, setBankCode] = useState('260'); // Nubank default
  const [agency, setAgency] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountDigit, setAccountDigit] = useState('');
  const [holderName, setHolderName] = useState('');
  const [holderDoc, setHolderDoc] = useState('');

  const formValues = paymentMethodValues({type, pixKey, pixKeyType, bankCode, agency, accountNumber, accountDigit, holderName, holderDoc});
  const unchanged = 'values' in formValues && samePaymentMethodValues(editingBaseline,formValues.values);
  const unlistedBank = bankCode && !POPULAR_BANKS.some(bank=>bank.code===bankCode);
  const active = useRef(false);
  useLayoutEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useLayoutEffect(() => {
    if (isModalOpen) {
      document.getElementById(`${formId}-method-initial`)?.focus();
    }
  }, [isModalOpen, formId]);

  useLayoutEffect(()=>{
    if(reviewId) reviewCancel.current?.focus();
    else if (reviewTrigger.current && !busy) {
      const trigger=reviewTrigger.current;
      reviewTrigger.current=null;
      if (trigger.isConnected) trigger.focus();
      else headingRef.current?.focus();
    }
  },[reviewId,busy]);

  useLayoutEffect(() => {
    if (!isModalOpen && !busy && modalTrigger.current) {
      const trigger = modalTrigger.current;
      modalTrigger.current = null;
      if (trigger.isConnected) trigger.focus();
      else headingRef.current?.focus();
    }
  }, [isModalOpen, busy]);

  useLayoutEffect(() => {
    if (!loading && retrying.current) {
      retrying.current = false;
      headingRef.current?.focus();
    }
  }, [loading]);

  const fetchMethods = async (stale: () => boolean = () => false) => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const { data, error, count } = await listPaymentMethods(supabase, ownerId);
      const rows = paymentMethodList(data, count, ownerId);
      if (error || !rows) throw new Error('Não foi possível consultar os métodos.');
      if (!stale() && active.current) setMethods(rows);
    } catch {
      if (!stale() && active.current) setLoadFailed(true);
    } finally {
      if (!stale() && active.current) setLoading(false);
    }
  };

  useEffect(() => {
    let abandoned = false;
    void fetchMethods(() => abandoned);
    return () => { abandoned = true; };
  }, [ownerId]);

  const handleDelete = async (id: string) => {
    if (mutation.current.busy || pendingCreate || reviewId!==id) return;
    const finish = mutation.current.begin();
    if (!finish) return;
    setDeletingId(id);
    try {
      const { data, error } = await deletePaymentMethod(supabase, id, ownerId);
      if (error) throw error;
      if (!active.current) return;
      if (data?.id !== id || data.user_id !== ownerId) throw new Error('Método não encontrado ou remoção não permitida.');
      toast.success('Removido com sucesso.');
      setMethods(current => current.filter(m => m.id !== id));
      setReviewId(null);
    } catch {
      if (active.current) toast.error('Não foi possível remover esse método.');
    } finally {
      finish();
      setDeletingId(null);
    }
  };

  const handleEdit = async (id: string, trigger: HTMLButtonElement) => {
    if (pendingCreate) return;
    const finish = mutation.current.begin();
    if (!finish) return;
    modalTrigger.current = trigger;
    setOpeningId(id);
    try {
      const { data, error } = await readPaymentMethodForEdit(supabase, id, ownerId);
      if (!active.current) return;
      if (error || !validPaymentMethodEdit(data, ownerId, id)) throw new Error('Não foi possível abrir esse método.');
      resetForm();
      setEditingId(data.id);
      const baseline=paymentMethodValues({
        type:data.type,pixKey:data.pix_key||'',pixKeyType:knownPixType(data.pix_key_type) ? data.pix_key_type : '',
        bankCode:data.bank_id||'',agency:data.agency||'',accountNumber:data.account_number||'',
        accountDigit:data.account_digit||'',holderName:data.account_holder_name||'',holderDoc:data.account_holder_document||'',
      });
      setEditingBaseline('values' in baseline ? baseline.values : null);
      setType(data.type);
      if (data.type === 'pix') {
        setPixKey(data.pix_key || '');
        setPixKeyType(knownPixType(data.pix_key_type) ? data.pix_key_type : '');
      } else {
        setBankCode(data.bank_id || '');
        setAgency(data.agency || '');
        setAccountNumber(data.account_number || '');
        setAccountDigit(data.account_digit || '');
        setHolderName(data.account_holder_name || '');
        setHolderDoc(data.account_holder_document || '');
      }
      setIsModalOpen(true);
    } catch {
      if (active.current) toast.error('Não foi possível abrir esse método.');
    } finally {
      finish();
      setOpeningId(null);
    }
  };

  const openAddModal = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (mutation.current.busy || reviewId) return;
    modalTrigger.current = e.currentTarget;
    setEditingId(null);
    if (!pendingRef.current) resetForm();
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (mutation.current.busy) return;
    setIsModalOpen(false);
    setEditingId(null);
    if (!pendingRef.current) resetForm();
  };

  function finishCreation(data: PaymentMethodSummary) {
    setMethods(current => [...current.filter(m => m.id !== data.id), data]);
    setPending(null);
    setIsModalOpen(false);
    resetForm();
    setEditingId(null);
    toast.success('Método adicionado!');
  }

  function confirmCreation(row: unknown, id: string, values: Record<string, string | null>) {
    const receipt = paymentMethodSummary(row, ownerId, id);
    return receipt && receipt.type === values.type && receipt.bank_id === values.bank_id
      && receipt.pix_key_type === values.pix_key_type ? receipt : null;
  }

  async function checkCreation() {
    const pending = pendingRef.current;
    if (!pending || 'error' in formValues) return;
    const finish = mutation.current.begin();
    if (!finish) return;
    setSaving(true);
    setFormError('');
    try {
      const { data, error } = await readCreatedPaymentMethod(supabase, pending.id, ownerId);
      if (error) throw error;
      if (!active.current) return;
      if (data === null) {
        setPending({id: pending.id, checkedAbsent: true});
        setFormError('O método ainda não foi encontrado. Você pode reenviar o mesmo cadastro sem criar outro identificador.');
      } else {
        const receipt = confirmCreation(data, pending.id, formValues.values);
        if (!receipt || !paymentMethodMatches(data, ownerId, pending.id, formValues.values)) throw new Error('Cadastro não confirmado');
        finishCreation(receipt);
      }
    } catch {
      if (active.current) {
        setPending({id: pending.id, checkedAbsent: false});
        setFormError('Não foi possível conferir o cadastro. Tente conferir novamente antes de reenviar.');
      }
    } finally { finish(); setSaving(false); }
  }

  const handleSaveMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const pending = pendingRef.current;
    if (unchanged || (pending && !pending.checkedAbsent)) return;
    const input = formValues;
    if ('error' in input) {
      setFormError(input.error);
      return;
    }
    const finish = mutation.current.begin();
    if (!finish) return;
    setSaving(true);

    let creationId: string | null = null;
    try {
      const payload = {
        user_id: ownerId,
        ...(!editingId ? { is_active: true } : {}),
        ...input.values,
        ...(methods.length === 0 && !editingId ? { is_primary: true } : {})
      };
      if (editingId) {
        // Update existing
        const { data, error } = await updatePaymentMethod(supabase, editingId, ownerId, payload);

        if (!active.current) return;
        if (error) throw error;
        const receipt = paymentMethodSummary(data, ownerId, editingId);
        if (!receipt || receipt.type !== input.values.type || receipt.bank_id !== input.values.bank_id
          || receipt.pix_key_type !== input.values.pix_key_type) throw new Error('Método não encontrado ou edição não permitida.');
        setMethods(current => current.map(m => m.id === editingId ? receipt : m));
        toast.success('Método atualizado!');
      } else {
        // A lost response may already have committed. A retry reuses the same UUID.
        creationId = pending?.id ?? crypto.randomUUID();
        setPending({id: creationId, checkedAbsent: false});
        const { data, error } = await createPaymentMethod(supabase, { ...payload, id: creationId });

        if (!active.current) return;
        const receipt = confirmCreation(data, creationId, input.values);
        if (error || !receipt) throw new Error('Não foi possível confirmar o novo método.');
        finishCreation(receipt);
        return;
      }

      setIsModalOpen(false);
      resetForm();
      setEditingId(null);
    } catch {
      if (active.current) {
        if (creationId) {
          setPending({id: creationId, checkedAbsent: false});
          setFormError('Não foi possível confirmar o cadastro. Confira antes de reenviar.');
        } else {
          setFormError('Não foi possível salvar esse método. Confira os dados antes de tentar novamente.');
        }
      }
    } finally {
      finish();
      setSaving(false);
    }
  };

  const resetForm = () => {
    setFormError('');
    setEditingBaseline(null);
    setType('pix');
    setPixKey('');
    setPixKeyType('cpf');
    setBankCode('260');
    setAgency('');
    setAccountNumber('');
    setAccountDigit('');
    setHolderName('');
    setHolderDoc('');
  };

  return (
    <div className="bg-white dark:bg-dark-900 rounded-xl shadow-sm border border-gray-100 dark:border-dark-800 p-6 md:p-8">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
        <h2 ref={headingRef} tabIndex={-1} className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
          <CreditCard size={24} className="text-brand-600" />
          Métodos de Pagamento
        </h2>
        <Button size="sm" onClick={openAddModal} disabled={busy || loadFailed || reviewId!==null}>
          <Plus size={16} className="mr-1" /> {pendingCreate ? "Conferir cadastro pendente" : "Adicionar"}
        </Button>
      </div>

      <p className="mb-4 text-sm text-gray-700 dark:text-gray-300">Cadastre uma chave Pix ou conta para recebimento. Novos métodos não são compartilhados com os grupos. O Divvy não faz transferências.</p>

      <div className="space-y-4">
        {loading ? (
          <p role="status" className="text-gray-500 text-sm">Carregando métodos de pagamento…</p>
        ) : loadFailed ? (
          <div role="alert" className="text-sm">Não foi possível carregar os métodos de pagamento.{' '}
            <button type="button" className="underline" onClick={() => { retrying.current = true; void fetchMethods(); }}>Tentar novamente</button>
          </div>
        ) : methods.length === 0 ? (
          <div className="text-center py-6 bg-gray-50 dark:bg-dark-800 rounded-lg border border-dashed border-gray-300 dark:border-dark-600">
            <p role="status" className="text-gray-500 dark:text-gray-400 text-sm">Nenhum método cadastrado.</p>
            <p className="text-gray-400 dark:text-gray-500 text-xs mt-1">Adicione sua Chave Pix ou conta para facilitar o recebimento.</p>
          </div>
        ) : (
          methods.map((method, index) => {
            const methodNumber = `Método ${index + 1}`;
            const methodName = paymentMethodLabel(method, POPULAR_BANKS);
            return (
              <div key={method.id} className="flex flex-wrap items-center justify-between gap-3 p-4 bg-gray-50 dark:bg-dark-800 border border-gray-200 dark:border-dark-700 rounded-xl">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-white dark:bg-dark-700 flex items-center justify-center shadow-sm">
                    {method.type === 'pix' ? <QrCode size={20} className="text-brand-500" /> : <Banknote size={20} className="text-green-500" />}
                  </div>
                  <div>
                    <p className="font-bold text-gray-900 dark:text-white text-sm">
                      {methodName}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 font-mono">
                      {methodNumber}{method.is_primary ? ' · Principal' : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={e => void handleEdit(method.id, e.currentTarget)} disabled={busy || pendingCreate!==null || reviewId!==null} aria-busy={openingId === method.id}
                    className="p-2 text-gray-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-900/20 rounded-lg transition-colors"
                    aria-label={`Editar ${methodNumber.toLowerCase()}: ${methodName}`}
                    title="Editar"
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    onClick={event=>{reviewTrigger.current=event.currentTarget;setReviewId(method.id);}} disabled={busy || pendingCreate!==null || reviewId!==null} aria-busy={deletingId === method.id}
                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                    aria-label={`Excluir ${methodNumber.toLowerCase()}: ${methodName}`}
                    title="Excluir"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                {reviewId===method.id && <section aria-labelledby={`${formId}-remove-title`} className="w-full space-y-2 rounded border border-amber-300 p-2 text-sm">
                  <p id={`${formId}-remove-title`}>Remover {methodNumber.toLowerCase()}: {methodName}?</p>
                  <div className="flex flex-wrap gap-3">
                    <button ref={reviewCancel} type="button" className="underline" disabled={busy} onClick={()=>setReviewId(null)}>Cancelar remoção</button>
                    <button type="button" className="underline" disabled={busy} onClick={()=>void handleDelete(method.id)}>Confirmar remoção</button>
                  </div>
                </section>}
              </div>
            );
          })
        )}
      </div>

      <Modal isOpen={isModalOpen} onClose={closeModal} title={editingId ? "Editar Método" : "Adicionar Método"}>
        <form onSubmit={handleSaveMethod} autoComplete="off" className="space-y-4">
          <div role="group" aria-label="Tipo de método de pagamento" className="flex p-1 bg-gray-100 dark:bg-dark-700 rounded-lg mb-4">
            <button
              type="button"
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${type === 'pix' ? 'bg-white dark:bg-dark-600 shadow text-brand-600 dark:text-brand-400' : 'text-gray-500 dark:text-gray-400'}`}
              id={type==='pix'?`${formId}-method-initial`:undefined}
              aria-pressed={type === 'pix'}
              disabled={fieldsDisabled}
              onClick={() => { setFormError(''); setType('pix'); }}
            >
              Pix
            </button>
            <button
              type="button"
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${type === 'bank_account' ? 'bg-white dark:bg-dark-600 shadow text-brand-600 dark:text-brand-400' : 'text-gray-500 dark:text-gray-400'}`}
              id={type==='bank_account'?`${formId}-method-initial`:undefined}
              aria-pressed={type === 'bank_account'}
              disabled={fieldsDisabled}
              onClick={() => { setFormError(''); setType('bank_account'); }}
            >
              Conta Bancária
            </button>
          </div>

          {type === 'pix' ? (
            <>
              <div>
                <label htmlFor={`${formId}-pix-type`} className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Tipo de Chave</label>
                <select
                  id={`${formId}-pix-type`}
                  disabled={fieldsDisabled}
                  className="w-full rounded-lg border border-gray-300 dark:border-dark-600 bg-white dark:bg-dark-800 px-3 py-2 text-gray-900 dark:text-white"
                  value={pixKeyType}
                  onChange={e => setPixKeyType(e.target.value)}
                >
                  <option value="" disabled>Selecione o tipo de chave</option>
                  <option value="cpf">CPF/CNPJ</option>
                  <option value="email">E-mail</option>
                  <option value="phone">Celular</option>
                  <option value="random">Chave Aleatória</option>
                </select>
              </div>
              <Input
                id={`${formId}-pix-key`}
                label="Chave Pix"
                aria-describedby={`${formId}-pix-hint`}
                inputMode={pixKeyFields(pixKeyType)?.inputMode ?? 'text'}
                autoCapitalize="none"
                spellCheck={false}
                disabled={fieldsDisabled}
                value={pixKey}
                onChange={e => setPixKey(e.target.value)}
                required
              />
              <p id={`${formId}-pix-hint`} className="text-xs text-gray-600 dark:text-gray-300">
                {pixKeyFields(pixKeyType)?.hint ?? 'Use a chave como aparece no seu banco.'}
              </p>
            </>
          ) : (
            <>
              <div>
                <label htmlFor={`${formId}-bank`} className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Banco</label>
                <select
                  id={`${formId}-bank`}
                  disabled={fieldsDisabled}
                  className="w-full rounded-lg border border-gray-300 dark:border-dark-600 bg-white dark:bg-dark-800 px-3 py-2 text-gray-900 dark:text-white"
                  value={bankCode}
                  onChange={e => setBankCode(e.target.value)}
                >
                  <option value="" disabled>Selecione o banco</option>
                  {unlistedBank && <option value={bankCode}>Banco já cadastrado ({bankCode})</option>}
                  {POPULAR_BANKS.map(bank => (
                    <option key={bank.code} value={bank.code}>{bank.short} - {bank.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-3">
                <Input id={`${formId}-agency`} disabled={fieldsDisabled} inputMode="numeric" label="Agência" placeholder="0000" value={agency} onChange={e => setAgency(e.target.value)} required />
                <Input id={`${formId}-account`} disabled={fieldsDisabled} inputMode="numeric" label="Conta" placeholder="000000" value={accountNumber} onChange={e => setAccountNumber(e.target.value)} required />
                <Input id={`${formId}-digit`} disabled={fieldsDisabled} label="Dígito" placeholder="0" value={accountDigit} onChange={e => setAccountDigit(e.target.value)} required />
              </div>
              <Input id={`${formId}-holder`} disabled={fieldsDisabled} label="Nome do Titular" placeholder="Nome Completo" value={holderName} onChange={e => setHolderName(e.target.value)} required />
              <Input id={`${formId}-document`} disabled={fieldsDisabled} inputMode="numeric" label="CPF/CNPJ do Titular" placeholder="000.000.000-00" value={holderDoc} onChange={e => setHolderDoc(e.target.value)} required />
            </>
          )}

          {editingId && unchanged && <p role="status" className="text-sm">Nenhum dado foi alterado.</p>}
          {formError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{formError}</p>}
          {pendingCreate && <Button type="button" variant="outline" disabled={busy} onClick={()=>void checkCreation()}>Conferir cadastro</Button>}
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" disabled={busy} onClick={closeModal}>{pendingCreate ? "Fechar sem confirmar" : "Cancelar"}</Button>
            <Button type="submit" disabled={busy || Boolean(editingId && unchanged) || Boolean(pendingCreate && !pendingCreate.checkedAbsent)} isLoading={saving}>
                {editingId ? 'Salvar Alterações' : pendingCreate ? 'Reenviar mesmo cadastro' : 'Adicionar'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
