import React, { useEffect, useState } from 'react';
import { LogOut, RotateCcw, Shield, Upload } from 'lucide-react';
import { useAuth } from '../../store/useAuth';
import { useRouter } from '../../store/useRouter';
import { STUDIO_ASSETS } from '../../store/usePanelStore';
import { uploadToStorage } from '../../utils/storageUpload';
import { ConfirmModal } from '../ui/ConfirmModal';
import { ResilientImage } from '../ui/ResilientImage';
import { ProfileAvatar3D } from './ProfileAvatar3D';
import {
  INITIAL_UPLOAD_STATUS,
  UploadStatusBanner,
  UploadStatusState,
} from '../ui/UploadStatusBanner';

export function PortalAccountSettings() {
  const {
    user,
    storageAuthenticated,
    storageNotice,
    updateProfile,
    changePassword,
    logout,
  } = useAuth();
  const { navigate } = useRouter();

  const [form, setForm] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    document: user?.document || '',
    city: user?.city || '',
    bio: user?.bio || '',
    specialties: user?.specialties || '',
    avatarUrl: user?.avatarUrl || '',
    bannerUrl: user?.bannerUrl || STUDIO_ASSETS.vitrineBanner,
    notifyOrders: user?.preferences.notifyOrders ?? true,
    notifyAppointments: user?.preferences.notifyAppointments ?? true,
    notifyMessages: user?.preferences.notifyMessages ?? true,
  });

  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );
  const [confirmAction, setConfirmAction] = useState<
    null | 'profile' | 'password' | 'logout'
  >(null);
  const [busy, setBusy] = useState(false);
  const [bannerUpload, setBannerUpload] = useState<UploadStatusState>(
    INITIAL_UPLOAD_STATUS
  );
  const [avatarUpload, setAvatarUpload] = useState<UploadStatusState>(
    INITIAL_UPLOAD_STATUS
  );

  useEffect(() => {
    if (!user) return;
    setForm({
      name: user.name,
      email: user.email,
      phone: user.phone,
      document: user.document,
      city: user.city,
      bio: user.bio,
      specialties: user.specialties,
      avatarUrl: user.avatarUrl,
      bannerUrl: user.bannerUrl || STUDIO_ASSETS.vitrineBanner,
      notifyOrders: user.preferences.notifyOrders,
      notifyAppointments: user.preferences.notifyAppointments,
      notifyMessages: user.preferences.notifyMessages,
    });
  }, [user]);

  const handleImagePick = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'avatarUrl' | 'bannerUrl'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const setUpload = field === 'bannerUrl' ? setBannerUpload : setAvatarUpload;
    setUpload({
      status: 'uploading',
      progress: 5,
      message: `Enviando "${file.name}" para sua pasta privada...`,
    });

    const res = await uploadToStorage({
      bucket: 'user-uploads',
      file,
      folder: field === 'bannerUrl' ? 'banners' : 'avatars',
      allowVideo: false,
      onProgress: (progress) =>
        setUpload((prev) => ({
          ...prev,
          progress,
        })),
    });

    if (!res.ok || !res.url) {
      setUpload({
        status: 'error',
        progress: 0,
        message: res.error || 'Não foi possível enviar a imagem.',
      });
      return;
    }

    setForm((prev) => ({ ...prev, [field]: res.url! }));
    setUpload({
      status: 'success',
      progress: 100,
      message:
        field === 'bannerUrl'
          ? 'Banner enviado com URL assinada privada. Clique em "Salvar Alterações" para aplicar.'
          : 'Foto enviada com URL assinada privada. Clique em "Salvar Alterações" para aplicar.',
    });
  };

  const executeConfirmedAction = async () => {
    setBusy(true);
    setFeedback(null);

    if (confirmAction === 'profile') {
      const res = await updateProfile({
        name: form.name,
        email: form.email,
        phone: form.phone,
        document: form.document,
        city: form.city,
        bio: form.bio,
        specialties: form.specialties,
        avatarUrl: form.avatarUrl,
        bannerUrl: form.bannerUrl,
        preferences: {
          notifyOrders: form.notifyOrders,
          notifyAppointments: form.notifyAppointments,
          notifyMessages: form.notifyMessages,
        },
      });
      setFeedback(
        res.ok
          ? { type: 'ok', msg: 'Perfil e preferências atualizados com sucesso.' }
          : { type: 'err', msg: res.error || 'Erro ao salvar perfil.' }
      );
    } else if (confirmAction === 'password') {
      if (pwdForm.newPassword !== pwdForm.confirmPassword) {
        setFeedback({ type: 'err', msg: 'A confirmação da nova senha não confere.' });
      } else {
        const res = await changePassword(
          pwdForm.currentPassword,
          pwdForm.newPassword
        );
        if (res.ok) {
          setFeedback({ type: 'ok', msg: 'Senha alterada com segurança.' });
          setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
        } else {
          setFeedback({ type: 'err', msg: res.error || 'Erro ao alterar senha.' });
        }
      }
    } else if (confirmAction === 'logout') {
      await logout();
      navigate('/', { replace: true });
    }

    setBusy(false);
    setConfirmAction(null);
  };

  if (!user) return null;

  return (
    <div className="space-y-6 max-w-5xl">
      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {/* Visual Identity: Banner & Avatar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setConfirmAction('profile');
        }}
        className="ps-surface rounded-2xl overflow-hidden"
      >
        <div className="relative h-44 bg-[#090B0F]">
          <ResilientImage
            src={form.bannerUrl}
            alt="Banner do perfil"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0D0F14] via-black/35 to-transparent" />
          <label className="absolute top-4 right-4 ps-outline-button inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer bg-black/60 backdrop-blur-sm">
            <Upload className="w-3.5 h-3.5 text-[#E6C567]" />
            <span>
              {bannerUpload.status === 'uploading' ? 'Enviando...' : 'Alterar banner'}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={bannerUpload.status === 'uploading'}
              onChange={(e) => void handleImagePick(e, 'bannerUrl')}
              className="hidden"
            />
          </label>
        </div>

        <div className="p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 -mt-14 relative z-10">
            <ProfileAvatar3D
              src={form.avatarUrl}
              name={form.name}
              role={user.role}
              size="xl"
              shape="rounded"
              status="online"
            />
            <div className="pt-2 sm:pt-6 flex flex-wrap items-center gap-2.5">
              <label className="ps-outline-button inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#E6C567]" />
                <span>
                  {avatarUpload.status === 'uploading'
                    ? 'Enviando...'
                    : 'Enviar foto da galeria'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  disabled={avatarUpload.status === 'uploading'}
                  onChange={(e) => void handleImagePick(e, 'avatarUrl')}
                  className="hidden"
                />
              </label>
              {form.avatarUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setAvatarUpload(INITIAL_UPLOAD_STATUS);
                    setForm((prev) => ({ ...prev, avatarUrl: '' }));
                  }}
                  className="ps-outline-button inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#E6C567]" />
                  <span>Restaurar avatar padrão</span>
                </button>
              )}
              <span className="font-mono text-xs text-[#8D877D]">
                @{user.username} · {user.role === 'cliente' ? 'Cliente' : 'Profissional'}
              </span>
            </div>
          </div>

          <UploadStatusBanner state={bannerUpload} />
          <UploadStatusBanner state={avatarUpload} />
          {!storageAuthenticated && storageNotice && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
              {storageNotice}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Nome Completo</span>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">E-mail</span>
              <input
                type="email"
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
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Cidade / UF</span>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>

            {user.role === 'profissional' && (
              <label className="block space-y-1.5 md:col-span-2">
                <span className="text-xs font-medium text-[#D5CFC4]">
                  Especialidades Profissionais
                </span>
                <input
                  type="text"
                  value={form.specialties}
                  onChange={(e) =>
                    setForm({ ...form, specialties: e.target.value })
                  }
                  className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
                />
              </label>
            )}

            <label className="block space-y-1.5 md:col-span-2">
              <span className="text-xs font-medium text-[#D5CFC4]">
                Sobre / Observações Pessoais
              </span>
              <textarea
                rows={2}
                value={form.bio}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>
          </div>

          <div className="pt-4 border-t ps-hairline space-y-3">
            <div className="text-xs font-medium text-[#E6C567]">
              Preferências de Notificações
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {user.role === 'cliente' && (
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.notifyOrders}
                    onChange={(e) =>
                      setForm({ ...form, notifyOrders: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#D4AF37]"
                  />
                  <span className="text-sm text-[#D5CFC4]">Atualizações de pedidos</span>
                </label>
              )}
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.notifyAppointments}
                  onChange={(e) =>
                    setForm({ ...form, notifyAppointments: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#D4AF37]"
                />
                <span className="text-sm text-[#D5CFC4]">Lembretes de agenda</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.notifyMessages}
                  onChange={(e) =>
                    setForm({ ...form, notifyMessages: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#D4AF37]"
                />
                <span className="text-sm text-[#D5CFC4]">Novas mensagens no chat</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={
                bannerUpload.status === 'uploading' ||
                avatarUpload.status === 'uploading'
              }
              className="ps-gold-button px-5 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50"
            >
              Salvar Alterações
            </button>
          </div>
        </div>
      </form>

      {/* Password Change */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setConfirmAction('password');
        }}
        className="ps-surface rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2 text-base font-display font-semibold text-[#F4EFE6]">
          <Shield className="w-4 h-4 text-[#E6C567]" />
          <span>Segurança e Alteração de Senha</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Senha Atual</span>
            <input
              type="password"
              required
              value={pwdForm.currentPassword}
              onChange={(e) =>
                setPwdForm({ ...pwdForm, currentPassword: e.target.value })
              }
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Nova Senha</span>
            <input
              type="password"
              required
              minLength={6}
              value={pwdForm.newPassword}
              onChange={(e) =>
                setPwdForm({ ...pwdForm, newPassword: e.target.value })
              }
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Confirmar Senha</span>
            <input
              type="password"
              required
              minLength={6}
              value={pwdForm.confirmPassword}
              onChange={(e) =>
                setPwdForm({ ...pwdForm, confirmPassword: e.target.value })
              }
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="ps-outline-button px-4 py-2 rounded-xl text-xs font-semibold"
          >
            Alterar Senha
          </button>
        </div>
      </form>

      {/* Logout Card */}
      <div className="ps-surface rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-base font-semibold text-[#F4EFE6]">
            Encerrar Sessão
          </h3>
          <p className="text-xs text-[#8D877D]">
            Desconecta sua conta com segurança deste dispositivo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConfirmAction('logout')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 self-start sm:self-auto"
        >
          <LogOut className="w-4 h-4" />
          <span>Sair da Conta</span>
        </button>
      </div>

      {/* Confirm Modals */}
      <ConfirmModal
        open={confirmAction === 'profile'}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeConfirmedAction}
        busy={busy}
        title="Confirmar alterações de perfil"
        description="Deseja salvar os novos dados pessoais, imagens e preferências de notificação?"
        confirmLabel="Salvar Dados"
      />
      <ConfirmModal
        open={confirmAction === 'password'}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeConfirmedAction}
        busy={busy}
        title="Confirmar alteração de senha"
        description="Ao trocar a senha, outras sessões ativas serão encerradas por segurança."
        confirmLabel="Confirmar Nova Senha"
      />
      <ConfirmModal
        open={confirmAction === 'logout'}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeConfirmedAction}
        busy={busy}
        danger
        title="Encerrar sessão atual"
        description="Deseja realmente sair da sua conta agora?"
        confirmLabel="Sair"
      />
    </div>
  );
}
