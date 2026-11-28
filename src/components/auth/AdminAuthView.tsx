import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { BELA_MULHER_ASSETS } from '../../config/belaMulher';
import { useAuth } from '../../store/useAuth';
import { usePanelStore } from '../../store/usePanelStore';
import { useRouter } from '../../store/useRouter';
import { apiRequest } from '../../utils/apiClient';
import { resolveAdminEmblemUrl } from '../../utils/avatar';
import { ProfileAvatar3D } from '../shared/ProfileAvatar3D';
import { ResilientImage } from '../ui/ResilientImage';
import { useLoginLockTimer } from '../../hooks/useLoginLockTimer';
import { AdminFullScreenGoldBackdrop } from './AdminFullScreenGoldBackdrop';
import { AdminGoldWaveBanner } from './AdminGoldWaveBanner';
import { LoginLockBanner } from './LoginLockBanner';

type AdminAuthScreen = 'login' | 'recover';

export function AdminAuthView() {
  const {
    needsAdminSetup,
    adminEmailHint,
    setupAdmin,
    login,
    requestRecovery,
  } = useAuth();
  const { state } = usePanelStore();
  const { navigate } = useRouter();

  const [screen, setScreen] = useState<AdminAuthScreen>('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Login State (Email authentication preserved)
  const [loginEmail, setLoginEmail] = useState(adminEmailHint);
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // First-Run Admin Setup State (Preserved)
  const [setupName, setSetupName] = useState('Souza');
  const [setupEmail, setSetupEmail] = useState(adminEmailHint);
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');

  // Recover State (Preserved)
  const [recoverIdentifier, setRecoverIdentifier] = useState('');
  const [adminAvatar, setAdminAvatar] = useState('');

  const {
    isLocked,
    formattedCountdown,
    lockLevel,
    attemptsRemaining,
    syncFromLoginOutcome,
  } = useLoginLockTimer('admin', loginEmail);

  useEffect(() => {
    setScreen('login');
    setError('');
    setSuccessMsg('');
    setLoginPassword('');
    setLoginEmail(adminEmailHint);
    setSetupEmail(adminEmailHint);
  }, [adminEmailHint]);

  useEffect(() => {
    let active = true;
    apiRequest<{ adminBrandAvatarUrl?: string }>('/api/storefront').then((res) => {
      if (active && res.ok && res.data?.adminBrandAvatarUrl) {
        setAdminAvatar(res.data.adminBrandAvatarUrl);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const clearFeedback = () => {
    setError('');
    setSuccessMsg('');
  };

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    clearFeedback();
    if (setupPassword !== setupConfirm) {
      setError('A confirmação de senha não confere.');
      return;
    }
    setBusy(true);
    const res = await setupAdmin({
      email: setupEmail,
      name: setupName,
      password: setupPassword,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Erro ao configurar acesso ADM.');
      return;
    }
    navigate('/adm', { replace: true });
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
      loginType: 'admin',
      email: loginEmail,
      password: loginPassword,
    });
    setBusy(false);
    syncFromLoginOutcome(res);
    if (!res.ok) {
      setError(res.error || 'Falha na autenticação.');
      return;
    }
    navigate('/adm', { replace: true });
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    clearFeedback();
    setBusy(true);
    const res = await requestRecovery({
      role: 'admin',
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

      {/* Center Stage: Single Premium Login Card */}
      <main className="w-full max-w-[460px] sm:max-w-[520px] mx-auto my-4 sm:my-6 relative z-10">
        <div className="ps-adm-card rounded-2xl overflow-hidden relative">
          {/* Top specular gold edge */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#F8E49D]/70 to-transparent z-20"
          />

          {/* Bespoke Bela Mulher + 3D Gold PS Photography */}
          <div className="relative aspect-[16/9] w-full bg-[#090B0F] overflow-hidden">
            <ResilientImage
              src={BELA_MULHER_ASSETS.admHeroBanner}
              alt={`${state.brandConfig.appName || 'BELA MULHER'} · Login`}
              className="w-full h-full object-cover object-center"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080A0F]/95 via-[#080A0F]/25 to-black/25"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 px-5 sm:px-7 pb-3.5 flex items-center gap-3">
              <ProfileAvatar3D
                src={state.brandConfig.logoUrl || resolveAdminEmblemUrl(adminAvatar)}
                name={state.brandConfig.loginTitle || 'BELA MULHER'}
                role="admin"
                size="sm"
                shape="rounded"
              />
              <div className="min-w-0">
                <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight ps-gold-text truncate">
                  {state.brandConfig.loginTitle || 'BELA MULHER'}
                </h1>
                <p className="text-xs text-[#E6C567] font-medium tracking-wider">
                  {state.brandConfig.appSubtitle || 'Salão & Estética'}
                </p>
              </div>
            </div>
          </div>

          {/* Minimal Form Body */}
          <div className="p-5 sm:p-7 space-y-5 bg-[#06070A]/40">
            <LoginLockBanner
              isLocked={screen === 'login' && !needsAdminSetup && isLocked}
              formattedCountdown={formattedCountdown}
              lockLevel={lockLevel}
              error={error}
              attemptsRemaining={
                screen === 'login' && !needsAdminSetup
                  ? attemptsRemaining
                  : undefined
              }
            />

            {successMsg && (
              <div
                role="status"
                className="px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300"
              >
                {successMsg}
              </div>
            )}

            {screen === 'login' &&
              (needsAdminSetup ? (
                <form onSubmit={handleSetupAdmin} className="space-y-4">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[#D5CFC4]">
                      Nome
                    </span>
                    <input
                      type="text"
                      required
                      disabled={busy}
                      value={setupName}
                      onChange={(e) => setSetupName(e.target.value)}
                      className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm min-h-[46px]"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[#D5CFC4]">
                      Usuário
                    </span>
                    <input
                      type="email"
                      required
                      disabled={busy}
                      value={setupEmail}
                      onChange={(e) => setSetupEmail(e.target.value)}
                      className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm min-h-[46px]"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-[#D5CFC4]">
                        Senha
                      </span>
                      <input
                        type="password"
                        required
                        minLength={6}
                        disabled={busy}
                        value={setupPassword}
                        onChange={(e) => setSetupPassword(e.target.value)}
                        className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm min-h-[46px]"
                      />
                    </label>
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-[#D5CFC4]">
                        Confirmar senha
                      </span>
                      <input
                        type="password"
                        required
                        minLength={6}
                        disabled={busy}
                        value={setupConfirm}
                        onChange={(e) => setSetupConfirm(e.target.value)}
                        className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm min-h-[46px]"
                      />
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full ps-gold-button min-h-[48px] py-3 rounded-xl text-sm font-semibold tracking-wide"
                  >
                    {busy ? 'Ativando...' : 'Entrar'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLogin} className="space-y-4">
                  <label
                    htmlFor="adm-login-email"
                    className="block space-y-1.5"
                  >
                    <span className="text-xs font-medium text-[#D5CFC4]">
                      Usuário
                    </span>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#D4AF37]/75 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="adm-login-email"
                        type="email"
                        required
                        autoComplete="email"
                        disabled={busy}
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="admin@seudominio.com"
                        className="w-full ps-input rounded-xl pl-10 pr-3.5 py-2.5 text-sm min-h-[46px]"
                      />
                    </div>
                  </label>

                  <label
                    htmlFor="adm-login-password"
                    className="block space-y-1.5"
                  >
                    <span className="text-xs font-medium text-[#D5CFC4]">
                      Senha
                    </span>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#D4AF37]/75 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="adm-login-password"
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

                    <div className="flex justify-center">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setRecoverIdentifier(loginEmail);
                          setScreen('recover');
                          clearFeedback();
                        }}
                        className="min-h-[44px] px-3 text-xs font-medium text-[#E6C567] hover:text-[#FFF0BE] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]/60 rounded-lg"
                      >
                        Redefinir senha
                      </button>
                    </div>
                  </div>
                </form>
              ))}

            {screen === 'recover' && (
              <form onSubmit={handleRecover} className="space-y-4">
                <label
                  htmlFor="adm-recover-email"
                  className="block space-y-1.5"
                >
                  <span className="text-xs font-medium text-[#D5CFC4]">
                    Usuário
                  </span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#D4AF37]/75 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="adm-recover-email"
                      type="email"
                      required
                      autoComplete="email"
                      disabled={busy}
                      value={recoverIdentifier}
                      onChange={(e) => setRecoverIdentifier(e.target.value)}
                      placeholder="admin@seudominio.com"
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

      {/* Exclusive 3D Metallic Gold Wave & Luminous Particle Banner Below Card */}
      <section className="w-full max-w-5xl mx-auto relative z-10">
        <AdminGoldWaveBanner />
      </section>
    </div>
  );
}
