"use client";

import React, { useEffect, useState, useCallback } from 'react';
import AdminMfa from '@/components/admin/AdminMfa';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import toast from 'react-hot-toast';
import {
  ShieldCheck, Users, Activity, MessageSquare,
  Search, Trash2, LayoutDashboard, Mail,
  Layers, Ban, Lock, Calendar, Clock, Check,
} from 'lucide-react';

type AdminTab = 'overview' | 'users' | 'groups' | 'tickets';

export default function AdminPage() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return <AdminSession key={user?.id ?? 'guest'} />;
}

function AdminSession() {
  const { user, session, loading } = useAuth();
  const [retry, setRetry] = useState(0);
  const [access, setAccess] = useState<{
    token: string;
    state: 'mfa' | 'pending' | 'denied' | 'error' | 'ready';
    stats?: { totalUsers: number; totalDivvies: number; activeGroups: number };
  } | null>(null);
  const token = session?.access_token;

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    async function verify(value: string) {
      try {
        const response = await fetch('/api/admin/stats', {
          headers: { Authorization: 'Bearer ' + value },
          cache: 'no-store', signal: controller.signal,
        });
        const body = await response.json();
        if (controller.signal.aborted) return;
        if (response.ok) {
          setAccess({ token: value, state: 'ready', stats: body });
        } else if (response.status === 403) {
          setAccess({ token: value, state: body.code === 'MFA_REQUIRED' ? 'mfa'
            : body.code === 'ROLE_REQUIRED' ? 'pending' : 'denied' });
        } else {
          setAccess({ token: value, state: response.status === 401 ? 'denied' : 'error' });
        }
      } catch {
        if (!controller.signal.aborted) setAccess({ token: value, state: 'error' });
      }
    }
    void verify(token);
    return () => controller.abort();
  }, [token, retry]);

  function recheck() {
    setAccess(null);
    setRetry(previous => previous + 1);
  }

  if (loading || (token && access?.token !== token)) {
    return <p role="status" className="p-6">Verificando permissões administrativas…</p>;
  }
  if (!user || !token || !access || access.state === 'denied') {
    return <main className="p-6"><p role="alert">Acesso administrativo não autorizado.</p>
      <a className="underline" href={user ? '/groups' : '/auth/login?redirect=%2Fadmin'}>{user ? 'Voltar aos grupos' : 'Entrar'}</a></main>;
  }
  if (access.state === 'mfa') return <AdminMfa onVerified={recheck} />;
  if (access.state !== 'ready' || !access.stats) {
    return <main className="mx-auto max-w-md p-6">
      <h1 className="text-xl font-bold">Administração do Divvy</h1>
      <p role="alert" className="my-4">{access.state === 'pending'
        ? 'Segundo fator confirmado. Aguarde a liberação do acesso pelo responsável da plataforma.'
        : 'Não foi possível verificar seu acesso. Tente novamente.'}</p>
      <button className="rounded-lg bg-teal-800 p-3 text-white" onClick={recheck}>Verificar novamente</button>
      <a className="ml-3 underline" href="/groups">Voltar aos grupos</a>
    </main>;
  }
  return <AdminPanel initialStats={access.stats} />;
}

