import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, User } from 'lucide-react';
import { BELA_MULHER_ASSETS, BELA_MULHER_BRAND } from '../../config/belaMulher';
import { AuthRole, useAuth } from '../../store/useAuth';
import { useRouter } from '../../store/useRouter';
import { usePanelStore } from '../../store/usePanelStore';
import { ProfileAvatar3D } from '../shared/ProfileAvatar3D';
import { ResilientImage } from '../ui/ResilientImage';
import { useLoginLockTimer } from '../../hooks/useLoginLockTimer';
import { AdminAuthView } from './AdminAuthView';
import { AdminFullScreenGoldBackdrop } from './AdminFullScreenGoldBackdrop';
import { AdminGoldWaveBanner } from './AdminGoldWaveBanner';
import { LoginLockBanner } from './LoginLockBanner';

type AuthScreen = 'login' | 'register' | 'recover';

interface AuthPortalProps {
  initialRole: AuthRole;
}

const PROFILE_VISUALS: Record<
  Exclude<AuthRole, 'admin'>,
  {
    heroImage: string;
    imageAlt: string;
    registerLinkLabel: string;
    registerSubmitLabel: string;
  }
> = {
  cliente: {
    heroImage: BELA_MULHER_ASSETS.clienteHeroBanner,
    imageAlt: 'Bela Mulher · Área do Cliente',
    registerLinkLabel: 'Criar conta',
    registerSubmitLabel: 'Concluir cadastro',
  },
  profissional: {
    heroImage: BELA_MULHER_ASSETS.profissionalHeroBanner,
    imageAlt: 'Bela Mulher · Portal do Profissional',
    registerLinkLabel: 'Solicitar cadastro',
    registerSubmitLabel: 'Enviar cadastro',
  },
};

export function AuthPortal({ initialRole }: AuthPortalProps) {
  if (initialRole === 'admin') {
    return <AdminAuthView />;
  }
  return <StandardAuthPortal role={initialRole} />;
}

