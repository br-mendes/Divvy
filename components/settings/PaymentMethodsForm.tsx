
"use client";

import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { CreditCard, Plus, Trash2, Banknote, QrCode, Pencil } from 'lucide-react';
import { POPULAR_BANKS } from '../../lib/constants';
import { createPaymentMethod, deletePaymentMethod, listPaymentMethods, readPaymentMethodForEdit, updatePaymentMethod, type PaymentMethodSummary } from '../../lib/paymentMethods';
import toast from 'react-hot-toast';
import { createMutationGate } from '../../lib/mutationGate';

export default function PaymentMethodsForm() {
  const { user } = useAuth();
  const [methods, setMethods] = useState<PaymentMethodSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const mutation = useRef(createMutationGate());
  const busy = loading || saving || deletingId !== null || openingId !== null;
  const [editingId, setEditingId] = useState<string | null>(null);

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

  const ownerId = user?.id;
  const latestOwner = useRef(ownerId);
  latestOwner.current = ownerId;

  const fetchMethods = async (id: string, stale: () => boolean = () => false) => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const { data, error } = await listPaymentMethods(supabase, id);
      if (error) throw error;
      if (!stale() && latestOwner.current === id) setMethods(data || []);
    } catch {
      if (!stale() && latestOwner.current === id) setLoadFailed(true);
    } finally {
      if (!stale() && latestOwner.current === id) setLoading(false);
    }
  };

  useEffect(() => {
    let abandoned = false;
    setMethods([]);
    setLoadFailed(false);
    setIsModalOpen(false);
    setEditingId(null);
    resetForm();
    if (ownerId) void fetchMethods(ownerId, () => abandoned);
    else setLoading(false);
    return () => { abandoned = true; };
  }, [ownerId]);

  const handleDelete = async (id: string) => {
    if (!user || mutation.current.busy || !confirm('Tem certeza que deseja remover este método de pagamento?')) return;
    const finish = mutation.current.begin();
    if (!finish) return;
    setDeletingId(id);
    try {
      const { data, error } = await deletePaymentMethod(supabase, id, user.id);
      if (error) throw error;
      if (latestOwner.current !== user.id) return;
      if (data?.id !== id) throw new Error('Método não encontrado ou remoção não permitida.');
      toast.success('Removido com sucesso.');
      setMethods(current => current.filter(m => m.id !== id));
    } catch (err: any) {
      toast.error('Erro ao remover: ' + err.message);
    } finally {
      finish();
      setDeletingId(null);
    }
  };

  const handleEdit = async (id: string) => {
    if (!ownerId) return;
    const finish = mutation.current.begin();
    if (!finish) return;
    setOpeningId(id);
    try {
      const { data, error } = await readPaymentMethodForEdit(supabase, id, ownerId);
      if (latestOwner.current !== ownerId) return;
      if (error || !data) throw new Error('Não foi possível abrir esse método.');
      resetForm();
      setEditingId(data.id);
      setType(data.type);
      if (data.type === 'pix') {
        setPixKey(data.pix_key || '');
        setPixKeyType(data.pix_key_type || 'cpf');
      } else {
        setBankCode(data.bank_id || '260');
        setAgency(data.agency || '');
        setAccountNumber(data.account_number || '');
        setAccountDigit(data.account_digit || '');
        setHolderName(data.account_holder_name || '');
        setHolderDoc(data.account_holder_document || '');
      }
      setIsModalOpen(true);
    } catch {
      if (latestOwner.current === ownerId) toast.error('Não foi possível abrir esse método.');
    } finally {
      finish();
      setOpeningId(null);
    }
  };

  const openAddModal = () => {
    if (mutation.current.busy) return;
    setEditingId(null);
    resetForm();
    setIsModalOpen(true);
  };

  const handleSaveMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const finish = mutation.current.begin();
    if (!finish) return;
    setSaving(true);

    try {
      // Ensure profile exists logic removed for brevity, usually handled elsewhere or via trigger
      
      const payload: any = {
        user_id: user.id,
        type,
        is_active: true,
        // Only set primary if it's the first one and we are creating
        ...(methods.length === 0 && !editingId ? { is_primary: true } : {})
      };

      if (type === 'pix') {
        if (!pixKey) throw new Error('Chave Pix é obrigatória');
        payload.pix_key = pixKey;
        payload.pix_key_type = pixKeyType;
        // Limpar campos de banco
        payload.bank_id = null;
        payload.agency = null;
        payload.account_number = null;
        payload.account_digit = null;
        payload.account_holder_name = null;
        payload.account_holder_document = null;
      } else {
        if (!agency || !accountNumber || !accountDigit || !holderName || !holderDoc) {
            throw new Error('Preencha todos os dados bancários');
        }
        payload.bank_id = bankCode; 
        payload.agency = agency;
        payload.account_number = accountNumber;
        payload.account_digit = accountDigit;
        payload.account_holder_name = holderName;
        payload.account_holder_document = holderDoc;
        payload.pix_key = null;
        payload.pix_key_type = null;
      }

      if (editingId) {
        // Update existing
        const { data, error } = await updatePaymentMethod(supabase, editingId, user.id, payload);
        
        if (latestOwner.current !== user.id) return;
        if (error) throw error;
        if (!data) throw new Error('Método não encontrado ou edição não permitida.');
        setMethods(current => current.map(m => m.id === editingId ? data : m));
        toast.success('Método atualizado!');
      } else {
        // Create new
        const { data, error } = await createPaymentMethod(supabase, payload);
        
        if (latestOwner.current !== user.id) return;
        if (error) throw error;
        if (!data) throw new Error('Não foi possível confirmar o novo método.');
        setMethods(current => [...current, data]);
        toast.success('Método adicionado!');
      }

      setIsModalOpen(false);
      resetForm();
      setEditingId(null);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      finish();
      setSaving(false);
    }
  };

  const resetForm = () => {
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

  const getBankName = (code?: string) => {
    return POPULAR_BANKS.find(b => b.code === code)?.name || 'Banco';
  };

  return (
    <div className="bg-white dark:bg-dark-900 rounded-xl shadow-sm border border-gray-100 dark:border-dark-800 p-6 md:p-8">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
          <CreditCard size={24} className="text-brand-600" />
          Métodos de Pagamento
        </h2>
        <Button size="sm" onClick={openAddModal} disabled={busy || !ownerId || loadFailed}>
          <Plus size={16} className="mr-1" /> Adicionar
        </Button>
      </div>

      <div className="space-y-4">
        {loading ? (
          <p className="text-gray-500 text-sm">Carregando...</p>
        ) : loadFailed ? (
          <div role="alert" className="text-sm">Não foi possível carregar os métodos de pagamento.{' '}
            <button type="button" className="underline" onClick={() => { if (ownerId) void fetchMethods(ownerId); }}>Tentar novamente</button>
          </div>
        ) : methods.length === 0 ? (
          <div className="text-center py-6 bg-gray-50 dark:bg-dark-800 rounded-lg border border-dashed border-gray-300 dark:border-dark-600">
            <p className="text-gray-500 dark:text-gray-400 text-sm">Nenhum método cadastrado.</p>
            <p className="text-gray-400 dark:text-gray-500 text-xs mt-1">Adicione sua Chave Pix ou conta para facilitar o recebimento.</p>
          </div>
        ) : (
          methods.map((method, index) => (
            <div key={method.id} className="flex items-center justify-between p-4 bg-gray-50 dark:bg-dark-800 border border-gray-200 dark:border-dark-700 rounded-xl">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-white dark:bg-dark-700 flex items-center justify-center shadow-sm">
                  {method.type === 'pix' ? <QrCode size={20} className="text-brand-500" /> : <Banknote size={20} className="text-green-500" />}
                </div>
                <div>
                  <p className="font-bold text-gray-900 dark:text-white text-sm">
                    {method.type === 'pix' ? 'Chave Pix' : getBankName(method.bank_id)}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 font-mono">
                    Método {index + 1}{method.is_primary ? ' · Principal' : ''}
                    {method.type === 'pix' && method.pix_key_type ? ' · ' + (({cpf:'CPF',email:'E-mail',phone:'Telefone',random:'Aleatória'} as Record<string,string>)[method.pix_key_type] ?? 'Pix') : ''}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => void handleEdit(method.id)} disabled={busy} aria-busy={openingId === method.id}
                  className="p-2 text-gray-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-900/20 rounded-lg transition-colors"
                  title="Editar"
                >
                  <Pencil size={16} />
                </button>
                <button 
                  onClick={() => handleDelete(method.id)} disabled={busy} aria-busy={deletingId === method.id}
                  className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                  title="Excluir"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <Modal isOpen={isModalOpen} onClose={() => { if (!mutation.current.busy) { setIsModalOpen(false); setEditingId(null); resetForm(); } }} title={editingId ? "Editar Método" : "Adicionar Método"}>
        <form onSubmit={handleSaveMethod} className="space-y-4">
          <div className="flex p-1 bg-gray-100 dark:bg-dark-700 rounded-lg mb-4">
            <button
              type="button"
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${type === 'pix' ? 'bg-white dark:bg-dark-600 shadow text-brand-600 dark:text-brand-400' : 'text-gray-500 dark:text-gray-400'}`}
              onClick={() => setType('pix')}
            >
              Pix
            </button>
            <button
              type="button"
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${type === 'bank_account' ? 'bg-white dark:bg-dark-600 shadow text-brand-600 dark:text-brand-400' : 'text-gray-500 dark:text-gray-400'}`}
              onClick={() => setType('bank_account')}
            >
              Conta Bancária
            </button>
          </div>

          {type === 'pix' ? (
            <>
              <div>
                <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Tipo de Chave</label>
                <select 
                  className="w-full rounded-lg border border-gray-300 dark:border-dark-600 bg-white dark:bg-dark-800 px-3 py-2 text-gray-900 dark:text-white"
                  value={pixKeyType}
                  onChange={e => setPixKeyType(e.target.value)}
                >
                  <option value="cpf">CPF/CNPJ</option>
                  <option value="email">E-mail</option>
                  <option value="phone">Celular</option>
                  <option value="random">Chave Aleatória</option>
                </select>
              </div>
              <Input 
                label="Chave Pix" 
                placeholder={pixKeyType === 'email' ? 'exemplo@pix.com' : 'Informe a chave'} 
                value={pixKey}
                onChange={e => setPixKey(e.target.value)}
                required
              />
            </>
          ) : (
            <>
              <div>
                <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Banco</label>
                <select 
                  className="w-full rounded-lg border border-gray-300 dark:border-dark-600 bg-white dark:bg-dark-800 px-3 py-2 text-gray-900 dark:text-white"
                  value={bankCode}
                  onChange={e => setBankCode(e.target.value)}
                >
                  {POPULAR_BANKS.map(bank => (
                    <option key={bank.code} value={bank.code}>{bank.short} - {bank.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Input label="Agência" placeholder="0000" value={agency} onChange={e => setAgency(e.target.value)} required />
                <Input label="Conta" placeholder="000000" value={accountNumber} onChange={e => setAccountNumber(e.target.value)} required />
                <Input label="Dígito" placeholder="0" value={accountDigit} onChange={e => setAccountDigit(e.target.value)} required />
              </div>
              <Input label="Nome do Titular" placeholder="Nome Completo" value={holderName} onChange={e => setHolderName(e.target.value)} required />
              <Input label="CPF/CNPJ do Titular" placeholder="000.000.000-00" value={holderDoc} onChange={e => setHolderDoc(e.target.value)} required />
            </>
          )}

          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" disabled={busy} onClick={() => { if (!mutation.current.busy) { setIsModalOpen(false); setEditingId(null); resetForm(); } }}>Cancelar</Button>
            <Button type="submit" disabled={busy} isLoading={saving}>
                {editingId ? 'Salvar Alterações' : 'Adicionar'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
