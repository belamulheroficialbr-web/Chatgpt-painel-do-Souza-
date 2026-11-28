import React, { useEffect, useState } from 'react';
import { Sparkles, Upload, Check } from 'lucide-react';
import { usePanelStore } from '../../store/usePanelStore';
import { ProfileAvatar3D } from '../shared/ProfileAvatar3D';
import { uploadToStorage } from '../../utils/storageUpload';
import {
  INITIAL_UPLOAD_STATUS,
  UploadStatusBanner,
  UploadStatusState,
} from '../ui/UploadStatusBanner';

export function AppIdentityAdminSection() {
  const { state, updateBrandConfig } = usePanelStore();
  const [form, setForm] = useState(state.brandConfig);
  const [uploadState, setUploadState] = useState<UploadStatusState>(
    INITIAL_UPLOAD_STATUS
  );
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    setForm(state.brandConfig);
  }, [state.brandConfig]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadState({
      status: 'uploading',
      progress: 5,
      message: `Enviando "${file.name}"...`,
    });

    const res = await uploadToStorage({
      bucket: 'user-uploads',
      file,
      folder: 'brand',
      allowVideo: false,
      onProgress: (progress) =>
        setUploadState((prev) => ({ ...prev, progress })),
    });

    if (!res.ok || !res.url) {
      setUploadState({
        status: 'error',
        progress: 0,
        message: res.error || 'Falha ao enviar logotipo.',
      });
      return;
    }

    setForm((prev) => ({ ...prev, logoUrl: res.url! }));
    setUploadState({
      status: 'success',
      progress: 100,
      message: 'Logotipo atualizado com sucesso.',
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateBrandConfig(form);
    setSuccessMsg('Identidade do aplicativo atualizada com sucesso!');
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="ps-surface rounded-2xl p-6 sm:p-7 space-y-6 border border-[#D4AF37]/25">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b ps-hairline">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/35 flex items-center justify-center text-[#F3D578]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-semibold text-[#F4EFE6]">
                Identidade do Aplicativo
              </h2>
              <p className="text-xs text-[#A8A296]">
                Personalize o nome, subtítulo, logotipo e título da tela de login e abertura.
              </p>
            </div>
          </div>
        </div>

        {successMsg && (
          <div className="rounded-xl bg-emerald-950/40 border border-emerald-500/45 p-3.5 text-xs text-emerald-200 flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 p-4 rounded-xl bg-[#090B0F] border border-[#D4AF37]/16">
            <ProfileAvatar3D
              src={form.logoUrl}
              name={form.appName}
              role="admin"
              size="lg"
              shape="rounded"
            />
            <div className="space-y-2 flex-1">
              <span className="text-xs font-semibold text-[#D5CFC4] block">
                Logotipo / Emblema do Aplicativo
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <label className="ps-outline-button inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#E6C567]" />
                  <span>
                    {uploadState.status === 'uploading'
                      ? 'Enviando...'
                      : 'Enviar novo logotipo'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    disabled={uploadState.status === 'uploading'}
                    onChange={(e) => void handleLogoUpload(e)}
                    className="hidden"
                  />
                </label>
                <span className="text-[11px] text-[#8D877D]">
                  Recomendado: imagem quadrada de alta resolução (PNG ou JPG).
                </span>
              </div>
              <UploadStatusBanner state={uploadState} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">
                Nome do Aplicativo
              </span>
              <input
                type="text"
                required
                value={form.appName}
                onChange={(e) =>
                  setForm({ ...form, appName: e.target.value })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">
                Nome Exibido na Tela de Login / Abertura
              </span>
              <input
                type="text"
                required
                value={form.loginTitle}
                onChange={(e) =>
                  setForm({ ...form, loginTitle: e.target.value })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">
              Subtítulo / Descrição da Marca
            </span>
            <input
              type="text"
              required
              value={form.appSubtitle}
              onChange={(e) =>
                setForm({ ...form, appSubtitle: e.target.value })
              }
              placeholder="Ex: Salão & Estética"
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>

          <div className="flex items-center justify-end gap-3 pt-4 border-t ps-hairline">
            <button
              type="submit"
              className="ps-gold-button min-h-[42px] px-5 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              <span>Salvar Identidade</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
