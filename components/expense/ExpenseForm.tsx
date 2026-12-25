import { beginExpenseCreateAttempt, finishExpenseCreateAttempt, type ExpenseCreateAttempt } from '@/lib/expenseCreateAttempt';

import type { createMutationGate } from '@/lib/mutationGate';
import { prepareSplits, hundredths, byPercentage } from '@/lib/splits';
import React, { useState, useEffect, useId, useRef } from 'react';
import { brasiliaGroupDay } from '@/lib/groupPeriod';
import { currentExpenseParticipants, exactExpenseReview } from '@/lib/expenseFormReview';
import { expenseDateShortcut, expenseDefaultParticipants, expensePercentageProgress } from '@/lib/expenseCreationGuidance';
import { exactRemainderForPayer, removedExpenseAllocationIds } from '@/lib/expenseAllocationDraft';
import { expenseWriteResult } from '@/lib/expenseWriteResult';
import { expenseRevisionFromTag } from '@/lib/expenseRevision';
import { expenseAmountDecimal, formatExpenseAmount, parseExpenseAmount } from '@/lib/expenseAmountInput';

import { useAuth } from '@/hooks/useAuth';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { DivvyMember, Expense } from '../../types';
import toast from 'react-hot-toast';

interface ExpenseFormProps {
  divvyId: string;
  members: DivvyMember[];
  onSuccess: () => void;
  onCancel: () => void;
  onReview: () => void;
  initialData?: Expense;
  submissionGate: ReturnType<typeof createMutationGate>;
}