function StandardAuthPortal({
  role,
}: {
  role: Exclude<AuthRole, 'admin'>;
}) {
  const { login, register, requestRecovery } = useAuth();
  const { navigate } = useRouter();
  const { state } = usePanelStore();
  const profile = PROFILE_VISUALS[role];
  const dynamicTitle = `${state.brandConfig.appName || 'BELA MULHER'} · ${
    role === 'cliente' ? 'Área do Cliente' : 'Profissional'
  }`;

  const [screen, setScreen] = useState<AuthScreen>('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Login State (Preserved username + password authentication)
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Register State (Cliente or Profissional, locked to `role`)
  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regSpecialties, setRegSpecialties] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  // Recover State (locked to `role`)
  const [recoverIdentifier, setRecoverIdentifier] = useState('');

  const {
    isLocked,
    formattedCountdown,
    lockLevel,
    attemptsRemaining,
    syncFromLoginOutcome,
  } = useLoginLockTimer(role, loginUsername);

  useEffect(() => {
    setScreen('login');
    setError('');
    setSuccessMsg('');
    setLoginPassword('');
    setRegPassword('');
  }, [role]);

  const clearFeedback = () => {
    setError('');
    setSuccessMsg('');
  };

  useEffect(() => {
    if (!isLocked && error.startsWith('Muitas tentativas incorretas')) {
      setError('');
    }
  }, [isLocked, error]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || isLocked) return;
    clearFeedback();
    setBusy(true);
    const res = await login({
      loginType: role,
      username: loginUsername,
      password: loginPassword,
    });
    setBusy(false);
    syncFromLoginOutcome(res);
    if (!res.ok) {
      setError(res.error || 'Falha na autenticação.');
      return;
    }
    navigate(role === 'profissional' ? '/profissional' : '/cliente', {
      replace: true,
    });
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    clearFeedback();
    setBusy(true);
    const res = await register({
      role,
      name: regName,
      username: regUsername,
      email: regEmail,
      phone: regPhone,
      specialties: role === 'profissional' ? regSpecialties : undefined,
      password: regPassword,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Não foi possível concluir o cadastro.');
      return;
    }
    if (res.pendingApproval) {
      setSuccessMsg(
        res.message ||
          'Cadastro profissional recebido. O administrador precisa autorizar sua conta antes do primeiro acesso.'
      );
      setScreen('login');
      return;
    }
    navigate('/cliente', { replace: true });
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    clearFeedback();
    setBusy(true);
    const res = await requestRecovery({
      role,
      identifier: recoverIdentifier,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Erro ao solicitar recuperação.');
      return;
    }
    setSuccessMsg(res.message || 'Solicitação registrada.');
  };

  return (
    <div className="min-h-screen bg-[#040507] text-[#F4EFE6] flex flex-col justify-between px-4 py-5 sm:px-6 sm:py-8 lg:py-10 relative overflow-x-hidden isolate">
      {/* Full-Viewport 3D Animated Gold Waves, Luminous Particles & Reflections */}
      <AdminFullScreenGoldBackdrop />

      {/* Subtle return link */}
      <div className="w-full max-w-5xl mx-auto relative z-10 flex items-center justify-start">
        <button
          type="button"
          disabled={busy}
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-2 text-xs font-medium text-[#A8A296] hover:text-[#F3D578] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]/60 rounded-lg"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Início</span>
        </button>
      </div>

      {/* Center Stage: Single Translucent Obsidian & Gold Login Card */}
      <main className="w-full max-w-[460px] sm:max-w-[520px] mx-auto my-4 sm:my-6 relative z-10">
        <div className="ps-adm-card rounded-2xl overflow-hidden relative">
          {/* Top specular gold edge */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#F8E49D]/70 to-transparent z-20"
          />

          {/* Bespoke Profile Hero Image */}
          <div className="relative aspect-[16/9] w-full bg-[#090B0F] overflow-hidden">
            <ResilientImage
              src={profile.heroImage}
              alt={profile.imageAlt}
              className="w-full h-full object-cover object-top"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080A0F]/95 via-[#080A0F]/25 to-black/25"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 px-5 sm:px-7 pb-3.5 flex items-center gap-3">
              <ProfileAvatar3D
                src={profile.heroImage}
                name={dynamicTitle}
                role={role}
                size="sm"
                shape="rounded"
              />
              <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight ps-gold-text">
                {dynamicTitle}
              </h1>
            </div>
          </div>

          {/* Translucent Form Body */}
          <div className="p-5 sm:p-7 space-y-5 bg-[#06070A]/40">
            <LoginLockBanner
              isLocked={screen === 'login' && isLocked}
              formattedCountdown={formattedCountdown}
              lockLevel={lockLevel}
              error={error}
              attemptsRemaining={screen === 'login' ? attemptsRemaining : undefined}
            />

            {successMsg && (
              <div
                role="status"
                className="px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300"
              >
                {successMsg}
              </div>
            )}

            {/* SCREEN 1: ENTRAR */}
            {screen === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <label
                  htmlFor={`${role}-login-username`}
                  className="block space-y-1.5"
                >
                  <span className="text-xs font-medium text-[#D5CFC4]">
                    Usuário
                  </span>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#D4AF37]/75 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id={`${role}-login-username`}
                      type="text"
                      required
                      autoComplete="username"
                      disabled={busy}
                      value={loginUsername}
                      onChange={(e) => setLoginUsername(e.target.value)}
                      placeholder="seu.usuario"
                      className="w-full ps-input rounded-xl pl-10 pr-3.5 py-2.5 text-sm min-h-[46px]"
                    />
                  </div>
                </label>

                <label
                  htmlFor={`${role}-login-password`}
                  className="block space-y-1.5"
                >
                  <span className="text-xs font-medium text-[#D5CFC4]">
                    Senha
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#D4AF37]/75 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id={`${role}-login-password`}
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      disabled={busy}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full ps-input rounded-xl pl-10 pr-11 py-2.5 text-sm min-h-[46px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword ? 'Ocultar senha' : 'Mostrar senha'
                      }
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#8D877D] hover:text-[#F3D578] transition-colors"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </label>

                <div className="pt-1 space-y-3">
                  <button
                    type="submit"
                    disabled={busy || isLocked}
                    className="w-full ps-gold-button min-h-[48px] py-3 rounded-xl text-sm font-semibold tracking-wide disabled:opacity-55 disabled:cursor-not-allowed"
                  >
                    {isLocked
                      ? `Acesso bloqueado (${formattedCountdown})`
                      : busy
                        ? 'Entrando...'
                        : 'Entrar'}
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setRecoverIdentifier(loginUsername);
                        setScreen('recover');
                        clearFeedback();
                      }}
                      className="min-h-[44px] px-2 text-xs font-medium text-[#E6C567] hover:text-[#FFF0BE] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]/60 rounded-lg"
                    >
                      Redefinir senha
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setScreen('register');
                        clearFeedback();
                      }}
                      className="min-h-[44px] px-2 text-xs font-medium text-[#A8A296] hover:text-[#F3D578] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]/60 rounded-lg"
                    >
                      {profile.registerLinkLabel}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* SCREEN 2: CADASTRAR (Strictly locked to current profile) */}
            {screen === 'register' && (
              <form onSubmit={handleRegister} className="space-y-3.5">
                {role === 'profissional' && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 text-xs text-[#F3D578]">
                    Contas profissionais dependem de aprovação do administrador antes do primeiro acesso.
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#D5CFC4]">
                      Nome completo
                    </span>
                    <input
                      type="text"
                      required
                      disabled={busy}
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      className="w-full ps-input rounded-xl px-3.5 py-2 text-sm min-h-[44px]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#D5CFC4]">
                      Usuário
                    </span>
                    <input
                      type="text"
                      required
                      minLength={3}
                      disabled={busy}
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="ex: maria.silva"
                      className="w-full ps-input rounded-xl px-3.5 py-2 text-sm min-h-[44px]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#D5CFC4]">
                      E-mail
                    </span>
                    <input
                      type="email"
                      disabled={busy}
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      className="w-full ps-input rounded-xl px-3.5 py-2 text-sm min-h-[44px]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#D5CFC4]">
                      Telefone / WhatsApp
                    </span>
                    <input
                      type="text"
                      disabled={busy}
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      className="w-full ps-input rounded-xl px-3.5 py-2 text-sm font-mono min-h-[44px]"
                    />
                  </label>
                </div>

                {role === 'profissional' && (
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#D5CFC4]">
                      Especialidades
                    </span>
                    <input
                      type="text"
                      required
                      disabled={busy}
                      value={regSpecialties}
                      onChange={(e) => setRegSpecialties(e.target.value)}
                      placeholder="Ex: Estética Facial, Terapia Capilar, Maquiagem"
                      className="w-full ps-input rounded-xl px-3.5 py-2 text-sm min-h-[44px]"
                    />
                  </label>
                )}

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#D5CFC4]">
                    Senha
                  </span>
                  <div className="relative">
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      disabled={busy}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full ps-input rounded-xl pl-3.5 pr-11 py-2 text-sm min-h-[44px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword((prev) => !prev)}
                      aria-label={
                        showRegPassword ? 'Ocultar senha' : 'Mostrar senha'
                      }
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#8D877D] hover:text-[#F3D578] transition-colors"
                    >
                      {showRegPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </label>

                <div className="pt-1 space-y-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full ps-gold-button min-h-[48px] py-3 rounded-xl text-sm font-semibold tracking-wide"
                  >
                    {busy ? 'Criando conta...' : profile.registerSubmitLabel}
                  </button>

                  <div className="flex justify-center">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setScreen('login');
                        clearFeedback();
                      }}
                      className="min-h-[44px] px-3 text-xs font-medium text-[#A8A296] hover:text-[#F3D578] transition-colors inline-flex items-center gap-1.5 rounded-lg"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Voltar ao login</span>
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* SCREEN 3: REDEFINIR SENHA */}
            {screen === 'recover' && (
              <form onSubmit={handleRecover} className="space-y-4">
                <label
                  htmlFor={`${role}-recover-identifier`}
                  className="block space-y-1.5"
                >
                  <span className="text-xs font-medium text-[#D5CFC4]">
                    Usuário ou E-mail
                  </span>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#D4AF37]/75 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id={`${role}-recover-identifier`}
                      type="text"
                      required
                      disabled={busy}
                      value={recoverIdentifier}
                      onChange={(e) => setRecoverIdentifier(e.target.value)}
                      placeholder="seu.usuario ou e-mail"
                      className="w-full ps-input rounded-xl pl-10 pr-3.5 py-2.5 text-sm min-h-[46px]"
                    />
                  </div>
                </label>

                <div className="pt-1 space-y-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full ps-gold-button min-h-[48px] py-3 rounded-xl text-sm font-semibold tracking-wide"
                  >
                    {busy ? 'Enviando...' : 'Redefinir senha'}
                  </button>

                  <div className="flex justify-center">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setScreen('login');
                        clearFeedback();
                      }}
                      className="min-h-[44px] px-3 text-xs font-medium text-[#A8A296] hover:text-[#F3D578] transition-colors inline-flex items-center gap-1.5 rounded-lg"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Voltar ao login</span>
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>

      {/* Harmonized 3D Metallic Gold Wave Foreground Accent Below Card */}
      <section className="w-full max-w-5xl mx-auto relative z-10">
        <AdminGoldWaveBanner />
      </section>
    </div>
  );
}
