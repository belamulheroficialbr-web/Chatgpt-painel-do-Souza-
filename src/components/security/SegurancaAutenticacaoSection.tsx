import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Fingerprint,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../store/useAuth';
import { apiRequest } from '../../utils/apiClient';
import { ConfirmModal } from '../ui/ConfirmModal';

type LoginRole = 'admin' | 'cliente' | 'profissional';

type SuspiciousEventType =
  | 'failed_attempt'
  | 'lockout_triggered'
  | 'blocked_while_locked'
  | 'origin_spray_lockout'
  | 'distributed_shield_lockout'
  | 'recovered_after_lock';

interface SecurityOverviewResponse {
  progressiveLockout: {
    active: boolean;
    attemptsBeforeFirstLock: number;
    durationsSeconds: number[];
    originSprayThreshold: number;
    decayWindowMinutes: number;
    activePrimaryLocks: number;
    activeOriginLocks: number;
    activeDistributedShields: number;
    totalTrackedEvents: number;
  };
  portalCounts: Record<
    LoginRole,
    {
      activeLocks: number;
      suspiciousEvents: number;
      lastEventAt: string | null;
    }
  >;
  auditEvents: Array<{
    id: string;
    timestamp: string;
    event: SuspiciousEventType;
    loginType: LoginRole;
    identifierMasked: string;
    originTag: string;
    userAgent: string;
    attemptCount: number;
    lockLevel: number;
    lockSeconds: number;
  }>;
  sessions: Array<{
    sessionPrefix: string;
    userName: string;
    userIdentifier: string;
    userRole: LoginRole;
    createdAt: string;
    expiresAt: string;
    isCurrent: boolean;
  }>;
  authCapabilities: {
    supabaseAuthConfigured: boolean;
    adminUserIdConfigured: boolean;
    passkeysImplemented: boolean;
    twoFactorImplemented: boolean;
  };
}