function AdminPanel({ initialStats }: { initialStats: { totalUsers: number; totalDivvies: number; activeGroups: number } }) {
  const { user, session } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [stats, setStats] = useState<typeof initialStats | null>(initialStats);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [groupsList, setGroupsList] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [dataError, setDataError] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [groupSearch, setGroupSearch] = useState('');

  const getHeaders = useCallback(() => {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session?.access_token}`,
    };
  }, [session]);

  const request = React.useRef(0);
  const fetchData = useCallback(async (tab: AdminTab) => {
    if (!session?.access_token) return;

    const current = ++request.current;
    setDataError('');
    setLoadingData(true);
    try {
      if (tab === 'overview') {
        const res = await fetch('/api/admin/stats', { headers: getHeaders() });
        const data = await res.json();
        if (current !== request.current) return;
        if (!res.ok) {
          setStats(null);
          setDataError(data.error || 'Não foi possível consultar as estatísticas.');
          return;
        }
        setStats(data);
      } else if (tab === 'users') {
        const res = await fetch('/api/admin/users', { headers: getHeaders() });
        if (!res.ok) throw new Error((await res.json()).error || 'Falha ao carregar usuários');
        const data = await res.json();
        if (current === request.current) setUsersList(data);
      } else if (tab === 'groups') {
        const res = await fetch('/api/admin/groups', { headers: getHeaders() });
        if (!res.ok) throw new Error((await res.json()).error || 'Falha ao carregar grupos');
        const data = await res.json();
        if (current === request.current) setGroupsList(data);
      } else if (tab === 'tickets') {
        const { data, error } = await supabase
          .from('supporttickets')
          .select('*')
          .order('createdat', { ascending: false });

        if (error) throw error;
        if (current === request.current) setTickets(data || []);
      }
    } catch (e: any) {
      if (current === request.current) setDataError('Não foi possível consultar esta seção. Os dados estão indisponíveis.');
    } finally {
      if (current === request.current) setLoadingData(false);
    }
  }, [session, getHeaders]);

  useEffect(() => {
    if (activeTab !== 'overview') void fetchData(activeTab);
  }, [activeTab, fetchData]);

  const handleToggleUserStatus = async (userId: string, currentStatus: string) => {
    const newStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
    const action = newStatus === 'active' ? 'Reativar' : 'Suspender';

    if (!confirm(`Tem certeza que deseja ${action} este usuário?`)) return;

    try {
      const res = await fetch(`/api/admin/users/${userId}/status`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ status: newStatus }),
      });

      if (!res.ok) throw new Error('Falha ao alterar status');

      setUsersList(usersList.map(u => u.id === userId ? { ...u, status: newStatus } : u));
      toast.success(`Usuário ${newStatus === 'active' ? 'reativado' : 'suspenso'}.`);
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const handleDeleteGroup = async (groupId: string) => {
    const confirmText = prompt("Para confirmar a exclusão deste grupo, digite 'DELETAR':");
    if (confirmText !== 'DELETAR') return;

    try {
      const res = await fetch('/api/admin/groups', {
        method: 'DELETE',
        headers: getHeaders(),
        body: JSON.stringify({ id: groupId }),
      });

      if (!res.ok) throw new Error('Falha ao deletar grupo');

      setGroupsList(groupsList.filter(g => g.id !== groupId));
      toast.success('Grupo excluído.');
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const filteredUsers = usersList.filter(u =>
    (u.email || '').toLowerCase().includes(userSearch.toLowerCase()) ||
    (u.fullname || '').toLowerCase().includes(userSearch.toLowerCase()),
  );

  const filteredGroups = groupsList.filter(g =>
    (g.name || '').toLowerCase().includes(groupSearch.toLowerCase()),
  );

  return (
    <>
      <div className="min-h-screen bg-gray-50 dark:bg-dark-950 pb-20">
        <div className="max-w-7xl mx-auto px-4 py-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
            <div className="flex items-center gap-4">
              <div className="bg-brand-600 p-3 rounded-xl shadow-lg shadow-brand-500/30">
                <ShieldCheck size={32} className="text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Painel administrativo</h1>
                <p className="text-gray-500 dark:text-gray-400 text-sm">Visão geral e atendimento</p>
              </div>
            </div>
            <div className="flex min-w-0 items-center gap-2 text-sm bg-white dark:bg-dark-900 py-2 px-4 rounded-full border border-gray-200 dark:border-dark-800 shadow-sm text-green-600 dark:text-green-400">
              <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
              <span className="min-w-0 break-all">Administrador conectado: {user?.email}</span>
            </div>
          </div>

          <div className="flex overflow-x-auto gap-2 mb-8 pb-2 scrollbar-hide border-b border-gray-200 dark:border-dark-800">
            {[
              { id: 'overview', label: 'Visão geral', icon: LayoutDashboard },
              { id: 'users', label: 'Usuários', icon: Users },
              { id: 'groups', label: 'Grupos', icon: Layers },
              { id: 'tickets', label: 'Chamados', icon: MessageSquare, count: tickets.length },
            ].map((tab) => (
              <button
                key={tab.id}
                aria-pressed={activeTab === tab.id}
                onClick={() => {
                  if (tab.id === 'overview') void fetchData('overview');
                  setActiveTab(tab.id as AdminTab);
                }}
                className={`flex items-center gap-2 px-6 py-3 rounded-t-lg font-medium transition-all whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-dark-900 text-brand-600 border-b-2 border-brand-600'
                    : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
              >
                <tab.icon size={18} />
                {tab.label}
                {tab.count ? <span className="ml-1 bg-red-500 text-white text-[10px] px-1.5 rounded-full">{tab.count}</span> : null}
              </button>
            ))}
          </div>

          <div className="animate-fade-in-up">
            {dataError ? (
              <div role="alert">
                <p>{dataError}</p>
                <button type="button" onClick={() => fetchData(activeTab)}>Tentar novamente</button>
              </div>
            ) : <>
            {activeTab === 'overview' && (
              <div aria-label="Estatísticas dos cadastros" role="region" aria-live="polite" aria-busy={loadingData} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="bg-white dark:bg-dark-900 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-dark-800 flex items-center justify-between relative overflow-hidden group">
                  <div className="relative z-10">
                    <p className="text-sm text-gray-500 dark:text-gray-400 font-bold uppercase tracking-wider">Perfis cadastrados</p>
                    <p className="text-4xl font-black text-gray-900 dark:text-white mt-2">{loadingData ? '...' : (stats?.totalUsers?.toLocaleString('pt-BR') ?? '—')}</p>
                  </div>
                  <div className="w-16 h-16 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Users size={32} />
                  </div>
                </div>

                <div className="bg-white dark:bg-dark-900 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-dark-800 flex items-center justify-between group">
                  <div>
                    <p className="text-sm text-gray-500 dark:text-gray-400 font-bold uppercase tracking-wider">Total de grupos</p>
                    <p className="text-4xl font-black text-gray-900 dark:text-white mt-2">{loadingData ? '...' : (stats?.totalDivvies?.toLocaleString('pt-BR') ?? '—')}</p>
                  </div>
                  <div className="w-16 h-16 bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Activity size={32} />
                  </div>
                </div>

                <div className="bg-white dark:bg-dark-900 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-dark-800 flex items-center justify-between group">
                  <div>
                    <p className="text-sm text-gray-500 dark:text-gray-400 font-bold uppercase tracking-wider">Grupos ativos</p>
                    <p className="text-4xl font-black text-green-600 dark:text-green-400 mt-2">{loadingData ? '...' : (stats?.activeGroups?.toLocaleString('pt-BR') ?? '—')}</p>
                  </div>
                  <div className="w-16 h-16 bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Activity size={32} />
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'users' && (
              <div className="bg-white dark:bg-dark-900 rounded-2xl shadow-sm border border-gray-100 dark:border-dark-800 overflow-hidden">
                <div className="p-6 border-b border-gray-100 dark:border-dark-800 flex flex-col sm:flex-row justify-between items-center gap-4">
                  <h2 className="text-lg font-bold text-gray-900 dark:text-white">Gerenciar Usuários</h2>
                  <div className="relative w-full sm:w-64">
                    <Search size={18} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Buscar por nome ou email..."
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 rounded-lg border border-gray-200 dark:border-dark-700 bg-gray-50 dark:bg-dark-800 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-gray-50 dark:bg-dark-800 text-gray-500 dark:text-gray-400 font-medium">
                      <tr>
                        <th className="px-6 py-4">Usuário</th>
                        <th className="px-6 py-4">Email</th>
                        <th className="px-6 py-4">Cadastro</th>
                        <th className="px-6 py-4">Status</th>
                        <th className="px-6 py-4 text-center">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loadingData ? (
                        <tr><td colSpan={5} className="px-6 py-10 text-center text-gray-400">Carregando...</td></tr>
                      ) : filteredUsers.length === 0 ? (
                        <tr><td colSpan={5} className="px-6 py-10 text-center text-gray-400">Nenhum usuário encontrado.</td></tr>
                      ) : (
                        filteredUsers.map(userItem => (
                          <tr key={userItem.id} className="border-t border-gray-100 dark:border-dark-800">
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-full bg-gray-100 dark:bg-dark-800 flex items-center justify-center overflow-hidden text-gray-500">
                                  {userItem.avatarurl ? (
                                    <img src={userItem.avatarurl} alt={userItem.fullname} className="w-full h-full object-cover" />
                                  ) : (
                                    <span className="text-sm font-bold">{(userItem.fullname || userItem.email || '?').charAt(0).toUpperCase()}</span>
                                  )}
                                </div>
                                <div>
                                  <p className="font-bold text-gray-900 dark:text-white">{userItem.fullname || userItem.displayname || 'Sem nome'}</p>
                                  <p className="text-xs text-gray-500">{userItem.id}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4 text-gray-600 dark:text-gray-300">{userItem.email}</td>
                            <td className="px-6 py-4 text-gray-500">
                              {new Date(userItem.createdat).toLocaleDateString('pt-BR')}
                            </td>
                            <td className="px-6 py-4">
                              <span className={`px-2 py-1 rounded-full text-xs font-bold ${userItem.status === 'suspended' ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}`}>
                                {userItem.status === 'suspended' ? 'Suspenso' : 'Ativo'}
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center justify-center gap-2">
                                <button
                                  onClick={() => handleToggleUserStatus(userItem.id, userItem.status)}
                                  className={`p-2 rounded-lg ${userItem.status === 'suspended' ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}
                                  title={userItem.status === 'suspended' ? 'Reativar usuário' : 'Suspender usuário'}
                                >
                                  {userItem.status === 'suspended' ? <Check size={16} /> : <Ban size={16} />}
                                </button>
                                {userItem.email && (
                                  <a
                                    href={`mailto:${userItem.email}`}
                                    className="p-2 rounded-lg bg-gray-100 text-gray-600"
                                    title="Enviar email"
                                  >
                                    <Mail size={16} />
                                  </a>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'groups' && (
              <div className="bg-white dark:bg-dark-900 rounded-2xl shadow-sm border border-gray-100 dark:border-dark-800 overflow-hidden">
                <div className="p-6 border-b border-gray-100 dark:border-dark-800 flex flex-col sm:flex-row justify-between items-center gap-4">
                  <h2 className="text-lg font-bold text-gray-900 dark:text-white">Gerenciar Grupos</h2>
                  <div className="relative w-full sm:w-64">
                    <Search size={18} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Buscar por nome do grupo..."
                      value={groupSearch}
                      onChange={(e) => setGroupSearch(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 rounded-lg border border-gray-200 dark:border-dark-700 bg-gray-50 dark:bg-dark-800 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-gray-50 dark:bg-dark-800 text-gray-500 dark:text-gray-400 font-medium">
                      <tr>
                        <th className="px-6 py-4">Grupo</th>
                        <th className="px-6 py-4">Criador</th>
                        <th className="px-6 py-4">Criado em</th>
                        <th className="px-6 py-4 text-center">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loadingData ? (
                        <tr><td colSpan={4} className="px-6 py-10 text-center text-gray-400">Carregando...</td></tr>
                      ) : filteredGroups.length === 0 ? (
                        <tr><td colSpan={4} className="px-6 py-10 text-center text-gray-400">Nenhum grupo encontrado.</td></tr>
                      ) : (
                        filteredGroups.map(group => (
                          <tr key={group.id} className="border-t border-gray-100 dark:border-dark-800">
                            <td className="px-6 py-4">
                              <p className="font-bold text-gray-900 dark:text-white">{group.name}</p>
                              <p className="text-xs text-gray-500">{group.id}</p>
                            </td>
                            <td className="px-6 py-4 text-gray-600 dark:text-gray-300">{group.creator_email || group.creatorid}</td>
                            <td className="px-6 py-4 text-gray-500">{new Date(group.createdat).toLocaleDateString('pt-BR')}</td>
                            <td className="px-6 py-4 text-center">
                              <button
                                onClick={() => handleDeleteGroup(group.id)}
                                className="p-2 rounded-lg bg-red-50 text-red-600"
                                title="Excluir grupo"
                              >
                                <Trash2 size={16} />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'tickets' && (
              <div className="space-y-4">
                {loadingData ? (
                  <div className="text-center text-gray-400 py-10">Carregando...</div>
                ) : tickets.length === 0 ? (
                  <div className="text-center text-gray-400 py-10">Nenhum chamado encontrado.</div>
                ) : (
                  tickets.map(ticket => (
                    <div key={ticket.id} className="bg-white dark:bg-dark-900 p-6 rounded-2xl border border-gray-100 dark:border-dark-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div>
                        <h3 className="font-bold text-gray-900 dark:text-white">{ticket.subject}</h3>
                        <p className="text-sm text-gray-600 dark:text-gray-400">{ticket.message}</p>
                        <div className="flex items-center gap-3 text-xs text-gray-400 mt-3">
                          <span className="flex items-center gap-1"><Calendar size={12} /> {new Date(ticket.createdat).toLocaleDateString('pt-BR')}</span>
                          <span className="flex items-center gap-1"><Clock size={12} /> {new Date(ticket.createdat).toLocaleTimeString('pt-BR')}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm">Resolução indisponível</span>
                        <a href={`mailto:${ticket.email}`} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm">
                          <Mail size={16} /> Responder
                        </a>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            </>}
          </div>
        </div>
      </div>

    </>
  );
}
