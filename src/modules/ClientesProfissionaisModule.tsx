import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit2,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { usePanelStore } from '../store/usePanelStore';
import { Customer, Professional } from '../types/panel';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { ProfileAvatar3D } from '../components/shared/ProfileAvatar3D';
import { apiRequest } from '../utils/apiClient';
import { AuthUser } from '../store/useAuth';

interface PasswordResetItem {
  id: string;
  userId: string;
  role: string;
  identifier: string;
  userName: string;
  status: 'pendente' | 'concluido';
  createdAt: string;
}

export function ClientesProfissionaisModule() {
  const {
    state,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    addProfessional,
    updateProfessional,
    deleteProfessional,
    refreshFromServer,
  } = usePanelStore();

  const [tab, setTab] = useState<'clientes' | 'profissionais' | 'contas'>('clientes');
  const [search, setSearch] = useState('');

  // Server accounts & governance state
  const [serverUsers, setServerUsers] = useState<AuthUser[]>([]);
  const [passwordResets, setPasswordResets] = useState<PasswordResetItem[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [accountFilter, setAccountFilter] = useState<
    'all' | 'pending' | 'profissional' | 'cliente'
  >('all');
  const [accountFeedback, setAccountFeedback] = useState<string | null>(null);

  // Temporary password modal
  const [resetTarget, setResetTarget] = useState<{
    userId: string;
    name: string;
    username: string;
  } | null>(null);
  const [tempPassword, setTempPassword] = useState('');

  // Shared confirmation modal state
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadAccounts = useCallback(async () => {
    setLoadingAccounts(true);
    const res = await apiRequest<{
      users: AuthUser[];
      passwordResets: PasswordResetItem[];
    }>('/api/admin/users');
    if (res.ok && res.data) {
      setServerUsers(res.data.users);
      setPasswordResets(res.data.passwordResets);
    }
    setLoadingAccounts(false);
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const pendingApprovalsCount = useMemo(
    () =>
      serverUsers.filter((u) => u.role === 'profissional' && !u.approved).length +
      passwordResets.filter((r) => r.status === 'pendente').length,
    [serverUsers, passwordResets]
  );

  const userAvatarByEmailOrId = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of serverUsers) {
      if (u.avatarUrl) {
        map.set(u.id, u.avatarUrl);
        if (u.email) map.set(u.email.trim().toLowerCase(), u.avatarUrl);
      }
    }
    return map;
  }, [serverUsers]);

  const filteredServerUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return serverUsers.filter((u) => {
      if (accountFilter === 'pending' && !(u.role === 'profissional' && !u.approved)) {
        return false;
      }
      if (accountFilter === 'profissional' && u.role !== 'profissional') return false;
      if (accountFilter === 'cliente' && u.role !== 'cliente') return false;
      if (
        q &&
        !u.name.toLowerCase().includes(q) &&
        !u.username.toLowerCase().includes(q) &&
        !u.email.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [serverUsers, accountFilter, search]);

  const executeConfirm = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    await confirmState.onConfirm();
    setConfirmBusy(false);
    setConfirmState(null);
  };

  // Customer Modal
  const [custModalOpen, setCustModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [custForm, setCustForm] = useState({
    name: '',
    email: '',
    phone: '',
    document: '',
    city: '',
    segment: 'Novo' as Customer['segment'],
    notes: '',
  });

  // Professional Modal
  const [profModalOpen, setProfModalOpen] = useState(false);
  const [editingProf, setEditingProf] = useState<Professional | null>(null);
  const [profForm, setProfForm] = useState({
    name: '',
    role: '',
    email: '',
    phone: '',
    commissionRate: 0,
    active: true,
    notes: '',
  });

  const customerStats = useMemo(() => {
    const map = new Map<string, { orders: number; spent: number }>();
    state.orders
      .filter((o) => o.status !== 'Cancelado' && o.customerId)
      .forEach((o) => {
        const key = o.customerId!;
        const prev = map.get(key) ?? { orders: 0, spent: 0 };
        map.set(key, {
          orders: prev.orders + 1,
          spent: prev.spent + o.total,
        });
      });
    return map;
  }, [state.orders]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.customers.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [state.customers, search]);

  const filteredProfessionals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.professionals.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.role.toLowerCase().includes(q)
    );
  }, [state.professionals, search]);

  const openNewCustomer = () => {
    setEditingCustomer(null);
    setCustForm({
      name: '',
      email: '',
      phone: '',
      document: '',
      city: '',
      segment: 'Novo',
      notes: '',
    });
    setCustModalOpen(true);
  };

  const openEditCustomer = (c: Customer) => {
    setEditingCustomer(c);
    setCustForm({
      name: c.name,
      email: c.email,
      phone: c.phone,
      document: c.document,
      city: c.city,
      segment: c.segment,
      notes: c.notes,
    });
    setCustModalOpen(true);
  };

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!custForm.name.trim()) return;
    if (editingCustomer) updateCustomer(editingCustomer.id, custForm);
    else addCustomer(custForm);
    setCustModalOpen(false);
  };

  const openNewProf = () => {
    setEditingProf(null);
    setProfForm({
      name: '',
      role: '',
      email: '',
      phone: '',
      commissionRate: 0,
      active: true,
      notes: '',
    });
    setProfModalOpen(true);
  };

  const openEditProf = (p: Professional) => {
    setEditingProf(p);
    setProfForm({
      name: p.name,
      role: p.role,
      email: p.email,
      phone: p.phone,
      commissionRate: p.commissionRate,
      active: p.active,
      notes: p.notes,
    });
    setProfModalOpen(true);
  };

  const handleSaveProf = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profForm.name.trim()) return;
    if (editingProf) updateProfessional(editingProf.id, profForm);
    else addProfessional(profForm);
    setProfModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="ps-surface rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="inline-flex items-center p-1 rounded-xl bg-[#090B0F] border border-[#D4AF37]/16 self-start">
            <button
              type="button"
              onClick={() => setTab('clientes')}
              className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                tab === 'clientes'
                  ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                  : 'text-[#A8A296] hover:text-[#F4EFE6]'
              }`}
            >
              Clientes ({state.customers.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('profissionais')}
              className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                tab === 'profissionais'
                  ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                  : 'text-[#A8A296] hover:text-[#F4EFE6]'
              }`}
            >
              Profissionais ({state.professionals.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('contas');
                void loadAccounts();
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                tab === 'contas'
                  ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                  : 'text-[#A8A296] hover:text-[#F4EFE6]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Contas & Aprovações</span>
              {pendingApprovalsCount > 0 && (
                <span
                  className={`font-mono text-[11px] px-1.5 py-0.5 rounded-md ${
                    tab === 'contas'
                      ? 'bg-[#08090C]/20 text-[#08090C]'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {pendingApprovalsCount}
                </span>
              )}
            </button>
          </div>

          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#8D877D] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                tab === 'clientes'
                  ? 'Buscar cliente por nome, e-mail ou telefone...'
                  : tab === 'profissionais'
                  ? 'Buscar profissional por nome ou função...'
                  : 'Buscar conta por nome, @usuário ou e-mail...'
              }
              className="w-full ps-input rounded-xl pl-10 pr-3.5 py-2 text-sm"
            />
          </div>
        </div>

        {tab === 'contas' ? (
          <button
            type="button"
            onClick={() => void loadAccounts()}
            className="ps-outline-button inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loadingAccounts ? 'animate-spin' : ''}`} />
            <span>Atualizar contas</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={tab === 'clientes' ? openNewCustomer : openNewProf}
            className="ps-gold-button inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{tab === 'clientes' ? 'Novo Cliente' : 'Novo Profissional'}</span>
          </button>
        )}
      </div>

      {/* Tab: Clientes */}
      {tab === 'clientes' && (
        <>
          {state.customers.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Nenhum cliente cadastrado"
              description="Cadastre seus clientes para acompanhar histórico de pedidos reais, contatos e segmentação."
              actionLabel="Cadastrar primeiro cliente"
              onAction={openNewCustomer}
            />
          ) : filteredCustomers.length === 0 ? (
            <div className="ps-surface rounded-2xl p-10 text-center text-sm text-[#A8A296]">
              Nenhum cliente encontrado para a busca aplicada.
            </div>
          ) : (
            <div className="ps-surface rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b ps-hairline text-xs font-medium text-[#8D877D]">
                      <th className="py-3.5 px-5">Cliente</th>
                      <th className="py-3.5 px-4">Contato</th>
                      <th className="py-3.5 px-4">Segmento</th>
                      <th className="py-3.5 px-4 text-right">Pedidos</th>
                      <th className="py-3.5 px-4 text-right">Total Gasto</th>
                      <th className="py-3.5 px-5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04] text-sm">
                    {filteredCustomers.map((c) => {
                      const st = customerStats.get(c.id) ?? {
                        orders: 0,
                        spent: 0,
                      };
                      const custAvatar =
                        userAvatarByEmailOrId.get(c.id) ||
                        (c.email
                          ? userAvatarByEmailOrId.get(c.email.trim().toLowerCase())
                          : undefined);
                      return (
                        <tr key={c.id} className="hover:bg-white/[0.02]">
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-3">
                              <ProfileAvatar3D
                                src={custAvatar}
                                name={c.name}
                                role="cliente"
                                size="sm"
                                shape="circle"
                              />
                              <div className="min-w-0">
                                <div className="font-medium text-[#F4EFE6] truncate">
                                  {c.name}
                                </div>
                                <div className="text-xs text-[#8D877D] truncate">
                                  {c.city || c.document || 'Sem localização'}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs">
                            <div className="font-mono text-[#D5CFC4]">
                              {c.phone || '—'}
                            </div>
                            <div className="text-[#8D877D]">{c.email || '—'}</div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#E6C567]">
                            {c.segment}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                            {st.orders}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-[#F4EFE6] tabular-nums">
                            {formatCurrency(st.spent)}
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditCustomer(c)}
                                aria-label={`Editar ${c.name}`}
                                className="p-2 rounded-lg ps-outline-button"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmState({
                                    title: 'Excluir Cliente',
                                    description: `Deseja realmente remover o cadastro de "${c.name}"?`,
                                    confirmLabel: 'Excluir Cliente',
                                    danger: true,
                                    onConfirm: () => deleteCustomer(c.id),
                                  })
                                }
                                aria-label={`Excluir ${c.name}`}
                                className="p-2 rounded-lg border border-rose-500/25 text-rose-400 hover:bg-rose-500/10"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Tab: Profissionais */}
      {tab === 'profissionais' && (
        <>
          {state.professionals.length === 0 ? (
            <EmptyState
              icon={UserCheck}
              title="Nenhum profissional ou parceiro cadastrado"
              description="Gerencie vendedores, consultores, representantes ou profissionais vinculados aos pedidos da vitrine."
              actionLabel="Cadastrar profissional"
              onAction={openNewProf}
            />
          ) : filteredProfessionals.length === 0 ? (
            <div className="ps-surface rounded-2xl p-10 text-center text-sm text-[#A8A296]">
              Nenhum profissional encontrado para a busca aplicada.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredProfessionals.map((prof) => {
                const profAvatar =
                  userAvatarByEmailOrId.get(prof.id) ||
                  (prof.email
                    ? userAvatarByEmailOrId.get(prof.email.trim().toLowerCase())
                    : undefined);
                return (
                <div
                  key={prof.id}
                  className="ps-surface rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <ProfileAvatar3D
                          src={profAvatar}
                          name={prof.name}
                          role="profissional"
                          size="md"
                          shape="circle"
                          status={prof.active ? 'online' : 'offline'}
                        />
                        <div className="min-w-0">
                          <h3 className="font-display text-base font-semibold text-[#F4EFE6] truncate">
                            {prof.name}
                          </h3>
                          <p className="text-xs text-[#D4AF37] mt-0.5 truncate">
                            {prof.role}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateProfessional(prof.id, { active: !prof.active })
                        }
                        className={`text-xs px-2.5 py-1 rounded-lg ${
                          prof.active
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                            : 'bg-white/5 text-[#8D877D] border border-white/10'
                        }`}
                      >
                        {prof.active ? 'Ativo' : 'Inativo'}
                      </button>
                    </div>
                    <div className="mt-3 space-y-1 text-xs text-[#A8A296]">
                      <div>{prof.email || 'Sem e-mail'}</div>
                      <div className="font-mono">{prof.phone || 'Sem telefone'}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t ps-hairline">
                    <span className="font-mono text-xs text-[#D5CFC4] tabular-nums">
                      Comissão: {prof.commissionRate}%
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditProf(prof)}
                        className="p-2 rounded-lg ps-outline-button"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            title: 'Excluir Profissional',
                            description: `Deseja realmente remover "${prof.name}" do catálogo do painel?`,
                            confirmLabel: 'Excluir Profissional',
                            danger: true,
                            onConfirm: () => deleteProfessional(prof.id),
                          })
                        }
                        className="p-2 rounded-lg border border-rose-500/25 text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Tab: Contas & Aprovações */}
      {tab === 'contas' && (
        <div className="space-y-6">
          {accountFeedback && (
            <div className="px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
              {accountFeedback}
            </div>
          )}

          {/* Pending password reset requests */}
          {passwordResets.some((r) => r.status === 'pendente') && (
            <section className="ps-surface rounded-2xl p-5 space-y-3 border border-amber-500/25">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
                <KeyRound className="w-4 h-4" />
                <span>Solicitações de Recuperação de Senha Pendentes</span>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {passwordResets
                  .filter((r) => r.status === 'pendente')
                  .map((req) => (
                    <div
                      key={req.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="text-xs">
                        <div className="font-semibold text-[#F4EFE6]">
                          {req.userName}{' '}
                          <span className="font-mono text-[#E6C567]">@{req.identifier}</span>
                        </div>
                        <div className="text-[#8D877D]">
                          Perfil: {req.role} · Solicitado em {formatDateTime(req.createdAt)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setResetTarget({
                            userId: req.userId,
                            name: req.userName,
                            username: req.identifier,
                          });
                          setTempPassword('');
                        }}
                        className="ps-gold-button px-3.5 py-2 rounded-xl text-xs font-semibold self-start sm:self-auto"
                      >
                        Definir nova senha
                      </button>
                    </div>
                  ))}
              </div>
            </section>
          )}

          {/* Filter pills */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `Todas (${serverUsers.length})` },
                {
                  id: 'pending',
                  label: `Aguardando Aprovação (${
                    serverUsers.filter((u) => u.role === 'profissional' && !u.approved).length
                  })`,
                },
                {
                  id: 'profissional',
                  label: `Profissionais (${
                    serverUsers.filter((u) => u.role === 'profissional').length
                  })`,
                },
                {
                  id: 'cliente',
                  label: `Clientes (${serverUsers.filter((u) => u.role === 'cliente').length})`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setAccountFilter(f.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                  accountFilter === f.id
                    ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                    : 'ps-outline-button'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredServerUsers.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title="Nenhuma conta encontrada"
              description="Contas criadas por clientes e profissionais na tela de login aparecem aqui para governança e autorização do ADM."
            />
          ) : (
            <div className="ps-surface rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b ps-hairline text-xs font-medium text-[#8D877D]">
                      <th className="py-3.5 px-5">Conta</th>
                      <th className="py-3.5 px-4">Perfil</th>
                      <th className="py-3.5 px-4">Autorização</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-5 text-right">Governança ADM</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04] text-sm">
                    {filteredServerUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-white/[0.02]">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            <ProfileAvatar3D
                              src={u.avatarUrl}
                              name={u.name}
                              role={u.role}
                              size="sm"
                              shape="circle"
                              status={u.active ? 'online' : 'offline'}
                            />
                            <div className="min-w-0">
                              <div className="font-medium text-[#F4EFE6] truncate">
                                {u.name}
                              </div>
                              <div className="text-xs text-[#8D877D] truncate">
                                <span className="font-mono text-[#E6C567]">@{u.username}</span>
                                {u.email ? ` · ${u.email}` : ''}
                                {u.specialties ? ` · ${u.specialties}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs capitalize text-[#D5CFC4]">
                          {u.role}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          {u.role === 'profissional' ? (
                            u.approved ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Autorizado
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-amber-400">
                                Aguardando ADM
                              </span>
                            )
                          ) : (
                            <span className="text-[#8D877D]">Acesso Direto</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <span className={u.active ? 'text-emerald-400' : 'text-rose-400'}>
                            {u.active ? 'Ativa' : 'Desativada'}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {u.role === 'profissional' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmState({
                                    title: u.approved
                                      ? 'Revogar Acesso Profissional'
                                      : 'Autorizar Conta Profissional',
                                    description: u.approved
                                      ? `Deseja revogar a autorização do profissional ${u.name} (@${u.username})? A sessão ativa será encerrada imediatamente.`
                                      : `Deseja autorizar ${u.name} (@${u.username}) a acessar o Painel do Profissional?`,
                                    confirmLabel: u.approved
                                      ? 'Revogar Acesso'
                                      : 'Autorizar Profissional',
                                    danger: u.approved,
                                    onConfirm: async () => {
                                      const res = await apiRequest(
                                        `/api/admin/users/${u.id}/approve`,
                                        {
                                          method: 'PATCH',
                                          body: JSON.stringify({ approved: !u.approved }),
                                        }
                                      );
                                      if (res.ok) {
                                        setAccountFeedback(
                                          !u.approved
                                            ? `Conta profissional de ${u.name} autorizada.`
                                            : `Autorização de ${u.name} revogada.`
                                        );
                                        await loadAccounts();
                                        await refreshFromServer();
                                      }
                                    },
                                  })
                                }
                                className={
                                  u.approved
                                    ? 'px-3 py-1.5 rounded-lg text-xs border border-amber-500/30 text-amber-300 hover:bg-amber-500/10'
                                    : 'ps-gold-button px-3 py-1.5 rounded-lg text-xs font-semibold'
                                }
                              >
                                {u.approved ? 'Revogar' : 'Autorizar'}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  title: u.active ? 'Desativar Conta' : 'Reativar Conta',
                                  description: u.active
                                    ? `Desativar o acesso de ${u.name} (@${u.username})?`
                                    : `Reativar o acesso de ${u.name} (@${u.username})?`,
                                  confirmLabel: u.active ? 'Desativar' : 'Reativar',
                                  danger: u.active,
                                  onConfirm: async () => {
                                    const res = await apiRequest(
                                      `/api/admin/users/${u.id}/status`,
                                      {
                                        method: 'PATCH',
                                        body: JSON.stringify({ active: !u.active }),
                                      }
                                    );
                                    if (res.ok) {
                                      setAccountFeedback(
                                        `Status da conta ${u.name} atualizado.`
                                      );
                                      await loadAccounts();
                                    }
                                  },
                                })
                              }
                              title={u.active ? 'Desativar conta' : 'Reativar conta'}
                              className="p-2 rounded-lg ps-outline-button"
                            >
                              {u.active ? (
                                <XCircle className="w-3.5 h-3.5 text-rose-400" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setResetTarget({
                                  userId: u.id,
                                  name: u.name,
                                  username: u.username,
                                });
                                setTempPassword('');
                              }}
                              title="Redefinir senha"
                              className="p-2 rounded-lg ps-outline-button"
                            >
                              <KeyRound className="w-3.5 h-3.5 text-[#E6C567]" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal: Customer */}
      <Modal
        open={custModalOpen}
        onClose={() => setCustModalOpen(false)}
        title={editingCustomer ? 'Editar Cliente' : 'Cadastrar Cliente'}
      >
        <form onSubmit={handleSaveCustomer} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Nome Completo</span>
            <input
              type="text"
              required
              value={custForm.name}
              onChange={(e) => setCustForm({ ...custForm, name: e.target.value })}
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Telefone / WhatsApp</span>
              <input
                type="text"
                value={custForm.phone}
                onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">E-mail</span>
              <input
                type="email"
                value={custForm.email}
                onChange={(e) => setCustForm({ ...custForm, email: e.target.value })}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">CPF / CNPJ</span>
              <input
                type="text"
                value={custForm.document}
                onChange={(e) =>
                  setCustForm({ ...custForm, document: e.target.value })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Cidade / UF</span>
              <input
                type="text"
                value={custForm.city}
                onChange={(e) => setCustForm({ ...custForm, city: e.target.value })}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Segmento</span>
              <select
                value={custForm.segment}
                onChange={(e) =>
                  setCustForm({
                    ...custForm,
                    segment: e.target.value as Customer['segment'],
                  })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              >
                <option value="Novo">Novo</option>
                <option value="Recorrente">Recorrente</option>
                <option value="VIP">VIP</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Observações</span>
            <textarea
              rows={2}
              value={custForm.notes}
              onChange={(e) => setCustForm({ ...custForm, notes: e.target.value })}
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>

          <div className="flex items-center justify-end gap-3 pt-4 border-t ps-hairline">
            <button
              type="button"
              onClick={() => setCustModalOpen(false)}
              className="ps-outline-button px-4 py-2 rounded-xl text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="ps-gold-button px-5 py-2 rounded-xl text-sm font-semibold"
            >
              Salvar Cliente
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Professional */}
      <Modal
        open={profModalOpen}
        onClose={() => setProfModalOpen(false)}
        title={editingProf ? 'Editar Profissional' : 'Cadastrar Profissional'}
      >
        <form onSubmit={handleSaveProf} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Nome</span>
              <input
                type="text"
                required
                value={profForm.name}
                onChange={(e) => setProfForm({ ...profForm, name: e.target.value })}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Função / Especialidade</span>
              <input
                type="text"
                required
                value={profForm.role}
                onChange={(e) => setProfForm({ ...profForm, role: e.target.value })}
                placeholder="Ex: Consultor de Vendas"
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Telefone</span>
              <input
                type="text"
                value={profForm.phone}
                onChange={(e) => setProfForm({ ...profForm, phone: e.target.value })}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">E-mail</span>
              <input
                type="email"
                value={profForm.email}
                onChange={(e) => setProfForm({ ...profForm, email: e.target.value })}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Comissão (%)</span>
              <input
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={profForm.commissionRate}
                onChange={(e) =>
                  setProfForm({
                    ...profForm,
                    commissionRate: Number(e.target.value) || 0,
                  })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>
          </div>

          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={profForm.active}
              onChange={(e) =>
                setProfForm({ ...profForm, active: e.target.checked })
              }
              className="w-4 h-4 accent-[#D4AF37]"
            />
            <span className="text-sm text-[#D5CFC4]">Profissional ativo</span>
          </label>

          <div className="flex items-center justify-end gap-3 pt-4 border-t ps-hairline">
            <button
              type="button"
              onClick={() => setProfModalOpen(false)}
              className="ps-outline-button px-4 py-2 rounded-xl text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="ps-gold-button px-5 py-2 rounded-xl text-sm font-semibold"
            >
              Salvar Profissional
            </button>
          </div>
        </form>
      </Modal>
      {/* Modal: Reset User Password */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="Redefinir Senha de Acesso"
        subtitle={
          resetTarget ? `${resetTarget.name} (@${resetTarget.username})` : undefined
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!resetTarget || tempPassword.length < 6) return;
            const target = resetTarget;
            const pwd = tempPassword;
            setResetTarget(null);
            setConfirmState({
              title: 'Confirmar Redefinição de Senha',
              description: `Definir nova senha temporária para ${target.name} (@${target.username})? As sessões ativas deste usuário serão encerradas.`,
              confirmLabel: 'Confirmar Redefinição',
              onConfirm: async () => {
                const res = await apiRequest(
                  `/api/admin/users/${target.userId}/reset-password`,
                  {
                    method: 'POST',
                    body: JSON.stringify({ newPassword: pwd }),
                  }
                );
                if (res.ok) {
                  setAccountFeedback(
                    `Senha de ${target.name} redefinida com sucesso.`
                  );
                  await loadAccounts();
                }
              },
            });
          }}
          className="space-y-4"
        >
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">
              Nova senha temporária (mín. 6 caracteres)
            </span>
            <input
              type="text"
              required
              minLength={6}
              value={tempPassword}
              onChange={(e) => setTempPassword(e.target.value)}
              placeholder="Digite a nova senha temporária"
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
            />
          </label>
          <div className="flex justify-end gap-3 pt-4 border-t ps-hairline">
            <button
              type="button"
              onClick={() => setResetTarget(null)}
              className="ps-outline-button px-4 py-2 rounded-xl text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="ps-gold-button px-5 py-2 rounded-xl text-sm font-semibold"
            >
              Prosseguir
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        onConfirm={executeConfirm}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirmar'}
        danger={confirmState?.danger}
        busy={confirmBusy}
      />
    </div>
  );
}