function formatDateTimePt(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatDurationStep(secs: number): string {
  if (secs < 60) return `${secs}s`;
  return `${Math.round(secs / 60)} min`;
}

function roleLabel(role: LoginRole): string {
  if (role === 'admin') return 'Painel ADM';
  if (role === 'profissional') return 'Profissional';
  return 'Cliente';
}

function eventLabel(event: SuspiciousEventType): {
  text: string;
  tone: string;
} {
  switch (event) {
    case 'lockout_triggered':
      return {
        text: 'Bloqueio acionado',
        tone: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
      };
    case 'blocked_while_locked':
      return {
        text: 'Tentativa durante bloqueio',
        tone: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
      };
    case 'origin_spray_lockout':
      return {
        text: 'Pulverização por origem',
        tone: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
      };
    case 'distributed_shield_lockout':
      return {
        text: 'Escudo distribuído',
        tone: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
      };
    case 'recovered_after_lock':
      return {
        text: 'Acesso legítimo recuperado',
        tone: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
      };
    default:
      return {
        text: 'Tentativa incorreta',
        tone: 'bg-white/5 text-[#D5CFC4] border-white/15',
      };
  }
}

export function SegurancaAutenticacaoSection() {
  const { renewSession, logout } = useAuth();
  const [data, setData] = useState<SecurityOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [sessionBusy, setSessionBusy] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<
    { type: 'one'; prefix: string; label: string } | { type: 'others' } | null
  >(null);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  const loadOverview = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    setError('');
    const res = await apiRequest<SecurityOverviewResponse>(
      '/api/admin/security/overview'
    );
    if (isManual) setRefreshing(false);
    setLoading(false);
    if (!res.ok || !res.data) {
      setError(
        res.error || 'Não foi possível carregar os dados da central de segurança.'
      );
      return;
    }
    setData(res.data);
  }, []);

  useEffect(() => {
    void loadOverview(false);
  }, [loadOverview]);

  const handleRotateCurrentToken = async () => {
    setSessionBusy(true);
    setActionMsg(null);
    const res = await renewSession();
    setSessionBusy(false);
    if (!res.ok) {
      setActionMsg({
        type: 'err',
        text: res.error || 'Falha ao renovar token da sessão atual.',
      });
      return;
    }
    setActionMsg({
      type: 'ok',
      text: 'Token da sessão atual rotacionado e validade estendida por 7 dias.',
    });
    void loadOverview(false);
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    setSessionBusy(true);
    setActionMsg(null);
    const body =
      revokeTarget.type === 'others'
        ? { revokeOthers: true }
        : { sessionPrefix: revokeTarget.prefix };
    const res = await apiRequest<{ ok: boolean; revokedCount: number }>(
      '/api/admin/security/revoke-session',
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    );
    setSessionBusy(false);
    setRevokeTarget(null);
    if (!res.ok) {
      setActionMsg({
        type: 'err',
        text: res.error || 'Não foi possível revogar a sessão selecionada.',
      });
      return;
    }
    setActionMsg({
      type: 'ok',
      text:
        res.data?.revokedCount && res.data.revokedCount > 1
          ? `${res.data.revokedCount} sessões encerradas no servidor.`
          : 'Sessão encerrada com sucesso no servidor.',
    });
    void loadOverview(false);
  };

  if (loading && !data) {
    return (
      <div className="ps-surface rounded-2xl p-6 max-w-5xl">
        <div className="flex items-center gap-3 text-sm text-[#D5CFC4]">
          <RefreshCw className="w-4 h-4 animate-spin text-[#D4AF37]" />
          <span>Carregando status real de segurança e autenticação...</span>
        </div>
      </div>
    );
  }

  const lockout = data?.progressiveLockout;
  const otherSessionsCount =
    data?.sessions.filter((s) => !s.isCurrent).length ?? 0;

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header Banner */}
      <section className="ps-surface rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/35 flex items-center justify-center shrink-0 text-[#E6C567]">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F4EFE6]">
              Central de Segurança e Autenticação
            </h2>
            <p className="text-xs text-[#A8A296] mt-0.5 leading-relaxed">
              Monitoramento real de bloqueio progressivo, proteção por perfil, sessões ativas e histórico sem exposição de senhas.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={() => void loadOverview(true)}
          className="ps-outline-button inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Atualizando...' : 'Atualizar dados'}</span>
        </button>
      </section>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300"
        >
          {error}
        </div>
      )}

      {actionMsg && (
        <div
          role="status"
          className={`px-4 py-3 rounded-xl border text-xs ${
            actionMsg.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {actionMsg.text}
        </div>
      )}

      {/* 1. Progressive Login Lockout Status (Active Server Protection) */}
      <section className="ps-surface rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b ps-hairline">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-[#E6C567]" />
            <h3 className="font-display text-base font-semibold text-[#F4EFE6]">
              Bloqueio Progressivo de Login
            </h3>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            {lockout?.active ? 'Ativo no servidor' : 'Inativo'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="ps-surface-subtle rounded-xl p-3.5 border border-[#D4AF37]/15">
            <div className="text-[11px] text-[#8D877D]">Gatilho inicial</div>
            <div className="text-base font-semibold text-[#F4EFE6] mt-1">
              {lockout?.attemptsBeforeFirstLock ?? 3} tentativas incorretas
            </div>
          </div>

          <div className="ps-surface-subtle rounded-xl p-3.5 border border-[#D4AF37]/15">
            <div className="text-[11px] text-[#8D877D]">Bloqueios ativos agora</div>
            <div className="text-base font-semibold text-[#E6C567] mt-1 font-mono tabular-nums">
              {lockout?.activePrimaryLocks ?? 0}
            </div>
          </div>

          <div className="ps-surface-subtle rounded-xl p-3.5 border border-[#D4AF37]/15">
            <div className="text-[11px] text-[#8D877D]">Origens / escudos ativos</div>
            <div className="text-base font-semibold text-[#F4EFE6] mt-1 font-mono tabular-nums">
              {(lockout?.activeOriginLocks ?? 0) +
                (lockout?.activeDistributedShields ?? 0)}
            </div>
          </div>

          <div className="ps-surface-subtle rounded-xl p-3.5 border border-[#D4AF37]/15">
            <div className="text-[11px] text-[#8D877D]">Eventos registrados</div>
            <div className="text-base font-semibold text-[#F4EFE6] mt-1 font-mono tabular-nums">
              {lockout?.totalTrackedEvents ?? 0}
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-black/30 border border-[#D4AF37]/15 p-4 space-y-2.5">
          <div className="text-xs font-medium text-[#D5CFC4]">
            Escalonamento automático configurado (persistido em servidor, sem bloqueio permanente):
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(lockout?.durationsSeconds ?? [30, 120, 300, 900, 1800]).map(
              (secs, index) => (
                <span
                  key={secs}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono bg-[#D4AF37]/10 text-[#F3D578] border border-[#D4AF37]/25"
                >
                  <span className="text-[10px] text-[#A8A296]">N{index + 1}</span>
                  <span>{formatDurationStep(secs)}</span>
                </span>
              )
            )}
          </div>
          <p className="text-[11px] text-[#8D877D] leading-relaxed">
            Persistência por conta e origem da requisição, recuperação automática após autenticação legítima, isolamento contra bloqueios provocados por terceiros e proteção anti-pulverização após {lockout?.originSprayThreshold ?? 12} falhas da mesma origem (decaimento em {lockout?.decayWindowMinutes ?? 120} min).
          </p>
        </div>
      </section>

      {/* 2. Access Protection Across ADM, Clientes & Profissionais */}
      <section className="ps-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Shield className="w-4 h-4 text-[#E6C567]" />
          <h3 className="font-display text-base font-semibold text-[#F4EFE6]">
            Proteção por Perfil de Acesso
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Painel ADM */}
          <div className="ps-surface-subtle rounded-xl p-4 border border-[#D4AF37]/20 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#F4EFE6]">Painel ADM</span>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Protegido
              </span>
            </div>
            <ul className="space-y-1.5 text-xs text-[#A8A296]">
              <li>
                • Verificação:{' '}
                <span className="text-[#D5CFC4]">
                  {data?.authCapabilities.supabaseAuthConfigured &&
                  data?.authCapabilities.adminUserIdConfigured
                    ? 'Supabase Auth + ADM vinculado'
                    : 'E-mail e senha criptografada (scrypt)'}
                </span>
              </li>
              <li>• Bloqueio progressivo após 3 erros</li>
              <li>• Mensagens uniformes sem expor e-mail ADM</li>
            </ul>
            <div className="pt-2 border-t ps-hairline flex items-center justify-between text-[11px] text-[#8D877D]">
              <span>Bloqueios ativos: {data?.portalCounts.admin.activeLocks ?? 0}</span>
              <span>Eventos: {data?.portalCounts.admin.suspiciousEvents ?? 0}</span>
            </div>
          </div>

          {/* Clientes */}
          <div className="ps-surface-subtle rounded-xl p-4 border border-[#D4AF37]/20 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#F4EFE6]">Clientes</span>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Protegido
              </span>
            </div>
            <ul className="space-y-1.5 text-xs text-[#A8A296]">
              <li>• Usuário e senha com hash scrypt individual</li>
              <li>• Bloqueio progressivo após 3 erros</li>
              <li>• Resposta uniforme sem revelar contas existentes</li>
            </ul>
            <div className="pt-2 border-t ps-hairline flex items-center justify-between text-[11px] text-[#8D877D]">
              <span>Bloqueios ativos: {data?.portalCounts.cliente.activeLocks ?? 0}</span>
              <span>Eventos: {data?.portalCounts.cliente.suspiciousEvents ?? 0}</span>
            </div>
          </div>

          {/* Profissionais */}
          <div className="ps-surface-subtle rounded-xl p-4 border border-[#D4AF37]/20 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#F4EFE6]">Profissionais</span>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Protegido
              </span>
            </div>
            <ul className="space-y-1.5 text-xs text-[#A8A296]">
              <li>• Usuário e senha scrypt + autorização prévia ADM</li>
              <li>• Bloqueio progressivo após 3 erros</li>
              <li>• Resposta uniforme sem revelar cadastros</li>
            </ul>
            <div className="pt-2 border-t ps-hairline flex items-center justify-between text-[11px] text-[#8D877D]">
              <span>
                Bloqueios ativos: {data?.portalCounts.profissional.activeLocks ?? 0}
              </span>
              <span>
                Eventos: {data?.portalCounts.profissional.suspiciousEvents ?? 0}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Real Session Management */}
      <section className="ps-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b ps-hairline">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-4 h-4 text-[#E6C567]" />
            <div>
              <h3 className="font-display text-base font-semibold text-[#F4EFE6]">
                Gerenciamento de Sessões
              </h3>
              <p className="text-xs text-[#8D877D]">
                Recursos ativos: rotação/renovação do token atual, listagem de sessões válidas e revogação no servidor.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={sessionBusy}
              onClick={() => void handleRotateCurrentToken()}
              className="ps-outline-button inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#E6C567]" />
              <span>Renovar token atual</span>
            </button>

            {otherSessionsCount > 0 && (
              <button
                type="button"
                disabled={sessionBusy}
                onClick={() => setRevokeTarget({ type: 'others' })}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-amber-500/35 text-amber-300 hover:bg-amber-500/10 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Encerrar outras ({otherSessionsCount})</span>
              </button>
            )}

            <button
              type="button"
              disabled={sessionBusy}
              onClick={() => setConfirmLogoutOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-rose-500/35 text-rose-300 hover:bg-rose-500/10 disabled:opacity-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Encerrar sessão atual</span>
            </button>
          </div>
        </div>

        {data && data.sessions.length > 0 ? (
          <div className="space-y-2.5">
            {data.sessions.map((session) => (
              <div
                key={session.sessionPrefix}
                className="ps-surface-subtle rounded-xl p-3.5 border border-[#D4AF37]/15 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <UserCheck className="w-4 h-4 text-[#E6C567] shrink-0" />
                    <span className="text-sm font-medium text-[#F4EFE6]">
                      {session.userName}
                    </span>
                    <span className="text-xs text-[#8D877D]">
                      ({session.userIdentifier})
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#D4AF37]/12 text-[#E6C567] border border-[#D4AF37]/25">
                      {roleLabel(session.userRole)}
                    </span>
                    {session.isCurrent && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        Sessão atual
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#8D877D] font-mono">
                    <span>ID #{session.sessionPrefix}</span>
                    <span>Início: {formatDateTimePt(session.createdAt)}</span>
                    <span>Expira: {formatDateTimePt(session.expiresAt)}</span>
                  </div>
                </div>

                {!session.isCurrent && (
                  <button
                    type="button"
                    disabled={sessionBusy}
                    onClick={() =>
                      setRevokeTarget({
                        type: 'one',
                        prefix: session.sessionPrefix,
                        label: `${session.userName} (${roleLabel(session.userRole)})`,
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 shrink-0 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Revogar</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#8D877D]">
            Nenhuma sessão ativa encontrada além da solicitação atual.
          </p>
        )}

        <p className="text-[11px] text-[#8D877D]">
          Nota de transparência: o servidor não registra geolocalização ou impressão digital de dispositivo nas sessões armazenadas; apenas usuário, perfil, identificador resumido do token e validade são mantidos.
        </p>
      </section>

      {/* 4. Planned Future Authentication Features (Honest Status, Not Simulated) */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="ps-surface rounded-2xl p-5 space-y-3 border border-white/10">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-[#A8A296]">
                <Fingerprint className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#F4EFE6]">
                  Biometria e Passkeys
                </h3>
                <p className="text-[11px] text-[#8D877D]">
                  WebAuthn / FIDO2 por dispositivo
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-white/[0.06] text-[#D5CFC4] border border-white/15 shrink-0">
              Futura implementação
            </span>
          </div>
          <p className="text-xs text-[#A8A296] leading-relaxed">
            O cadastro e login com biometria (Face ID, Touch ID, Windows Hello ou chaves físicas) será integrado em uma atualização futura. Este recurso ainda não está ativo no sistema.
          </p>
        </div>

        <div className="ps-surface rounded-2xl p-5 space-y-3 border border-white/10">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-[#A8A296]">
                <Smartphone className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#F4EFE6]">
                  Autenticação em Duas Etapas (2FA)
                </h3>
                <p className="text-[11px] text-[#8D877D]">
                  Código temporário (TOTP)
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-white/[0.06] text-[#D5CFC4] border border-white/15 shrink-0">
              Futura implementação
            </span>
          </div>
          <p className="text-xs text-[#A8A296] leading-relaxed">
            A validação adicional via aplicativo autenticador (2FA/TOTP) está prevista para implementação futura. Nenhuma cobrança ou verificação em duas etapas fictícia é simulada nesta versão.
          </p>
        </div>
      </section>

      {/* 5. Suspicious Activity History (Only rendered when real records are available) */}
      {data && data.auditEvents.length > 0 ? (
        <section className="ps-surface rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-4 h-4 text-[#E6C567]" />
              <div>
                <h3 className="font-display text-base font-semibold text-[#F4EFE6]">
                  Histórico de Tentativas e Atividades Suspeitas
                </h3>
                <p className="text-xs text-[#8D877D]">
                  Registros reais do servidor sem armazenamento de senhas ({data.auditEvents.length} mais recentes).
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#D4AF37]/15">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-black/40 text-[#8D877D] border-b ps-hairline">
                  <th className="py-2.5 px-3 font-medium">Data e Hora</th>
                  <th className="py-2.5 px-3 font-medium">Evento</th>
                  <th className="py-2.5 px-3 font-medium">Acesso</th>
                  <th className="py-2.5 px-3 font-medium">Identificador</th>
                  <th className="py-2.5 px-3 font-medium">Origem</th>
                  <th className="py-2.5 px-3 font-medium">Tentativa / Bloqueio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {data.auditEvents.map((ev) => {
                  const badge = eventLabel(ev.event);
                  return (
                    <tr key={ev.id} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#D5CFC4] whitespace-nowrap">
                        {formatDateTimePt(ev.timestamp)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-medium border ${badge.tone}`}
                        >
                          {badge.text}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[#F4EFE6] whitespace-nowrap">
                        {roleLabel(ev.loginType)}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#D5CFC4] whitespace-nowrap">
                        {ev.identifierMasked}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#8D877D] whitespace-nowrap">
                        {ev.originTag}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#D5CFC4] whitespace-nowrap">
                        #{ev.attemptCount}
                        {ev.lockSeconds > 0
                          ? ` · Nível ${ev.lockLevel} (${formatDurationStep(ev.lockSeconds)})`
                          : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="ps-surface-subtle rounded-2xl p-5 border border-[#D4AF37]/15 flex items-center gap-3 text-xs text-[#8D877D]">
          <Activity className="w-4 h-4 text-[#D4AF37]/75 shrink-0" />
          <span>
            Histórico de tentativas e atividades suspeitas indisponível porque ainda não há ocorrências registradas no servidor.
          </span>
        </section>
      )}

      <ConfirmModal
        open={revokeTarget !== null}
        onClose={() => setRevokeTarget(null)}
        onConfirm={() => void handleConfirmRevoke()}
        title={
          revokeTarget?.type === 'others'
            ? 'Encerrar Outras Sessões'
            : 'Revogar Sessão Selecionada'
        }
        description={
          revokeTarget?.type === 'others'
            ? 'Todas as outras sessões ativas no servidor serão desconectadas imediatamente, mantendo apenas a sua sessão atual.'
            : `Deseja desconectar imediatamente a sessão de ${
                revokeTarget?.type === 'one' ? revokeTarget.label : ''
              }?`
        }
        confirmLabel="Confirmar Encerramento"
        danger
        busy={sessionBusy}
      />

      <ConfirmModal
        open={confirmLogoutOpen}
        onClose={() => setConfirmLogoutOpen(false)}
        onConfirm={() => void logout()}
        title="Encerrar Sessão Atual"
        description="Deseja sair do Painel Administrativo PS? Será necessário informar e-mail e senha para entrar novamente."
        confirmLabel="Sair do Painel"
        danger
      />
    </div>
  );
}
