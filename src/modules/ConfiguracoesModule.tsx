import React, { useEffect, useState } from 'react';
import {
  Download,
  Film,
  KeyRound,
  LogOut,
  Palette,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
  UserCog,
} from 'lucide-react';
import { STUDIO_ASSETS, usePanelStore } from '../store/usePanelStore';
import { TemasAparenciaModule } from './TemasAparenciaModule';
import { SegurancaAutenticacaoSection } from '../components/security/SegurancaAutenticacaoSection';
import { AppIdentityAdminSection } from '../components/settings/AppIdentityAdminSection';
import { ProfileAvatar3D } from '../components/shared/ProfileAvatar3D';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useAuth } from '../store/useAuth';
import { resolveAvatarUrl } from '../utils/avatar';
import { uploadToStorage } from '../utils/storageUpload';
import {
  INITIAL_UPLOAD_STATUS,
  UploadStatusBanner,
  UploadStatusState,
} from '../components/ui/UploadStatusBanner';

export function ConfiguracoesModule() {
  const {
    user,
    updateProfile,
    changePassword,
    logout,
    storageAuthenticated,
    storageNotice,
  } = useAuth();
  const {
    state,
    configSection,
    setConfigSection,
    updateAccount,
    importStateJson,
    resetPanelState,
  } = usePanelStore();
  const isAdmin = user?.role === 'admin';
  const activeSubTab = isAdmin ? configSection : 'conta';

  const [form, setForm] = useState(state.account);
  const [formDirty, setFormDirty] = useState(false);
  const [avatarUpload, setAvatarUpload] = useState<UploadStatusState>(
    INITIAL_UPLOAD_STATUS
  );
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [confirmPwdModalOpen, setConfirmPwdModalOpen] = useState(false);
  const [pwdFeedback, setPwdFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);
  const [savingBusy, setSavingBusy] = useState(false);

  useEffect(() => {
    if (!formDirty) {
      setForm(state.account);
    }
  }, [state.account, formDirty]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setConfirmSaveOpen(true);
  };

  const executeSaveProfile = async () => {
    setSavingBusy(true);
    updateAccount(form);
    const res = await updateProfile({
      name: form.ownerName,
      email: form.email,
      phone: form.phone,
      document: form.companyDocument,
      avatarUrl: form.avatarUrl,
    });
    setSavingBusy(false);
    setConfirmSaveOpen(false);
    if (res.ok) {
      setFormDirty(false);
      setAvatarUpload(INITIAL_UPLOAD_STATUS);
    }
    setFeedback(
      res.ok
        ? { type: 'ok', msg: 'Configurações da conta e servidor salvas com sucesso.' }
        : { type: 'err', msg: res.error || 'Falha ao sincronizar conta no servidor.' }
    );
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleRequestPasswordChange = (e: React.FormEvent) => {
    e.preventDefault();
    setPwdFeedback(null);
    if (newPassword.length < 6) {
      setPwdFeedback({
        type: 'err',
        msg: 'A nova senha deve ter pelo menos 6 caracteres.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdFeedback({
        type: 'err',
        msg: 'A confirmação da nova senha não coincide.',
      });
      return;
    }
    setConfirmPwdModalOpen(true);
  };

  const executePasswordChange = async () => {
    setSavingBusy(true);
    const res = await changePassword(currentPassword, newPassword);
    setSavingBusy(false);
    setConfirmPwdModalOpen(false);
    if (res.ok) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwdFeedback({
        type: 'ok',
        msg: 'Senha administrativa atualizada com sucesso.',
      });
    } else {
      setPwdFeedback({
        type: 'err',
        msg: res.error || 'Não foi possível alterar a senha.',
      });
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setAvatarUpload({
      status: 'uploading',
      progress: 5,
      message: `Enviando "${file.name}" para sua pasta privada...`,
    });

    const res = await uploadToStorage({
      bucket: 'user-uploads',
      file,
      folder: 'avatars',
      allowVideo: false,
      onProgress: (progress) =>
        setAvatarUpload((prev) => ({
          ...prev,
          progress,
        })),
    });

    if (!res.ok || !res.url) {
      setAvatarUpload({
        status: 'error',
        progress: 0,
        message: res.error || 'Não foi possível enviar a foto.',
      });
      return;
    }

    setFormDirty(true);
    setForm((prev) => ({ ...prev, avatarUrl: res.url! }));
    setAvatarUpload({
      status: 'success',
      progress: 100,
      message: 'Foto privada enviada com URL assinada. Clique em "Salvar Configurações" para confirmar.',
    });
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `backup-painel-souza-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const res = importStateJson(reader.result);
        if (res.ok) {
          setFeedback({
            type: 'ok',
            msg: 'Backup restaurado com sucesso.',
          });
        } else {
          setFeedback({
            type: 'err',
            msg: res.error || 'Erro ao importar backup.',
          });
        }
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Prominent Sub-navigation inside Configurações (ADM Exclusive) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 max-w-6xl">
        <button
          type="button"
          onClick={() => setConfigSection('conta')}
          className={`text-left p-4 rounded-2xl border transition-all flex items-center gap-3.5 min-h-[68px] ${
            activeSubTab === 'conta'
              ? 'ps-surface border-[#D4AF37] shadow-[0_12px_28px_-14px_rgba(212,175,55,0.35)]'
              : 'ps-surface-subtle border-[#D4AF37]/16 hover:border-[#D4AF37]/40'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              activeSubTab === 'conta'
                ? 'bg-[#D4AF37] text-[#090A0D]'
                : 'bg-[#D4AF37]/10 text-[#E6C567]'
            }`}
          >
            <UserCog className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#F4EFE6]">
              Conta e Perfil
            </div>
            <div className="text-xs text-[#8D877D] truncate">
              Perfil ADM, senha e backup JSON
            </div>
          </div>
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setConfigSection('seguranca')}
            className={`text-left p-4 rounded-2xl border transition-all flex items-center gap-3.5 min-h-[68px] ${
              activeSubTab === 'seguranca'
                ? 'ps-surface border-[#D4AF37] shadow-[0_12px_28px_-14px_rgba(212,175,55,0.35)]'
                : 'ps-surface-subtle border-[#D4AF37]/16 hover:border-[#D4AF37]/40'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                activeSubTab === 'seguranca'
                  ? 'bg-[#D4AF37] text-[#090A0D]'
                  : 'bg-[#D4AF37]/10 text-[#E6C567]'
              }`}
            >
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#F4EFE6]">
                Segurança e Autenticação
              </div>
              <div className="text-xs text-[#8D877D] truncate">
                Bloqueio, sessões, 2FA e Passkeys
              </div>
            </div>
          </button>
        )}

        {isAdmin && (
          <button
            type="button"
            onClick={() => setConfigSection('temas')}
            className={`text-left p-4 rounded-2xl border transition-all flex items-center gap-3.5 min-h-[68px] ${
              activeSubTab === 'temas'
                ? 'ps-surface border-[#D4AF37] shadow-[0_12px_28px_-14px_rgba(212,175,55,0.35)]'
                : 'ps-surface-subtle border-[#D4AF37]/16 hover:border-[#D4AF37]/40'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                activeSubTab === 'temas'
                  ? 'bg-[#D4AF37] text-[#090A0D]'
                  : 'bg-[#D4AF37]/10 text-[#E6C567]'
              }`}
            >
              <Palette className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#F4EFE6]">
                Temas e Aparência
              </div>
              <div className="text-xs text-[#8D877D] truncate">
                Temas prontos, cores, efeitos 3D e perfis
              </div>
            </div>
          </button>
        )}

        {isAdmin && (
          <button
            type="button"
            onClick={() => setConfigSection('abertura')}
            className={`text-left p-4 rounded-2xl border transition-all flex items-center gap-3.5 min-h-[68px] ${
              activeSubTab === 'abertura'
                ? 'ps-surface border-[#D4AF37] shadow-[0_12px_28px_-14px_rgba(212,175,55,0.35)]'
                : 'ps-surface-subtle border-[#D4AF37]/25 hover:border-[#D4AF37]/50'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                activeSubTab === 'abertura'
                  ? 'bg-[#D4AF37] text-[#090A0D]'
                  : 'bg-[#D4AF37]/14 text-[#E6C567]'
              }`}
            >
              <Film className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold tracking-wide text-[#F4EFE6]">
                ABERTURA CINEMATOGRÁFICA
              </div>
              <div className="text-xs text-[#8D877D] truncate">
                Estilos 3D, modelos, efeitos e prévia
              </div>
            </div>
          </button>
        )}

        {isAdmin && (
          <button
            type="button"
            onClick={() => setConfigSection('identidade')}
            className={`text-left p-4 rounded-2xl border transition-all flex items-center gap-3.5 min-h-[68px] ${
              activeSubTab === 'identidade'
                ? 'ps-surface border-[#D4AF37] shadow-[0_12px_28px_-14px_rgba(212,175,55,0.35)]'
                : 'ps-surface-subtle border-[#D4AF37]/25 hover:border-[#D4AF37]/50'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                activeSubTab === 'identidade'
                  ? 'bg-[#D4AF37] text-[#090A0D]'
                  : 'bg-[#D4AF37]/14 text-[#E6C567]'
              }`}
            >
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold tracking-wide text-[#F4EFE6]">
                IDENTIDADE DO APLICATIVO
              </div>
              <div className="text-xs text-[#8D877D] truncate">
                Nome, subtítulo, logotipo e login
              </div>
            </div>
          </button>
        )}
      </div>

      {isAdmin && activeSubTab === 'seguranca' ? (
        <SegurancaAutenticacaoSection />
      ) : isAdmin && activeSubTab === 'identidade' ? (
        <AppIdentityAdminSection />
      ) : isAdmin && (activeSubTab === 'temas' || activeSubTab === 'abertura') ? (
        <TemasAparenciaModule />
      ) : (
        <div className="space-y-6 max-w-5xl">
          {/* Account Profile Form */}
          <form onSubmit={handleSave} className="ps-surface rounded-2xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b ps-hairline">
          <ProfileAvatar3D
            src={resolveAvatarUrl(form.avatarUrl, 'admin')}
            name={form.ownerName}
            role="admin"
            size="xl"
            shape="rounded"
            status="online"
          />
          <div className="space-y-2 flex-1">
            <h2 className="font-display text-lg font-semibold text-[#F4EFE6]">
              Minha Conta e Perfil Administrativo
            </h2>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="ps-outline-button inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {avatarUpload.status === 'uploading'
                    ? 'Enviando...'
                    : 'Alterar foto'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  disabled={avatarUpload.status === 'uploading'}
                  onChange={(e) => void handleAvatarUpload(e)}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setAvatarUpload(INITIAL_UPLOAD_STATUS);
                  setFormDirty(true);
                  setForm((prev) => ({ ...prev, avatarUrl: STUDIO_ASSETS.avatarSouza }));
                }}
                className="ps-outline-button px-3.5 py-2 rounded-xl text-xs font-medium"
              >
                Restaurar retrato padrão
              </button>
            </div>
            <UploadStatusBanner state={avatarUpload} />
            {!storageAuthenticated && storageNotice && (
              <p className="text-[11px] text-amber-300">{storageNotice}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Nome do Responsável</span>
            <input
              type="text"
              required
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Cargo / Função</span>
            <input
              type="text"
              value={form.roleTitle}
              onChange={(e) => setForm({ ...form, roleTitle: e.target.value })}
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">E-mail Administrativo</span>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Telefone / WhatsApp</span>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="DDD + número"
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">CPF / CNPJ da Empresa</span>
            <input
              type="text"
              value={form.companyDocument}
              onChange={(e) =>
                setForm({ ...form, companyDocument: e.target.value })
              }
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
            />
          </label>
        </div>

        {/* Alert & Security Preferences */}
        <div className="pt-4 border-t ps-hairline space-y-3">
          <div className="text-xs font-medium text-[#E6C567] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" />
            <span>Alertas Automáticos e Segurança</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.notifyLowStock}
                onChange={(e) =>
                  setForm({ ...form, notifyLowStock: e.target.checked })
                }
                className="w-4 h-4 accent-[#D4AF37]"
              />
              <span className="text-sm text-[#D5CFC4]">
                Alertar quando estoque atingir o mínimo
              </span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.notifyNewOrders}
                onChange={(e) =>
                  setForm({ ...form, notifyNewOrders: e.target.checked })
                }
                className="w-4 h-4 accent-[#D4AF37]"
              />
              <span className="text-sm text-[#D5CFC4]">
                Notificar ao registrar novos pedidos
              </span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.notifySupportTickets}
                onChange={(e) =>
                  setForm({ ...form, notifySupportTickets: e.target.checked })
                }
                className="w-4 h-4 accent-[#D4AF37]"
              />
              <span className="text-sm text-[#D5CFC4]">
                Notificar novos chamados de atendimento
              </span>
            </label>

            {isAdmin && (
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => setConfigSection('seguranca')}
                  className="text-xs font-medium text-[#E6C567] hover:text-[#FFF0BE] underline underline-offset-4 transition-colors"
                >
                  Acessar Central de Segurança e Autenticação →
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t ps-hairline">
          <div className="text-xs">
            {feedback && (
              <span
                className={
                  feedback.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'
                }
              >
                {feedback.msg}
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={avatarUpload.status === 'uploading'}
            className="ps-gold-button px-5 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50"
          >
            Salvar Configurações
          </button>
        </div>
      </form>

      {/* Server Password Change */}
      <form
        onSubmit={handleRequestPasswordChange}
        className="ps-surface rounded-2xl p-6 space-y-5"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F4EFE6]">
          <KeyRound className="w-4 h-4 text-[#E6C567]" />
          <span>Alterar Senha do Administrador</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Senha Atual</span>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Nova Senha</span>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Confirmar Nova Senha</span>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t ps-hairline">
          <div className="text-xs">
            {pwdFeedback && (
              <span
                className={
                  pwdFeedback.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'
                }
              >
                {pwdFeedback.msg}
              </span>
            )}
          </div>
          <button
            type="submit"
            className="ps-outline-button px-4 py-2 rounded-xl text-xs font-semibold"
          >
            Atualizar Senha ADM
          </button>
        </div>
      </form>

      {/* Data Backup & Restore */}
      <section className="ps-surface rounded-2xl p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-semibold text-[#F4EFE6]">
            Backup, Portabilidade e Sessão
          </h3>
          <p className="text-xs text-[#8D877D] mt-0.5">
            Exporte todos os cadastros, pedidos e movimentações em arquivo JSON ou encerre sua sessão administrativa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            className="ps-outline-button inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium"
          >
            <Download className="w-4 h-4 text-[#E6C567]" />
            <span>Exportar Backup (.json)</span>
          </button>

          <label className="ps-outline-button inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium cursor-pointer">
            <Upload className="w-4 h-4 text-[#E6C567]" />
            <span>Importar Backup (.json)</span>
            <input
              type="file"
              accept="application/json"
              onChange={handleImportBackup}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium border border-rose-500/30 text-rose-400 hover:bg-rose-500/10"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Limpar dados do painel</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmLogoutOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium border border-amber-500/30 text-amber-300 hover:bg-amber-500/10 ml-auto"
          >
            <LogOut className="w-4 h-4" />
            <span>Encerrar Sessão</span>
          </button>
        </div>
      </section>

      <ConfirmModal
        open={confirmSaveOpen}
        onClose={() => setConfirmSaveOpen(false)}
        onConfirm={executeSaveProfile}
        title="Confirmar Alterações de Perfil"
        description="Deseja salvar e sincronizar os dados e preferências do administrador?"
        confirmLabel="Salvar Alterações"
        busy={savingBusy}
      />

      <ConfirmModal
        open={confirmPwdModalOpen}
        onClose={() => setConfirmPwdModalOpen(false)}
        onConfirm={executePasswordChange}
        title="Confirmar Troca de Senha"
        description="Sua senha administrativa será atualizada no servidor e outras sessões serão encerradas."
        confirmLabel="Alterar Senha"
        busy={savingBusy}
      />

      <ConfirmModal
        open={confirmLogoutOpen}
        onClose={() => setConfirmLogoutOpen(false)}
        onConfirm={() => void logout()}
        title="Encerrar Sessão Administrativa"
        description="Deseja sair do Painel Administrativo PS? Será necessário informar e-mail e senha para acessar novamente."
        confirmLabel="Sair do Painel"
        danger
      />

      <Modal
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        title="Confirmar Limpeza do Painel"
        subtitle="Esta ação remove todos os registros armazenados no painel."
      >
        <div className="space-y-4">
          <p className="text-sm text-[#D5CFC4]">
            Deseja realmente limpar todos os produtos, pedidos, clientes e lançamentos financeiros armazenados no painel? Recomenda-se exportar um backup JSON antes.
          </p>
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setConfirmResetOpen(false)}
              className="ps-outline-button px-4 py-2 rounded-xl text-sm"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                resetPanelState();
                setConfirmResetOpen(false);
              }}
              className="px-4 py-2 rounded-xl text-sm font-semibold bg-rose-600 hover:bg-rose-500 text-white"
            >
              Confirmar Limpeza
            </button>
          </div>
        </div>
      </Modal>
        </div>
      )}
    </div>
  );
}