export default function ExpenseForm({ divvyId, members, onSuccess, onCancel, onReview, initialData, submissionGate }: ExpenseFormProps) {
  const { user } = useAuth();
  const formId = useId();
  const payerChosen = useRef(false);
  const equalChosen = useRef(false);
  const createAttempt = useRef<ExpenseCreateAttempt | null>(null);
  
  // Form State
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('food');
  const [date, setDate] = useState(() => brasiliaGroupDay());
  const [payerId, setPayerId] = useState('');
  
  // Split State
  const [splitType, setSplitType] = useState<'equal' | 'exact' | 'percentage'>('equal');
  const [selectedParticipants, setSelectedParticipants] = useState<Set<string>>(new Set());
  const [manualAmounts, setManualAmounts] = useState<Record<string, string>>({});
  const [manualPercentages, setManualPercentages] = useState<Record<string, string>>({});
  
  const [loading, setLoading] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const amountCents = parseExpenseAmount(amount);
  const validPayer = members.some(member => member.userid === payerId);
  const invalidAmount = amount.trim() !== '' && !amountCents;

  const [ready, setReady] = useState(!initialData);
  const [editSnapshot, setEditSnapshot] = useState<{tag: string;scope: string} | null>(null);
  const editId = initialData?.id;
  const editScope = JSON.stringify([divvyId, editId, user?.id]);
  const editTag = editSnapshot?.scope === editScope ? editSnapshot.tag : null;
  const currentMembers = useRef(members);
  currentMembers.current = members;
  const memberIds = React.useMemo(() => members.map(m => m.userid), [members]);
  const selectedIds = React.useMemo(() => currentExpenseParticipants(memberIds, selectedParticipants), [memberIds, selectedParticipants]);
  // Keep the existing order of selections for equal-allocation remainder cents.
  const equalIds = React.useMemo(() => {
    const current = new Set(selectedIds);
    return [...selectedParticipants].filter(id => current.has(id));
  }, [selectedIds, selectedParticipants]);
  const removed = React.useMemo(() => removedExpenseAllocationIds(splitType, memberIds, selectedParticipants,
    splitType === 'exact' ? manualAmounts : manualPercentages), [splitType, memberIds, selectedParticipants, manualAmounts, manualPercentages]);
  const exact = React.useMemo(() => exactExpenseReview(amountCents, memberIds, manualAmounts), [amountCents, memberIds, manualAmounts]);
  const payerRemainder = exactRemainderForPayer(payerId, memberIds, manualAmounts, exact.difference);
  const percent = React.useMemo(() => expensePercentageProgress(memberIds, manualPercentages), [memberIds, manualPercentages]);
  const formatPercent = (hundredthsOfPercent: number) =>
    (hundredthsOfPercent / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
  const allocation = React.useMemo(() => {
    const cents = amountCents;
    if (!cents) return null;
    if (splitType === 'percentage') {
      return byPercentage(cents, Object.fromEntries(members.map(m => [m.userid, manualPercentages[m.userid] || '0'])));
    }
    if (splitType === 'equal') {
      return prepareSplits(cents, { mode: 'equal', userIds: equalIds });
    }
    return exact.invalid.length ? null : prepareSplits(cents, { splits: exact.rows });
  }, [amountCents, splitType, members, manualPercentages, equalIds, exact]);
  const preview = new Map(allocation?.map(r => [r.userid, r.amount_cents]));

  // Load Initial Data for Editing
  useEffect(() => {
    if (editId) {
      let active = true;
      setReady(false);
      setEditSnapshot(null);
      const load = async () => {
        const response = await fetch(`/api/groups/${divvyId}/expenses/${editId}`, { cache: 'no-store' });
        const json = await response.json();
        if (!active) return;
        const expense = json.expense;
        const tag = response.headers.get('ETag');
        const revision = expenseRevisionFromTag(tag);
        const rows: {userid: string; amount_cents: number}[] = json.splits;
        const cents = hundredths(expense?.amount);
        if (response.status !== 200 || json.ok !== true || !user || json.userId !== user.id ||
            !revision || expense?.revision !== revision || expense.id !== editId ||
            expense.divvyid !== divvyId || expense.locked !== false || !cents ||
            typeof expense.description !== 'string' || typeof expense.category !== 'string' ||
            typeof expense.date !== 'string' || !currentMembers.current.some(member => member.userid === expense.paidbyuserid) ||
            !Array.isArray(rows) || !rows.length ||
            rows.some(row => !currentMembers.current.some(member => member.userid === row.userid)) ||
            !prepareSplits(cents, {splits:rows})) {
          throw new Error('Confira a despesa, a divisão e os participantes antes de editar.');
        }
        setDescription(expense.description);
        setAmount(expenseAmountDecimal(cents).replace('.', ','));
        setCategory(expense.category);
        setDate(expense.date.split('T')[0]);
        setPayerId(expense.paidbyuserid);
        setSelectedParticipants(new Set(rows.map(row => row.userid)));
        setManualAmounts(Object.fromEntries(rows.map(row => [row.userid, expenseAmountDecimal(row.amount_cents)])));
        setManualPercentages(Object.fromEntries(rows.map(row => [row.userid, (row.amount_cents * 100 / cents).toFixed(2)])));
        setSplitType('exact');
        setEditSnapshot({tag:tag!,scope:editScope});
        setReady(true);
      };
      load().catch(() => { if (active) toast.error('Não foi possível recuperar a divisão original.'); });
      return () => { active = false; };
    }
  }, [editId, user?.id, divvyId, editScope]);

  useEffect(() => {
    if (!editId && user && members.length > 0) {
      // A refreshing list can update defaults, but must not overwrite a deliberate choice.
      const defaults = expenseDefaultParticipants(memberIds, user.id);
      if (!payerChosen.current) setPayerId(defaults.payer);
      if (!equalChosen.current) setSelectedParticipants(defaults.participants);
    }
  }, [editId, user, members, memberIds, divvyId]);

  const getMemberName = (uid: string) => {
    const m = members.find(m => m.userid === uid);
    if (!m) return 'Membro';
    return m.userprofiles?.displayname || m.userprofiles?.fullname || m.email?.split('@')[0] || 'Membro';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const retry = !initialData && createAttempt.current;
    if (submissionGate.busy || !ready || (initialData && (uncertain || !editTag || !user))) return;
    if (!initialData && (!user || (retry && (retry.owner !== user.id || retry.group !== divvyId)))) {
      setSaveError('Entre novamente na mesma conta para salvar ou conferir a despesa.');
      return;
    }
    setSaveError('');

    if (!retry) {
      if (removed.length) {
        setSaveError('Confira os participantes que não fazem mais parte do grupo antes de salvar.');
        document.getElementById(formId + '-removed-review')?.focus();
        return;
      }
      if (!amountCents) {
        setSaveError('Informe um valor maior que zero em reais, com até duas casas decimais.');
        return;
      }
      if (!description.trim() || !date) {
        setSaveError('Preencha os campos obrigatórios.');
        return;
      }
      if (!validPayer) {
        setSaveError('Selecione quem pagou entre os membros atuais do grupo.');
        document.getElementById(`${formId}-payer`)?.focus();
        return;
      }
      if (!allocation) {
        setSaveError(splitType === 'percentage'
          ? 'A soma das porcentagens deve ser 100%.'
          : 'Confira os participantes e a soma exata dos valores.');
        return;
      }
    }

    const finish = submissionGate.begin();
    if (!finish) return;
    setLoading(true);

    function unconfirmed() {
      setUncertain(true);
      setSaveError(initialData
        ? 'Não foi possível confirmar o salvamento. Confira se a despesa já consta na lista antes de tentar de novo.'
        : 'Não foi possível confirmar o salvamento. Tente novamente para consultar ou concluir a mesma despesa sem duplicá-la.');
    }

    try {
      const endpoint = initialData
        ? `/api/groups/${divvyId}/expenses/${initialData.id}`
        : `/api/groups/${divvyId}/expenses`;
      const body = retry ? retry.body : JSON.stringify({
        divvyId,
        paidByUserId: payerId,
        amount: expenseAmountDecimal(amountCents!),
        category,
        description: description.trim(),
        date,
        splits: initialData ? allocation : [...allocation!].sort((a, b) => a.userid.localeCompare(b.userid))
      });
      if (!initialData && !createAttempt.current) {
        createAttempt.current = await beginExpenseCreateAttempt(user!.id, divvyId, body);
      }

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (createAttempt.current && !initialData) headers['Idempotency-Key'] = createAttempt.current.key;
      if (initialData && editTag) headers['If-Match'] = editTag;
      const response = await fetch(endpoint, { method: initialData ? 'PUT' : 'POST', headers, body });

      const receipt = await response.json().catch(() => null);
      const result = expenseWriteResult(response.status, receipt, divvyId, initialData?.id);
      if (initialData && result.kind === 'saved' &&
          (!expenseRevisionFromTag(response.headers.get('ETag')) ||
            receipt.expense.revision !== expenseRevisionFromTag(response.headers.get('ETag')))) {
        unconfirmed();
        return;
      }
      if (result.kind === 'rejected') {
        // If an earlier attempt was ambiguous and membership/session vanished,
        // do not discard the key: this response says nothing about that write.
        if (!retry || (response.status !== 401 && response.status !== 403 && response.status !== 429)) {
          if (createAttempt.current) finishExpenseCreateAttempt(createAttempt.current);
          createAttempt.current = null;
          setUncertain(false);
        }
        if (initialData && (response.status === 409 || response.status === 428 || response.status === 403 || response.status === 401)) setUncertain(true);
        setSaveError(result.message);
      } else if (result.kind === 'uncertain') {
        unconfirmed();
      } else {
        if (createAttempt.current) finishExpenseCreateAttempt(createAttempt.current);
        createAttempt.current = null;
        toast.success(initialData ? 'Despesa atualizada!' : 'Despesa salva!');
        onSuccess();
      }
    } catch {
      if (!initialData && !createAttempt.current) {
        setSaveError('Não foi possível preparar um envio seguro. Recarregue a página e tente novamente.');
      } else {
        unconfirmed();
      }
    } finally {
      finish();
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} aria-busy={loading}>
      <fieldset className="min-w-0 space-y-6" disabled={loading || uncertain}>
      {/* Basic Info */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
         <div className="md:col-span-2">
            <Input id={`${formId}-description`} label="Descrição *" value={description} onChange={e => setDescription(e.target.value)} placeholder="Ex: Jantar Pizza" required />
         </div>
         
         <div>
          <Input
            id={`${formId}-amount`}
            label="Valor (R$) *"
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            aria-describedby={`${formId}-amount-help`}
            aria-invalid={invalidAmount || undefined}
            required
            placeholder="Ex.: 150,00"
          />
          <p id={`${formId}-amount-help`} className={`mt-1 text-xs ${invalidAmount ? 'text-red-700' : 'text-gray-500'}`}>
            {invalidAmount ? 'Use um valor positivo, como 150,00 ou 1.234,56.' : amountCents
              ? `Total: ${formatExpenseAmount(amountCents)}`
              : 'Digite em reais. Por exemplo, 150 significa R$ 150,00.'}
          </p>
         </div>
         
         <div>
           <Input id={`${formId}-date`} label="Data" type="date" required value={date} onChange={e => setDate(e.target.value)} />
           <div className="mt-2 flex flex-wrap items-center gap-2 text-sm" aria-label="Atalhos de data da despesa">
             <button type="button" className="rounded border px-2 py-1" onClick={() => setDate(expenseDateShortcut(0))}>Hoje</button>
             <button type="button" className="rounded border px-2 py-1" onClick={() => setDate(expenseDateShortcut(-1))}>Ontem</button>
             <span className="text-xs text-gray-500">Horário de Brasília</span>
           </div>
         </div>
         
         <div>
            <label htmlFor={`${formId}-category`} className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Categoria</label>
            <select id={`${formId}-category`}
                className="w-full rounded-lg border border-gray-300 dark:border-dark-600 px-3 py-2 bg-white dark:bg-dark-800 text-gray-900 dark:text-white" 
                value={category} 
                onChange={e => setCategory(e.target.value)}
            >
               <option value="food">🍽️ Alimentação</option>
               <option value="transport">🚗 Transporte</option>
               <option value="accommodation">🏨 Hospedagem</option>
               <option value="activity">🎬 Atividade</option>
               <option value="utilities">💡 Contas</option>
               <option value="shopping">🛍️ Compras</option>
               <option value="other">💰 Outros</option>
            </select>
         </div>
         
         <div>
            <label htmlFor={`${formId}-payer`} className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Quem pagou?</label>
            <select id={`${formId}-payer`}
                className="w-full rounded-lg border border-gray-300 dark:border-dark-600 px-3 py-2 bg-white dark:bg-dark-800 text-gray-900 dark:text-white" 
                value={validPayer ? payerId : ''}
                required
                aria-invalid={Boolean(payerId) && !validPayer || undefined}
                aria-describedby={payerId && !validPayer ? `${formId}-payer-help` : undefined}
                onChange={e => { payerChosen.current = true; setPayerId(e.target.value); }}
            >
               <option value="" disabled>Selecione o pagador</option>
               {members.map(m => (
                   <option key={m.userid} value={m.userid}>
                       {m.userid === user?.id ? 'Eu' : getMemberName(m.userid)}
                   </option>
               ))}
            </select>
            {payerId && !validPayer && <p id={`${formId}-payer-help`} role="alert" className="mt-1 text-xs text-red-700">
              Este pagador não está mais na lista. Selecione um membro atual antes de salvar.
            </p>}
         </div>
      </div>

      {/* Split Logic */}
      <div className="border-t border-gray-100 dark:border-dark-700 pt-4">
         <label className="block text-sm font-bold mb-3 text-gray-900 dark:text-white">Como dividir?</label>
         <div className="flex flex-wrap gap-2 mb-4 bg-gray-100 dark:bg-dark-800 p-1 rounded-lg w-fit">
            {['equal', 'exact', 'percentage'].map(t => (
              <button 
                key={t} 
                type="button" 
                aria-pressed={splitType === t}
                onClick={() => setSplitType(t as any)} 
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                    splitType === t 
                    ? 'bg-white dark:bg-dark-700 shadow text-brand-600 dark:text-brand-400' 
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                }`}
              >
                  {t === 'equal' ? 'Igual' : t === 'exact' ? 'Valor' : '%'}
              </button>
            ))}
         </div>
         
         {splitType === 'equal' && (
           <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
             <button type="button" className="rounded border px-2 py-1 disabled:opacity-50"
               disabled={!members.length || selectedIds.length === members.length}
               onClick={() => { equalChosen.current = true; setSelectedParticipants(new Set([...equalIds, ...memberIds])); }}>
               Marcar todos
             </button>
             <button type="button" className="rounded border px-2 py-1 disabled:opacity-50"
               disabled={!selectedIds.length} onClick={() => { equalChosen.current = true; setSelectedParticipants(new Set()); }}>Limpar seleção</button>
             <span role="status">{selectedIds.length} de {members.length} participantes selecionados</span>
           </div>
         )}
         {!!removed.length && <div className="mb-3 space-y-2 rounded border border-amber-300 p-2 text-sm">
           <p role="alert">{removed.length === 1 ? 'Um participante do rascunho saiu' : removed.length + ' participantes do rascunho saíram'} do grupo. Revise as parcelas antes de salvar.</p>
           <button type="button" id={formId + '-removed-review'} className="rounded border px-2 py-1"
             onClick={() => {
               const deleted = new Set(removed);
               if (splitType === 'equal') {
                 equalChosen.current = true;
                 setSelectedParticipants(current => new Set([...current].filter(id => !deleted.has(id))));
               } else {
                 const setDraft = splitType === 'exact' ? setManualAmounts : setManualPercentages;
                 setDraft(current => Object.fromEntries(Object.entries(current).filter(([id]) => !deleted.has(id))));
               }
               setSaveError('');
             }}>Manter apenas participantes atuais neste rateio</button>
         </div>}
         {splitType === 'exact' && (
           <p id={`${formId}-exact-help`} role="status" className="mb-2 text-sm text-gray-700">
             {exact.invalid.length ? 'Confira os valores sinalizados. Exemplo: 35,50.'
               : exact.difference === null || !amountCents ? 'Informe as parcelas em reais. Campos vazios não entram no rateio.'
               : exact.difference > 0 ? `Faltam ${formatExpenseAmount(exact.difference)} para completar o rateio.`
               : exact.difference < 0 ? `O rateio excede a despesa em ${formatExpenseAmount(-exact.difference)}.`
               : 'As parcelas somam o valor da despesa.'}
           </p>
         )}
         {splitType === 'exact' && payerRemainder !== null && !removed.length &&
           <button type="button" className="mb-2 rounded border px-2 py-1 text-sm"
             onClick={() => setManualAmounts(current => ({
               ...current, [payerId]: expenseAmountDecimal(payerRemainder).replace('.', ','),
             }))}>Atribuir {formatExpenseAmount(payerRemainder)} restantes ao pagador</button>}
         {splitType === 'percentage' && (
           <p id={`${formId}-percent-help`} role="status" className="mb-2 text-sm text-gray-700">
             {percent.difference === null ? 'Confira os percentuais marcados: use de 0% a 100%, com até duas casas decimais.'
               : percent.difference > 0 ? `Faltam ${formatPercent(percent.difference)} para completar o rateio.`
               : percent.difference < 0 ? `O rateio excede 100% em ${formatPercent(-percent.difference)}.`
               : 'Os percentuais somam 100%.'}
           </p>
         )}
         <div className="space-y-2 max-h-60 overflow-y-auto p-2 bg-gray-50 dark:bg-dark-800/50 rounded-xl custom-scrollbar border border-gray-100 dark:border-dark-800">
             {members.map(m => (
                 <div key={m.userid} className="flex items-center justify-between p-2 hover:bg-white dark:hover:bg-dark-800 rounded-lg transition-colors">
                     <div className="flex items-center gap-3">
                         {splitType === 'equal' && (
                             <input 
                                type="checkbox" aria-label={`Incluir ${getMemberName(m.userid)} no rateio`}
                                checked={selectedParticipants.has(m.userid)} 
                                onChange={() => { 
                                    equalChosen.current = true;
                                    const s = new Set(selectedParticipants); 
                                    s.has(m.userid) ? s.delete(m.userid) : s.add(m.userid); 
                                    setSelectedParticipants(s); 
                                }} 
                                className="w-5 h-5 rounded border-gray-300 text-brand-600 focus:ring-brand-500" 
                             />
                         )}
                         <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                             {getMemberName(m.userid)} {m.userid === payerId && <span className="text-[10px] bg-brand-100 text-brand-700 px-1.5 py-0.5 rounded ml-1">Pagou</span>}
                         </span>
                     </div>
                     
                     {splitType === 'equal' && (
                         <span className="text-xs font-mono text-gray-500">
                             {selectedParticipants.has(m.userid)
                                ? (preview.has(m.userid) ? formatExpenseAmount(preview.get(m.userid)!) : '—')
                                : '-'}
                         </span>
                     )}
                     
                     {splitType === 'exact' && (
                         <Input 
                            type="text" inputMode="decimal"
                            aria-label={`Valor de ${getMemberName(m.userid)}`}
                            aria-describedby={`${formId}-exact-help`}
                            aria-invalid={exact.invalid.includes(m.userid) || undefined}
                            value={manualAmounts[m.userid] || ''} 
                            onChange={e => setManualAmounts({ ...manualAmounts, [m.userid]: e.target.value })} 
                            className="w-24 text-right text-sm py-1" 
                            placeholder="0,00"
                         />
                     )}
                     
                     {splitType === 'percentage' && (
                         <div className="flex items-center gap-2">
                             <span className="text-xs text-gray-400 font-mono">
                                 {preview.has(m.userid) ? formatExpenseAmount(preview.get(m.userid)!) : '—'}
                             </span>
                             <div className="relative">
                                <input 
                                    type="text" inputMode="decimal" autoComplete="off" aria-label={`Percentual de ${getMemberName(m.userid)}`}
                                    aria-describedby={`${formId}-percent-help`}
                                    aria-invalid={percent.invalid.has(m.userid) || undefined}
                                    value={manualPercentages[m.userid] || ''} 
                                    onChange={e => setManualPercentages({ ...manualPercentages, [m.userid]: e.target.value })} 
                                    className="w-16 p-1 border rounded text-right text-sm pr-6 focus:ring-brand-500 focus:border-brand-500" 
                                    placeholder="0" 
                                />
                                <span className="absolute right-2 top-1.5 text-xs text-gray-400">%</span>
                             </div>
                         </div>
                     )}
                 </div>
             ))}
         </div>
      </div>

      </fieldset>
      {saveError && <p role="alert" className="mt-3 text-sm text-red-700">{saveError}</p>}
      <div className="mt-3 flex justify-end gap-3 border-t border-gray-100 pt-4 dark:border-dark-700">
        <Button type="button" variant="outline" onClick={uncertain ? onReview : onCancel} disabled={loading}>
          {uncertain ? 'Fechar e conferir' : 'Cancelar'}
        </Button>
        <Button type="submit" disabled={!ready || (!!initialData && (uncertain || !editTag))} isLoading={loading}>
          {initialData ? 'Atualizar Despesa' : uncertain ? 'Tentar novamente' : 'Salvar Despesa'}
        </Button>
      </div>
    </form>
  );
}
