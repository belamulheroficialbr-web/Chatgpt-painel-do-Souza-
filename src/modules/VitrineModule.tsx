import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Check,
  Copy,
  Edit2,
  Eye,
  Film,
  Monitor,
  Play,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
  Upload,
} from 'lucide-react';
import { STUDIO_ASSETS, usePanelStore } from '../store/usePanelStore';
import type { Banner, BannerTransition, ProductCarouselMode } from '../types/panel';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import {
  deleteSalonMedia,
  extractSalonMediaPath,
  formatFileSize,
  listSalonMedia,
  SalonMediaItem,
  uploadToStorage,
} from '../utils/storageUpload';
import { BusinessInfoManager } from '../components/shared/BusinessInfoManager';
import { VitrineShowcaseContent } from '../components/vitrine/VitrineShowcaseContent';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { ResilientImage } from '../components/ui/ResilientImage';
import {
  INITIAL_UPLOAD_STATUS,
  UploadStatusBanner,
  UploadStatusState,
} from '../components/ui/UploadStatusBanner';

export function VitrineModule() {
  const {
    state,
    updateVitrine,
    setBusinessInfoLocal,
    addBanner,
    updateBanner,
    deleteBanner,
    setActiveModule,
  } = usePanelStore();
  const [confirmDeleteBanner, setConfirmDeleteBanner] = useState<Banner | null>(null);
  const [tab, setTab] = useState<
    'banners' | 'carousel' | 'media' | 'config' | 'info' | 'preview'
  >('banners');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<Banner | null>(null);
  const [bannerUpload, setBannerUpload] = useState<UploadStatusState>(
    INITIAL_UPLOAD_STATUS
  );
  const [bannerForm, setBannerForm] = useState({
    title: '',
    subtitle: '',
    ctaText: 'Ver coleção',
    targetUrl: '#catalogo',
    imageUrl: STUDIO_ASSETS.vitrineBanner,
    position: 'hero' as Banner['position'],
    active: true,
    displayOrder: 1,
  });

  // Supabase Storage ("salon-media") gallery management
  const [mediaItems, setMediaItems] = useState<SalonMediaItem[]>([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaUpload, setMediaUpload] = useState<UploadStatusState>(
    INITIAL_UPLOAD_STATUS
  );
  const [confirmDeleteMedia, setConfirmDeleteMedia] =
    useState<SalonMediaItem | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const [vitrineForm, setVitrineForm] = useState(state.vitrine);

  useEffect(() => {
    setVitrineForm(state.vitrine);
  }, [state.vitrine]);

  const hasDraftChanges = useMemo(
    () => JSON.stringify(vitrineForm) !== JSON.stringify(state.vitrine),
    [vitrineForm, state.vitrine]
  );

  const showPublishSuccess = (msg = 'Alterações publicadas na Vitrine com sucesso.') => {
    setSavedFeedback(msg);
    setTimeout(() => setSavedFeedback(null), 2800);
  };

  const publishVitrineDraft = (msg?: string) => {
    updateVitrine(vitrineForm);
    showPublishSuccess(msg);
  };

  const loadSalonMedia = useCallback(async () => {
    setMediaLoading(true);
    setMediaError(null);
    const res = await listSalonMedia();
    setMediaLoading(false);
    if (!res.ok) {
      setMediaError(res.error || 'Erro ao carregar arquivos de mídia.');
      return;
    }
    setMediaItems(res.items);
  }, []);

  useEffect(() => {
    if (tab === 'media') {
      void loadSalonMedia();
    }
  }, [tab, loadSalonMedia]);

  const sortedBanners = useMemo(
    () => [...state.banners].sort((a, b) => a.displayOrder - b.displayOrder),
    [state.banners]
  );

  const activeHeroBannersCount = useMemo(
    () => sortedBanners.filter((b) => b.active && b.position === 'hero').length,
    [sortedBanners]
  );

  const openNewBanner = () => {
    setEditingBanner(null);
    setBannerUpload(INITIAL_UPLOAD_STATUS);
    const nextOrder =
      sortedBanners.length > 0
        ? Math.max(...sortedBanners.map((b) => b.displayOrder)) + 1
        : 1;
    setBannerForm({
      title: '',
      subtitle: '',
      ctaText: 'Ver coleção',
      targetUrl: '#catalogo',
      imageUrl: STUDIO_ASSETS.vitrineBanner,
      position: 'hero',
      active: true,
      displayOrder: nextOrder,
    });
    setModalOpen(true);
  };

  const openEditBanner = (banner: Banner) => {
    setEditingBanner(banner);
    setBannerUpload(INITIAL_UPLOAD_STATUS);
    setBannerForm({
      title: banner.title,
      subtitle: banner.subtitle,
      ctaText: banner.ctaText,
      targetUrl: banner.targetUrl,
      imageUrl: banner.imageUrl,
      position: banner.position,
      active: banner.active,
      displayOrder: banner.displayOrder,
    });
    setModalOpen(true);
  };

  const handleMoveBanner = (banner: Banner, direction: 'up' | 'down') => {
    const idx = sortedBanners.findIndex((b) => b.id === banner.id);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= sortedBanners.length) return;

    const current = sortedBanners[idx];
    const neighbor = sortedBanners[swapIdx];
    const currentOrder = idx + 1;
    const neighborOrder = swapIdx + 1;

    updateBanner(current.id, { displayOrder: neighborOrder });
    updateBanner(neighbor.id, { displayOrder: currentOrder });
  };

  const handleBannerImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const existingPath = extractSalonMediaPath(bannerForm.imageUrl) || undefined;
    setBannerUpload({
      status: 'uploading',
      progress: 5,
      message: `Enviando "${file.name}" para salon-media...`,
    });

    const res = await uploadToStorage({
      bucket: 'salon-media',
      file,
      folder: 'banners',
      replacePath: existingPath,
      allowVideo: false,
      onProgress: (progress) =>
        setBannerUpload((prev) => ({
          ...prev,
          progress,
        })),
    });

    if (!res.ok || !res.url) {
      setBannerUpload({
        status: 'error',
        progress: 0,
        message: res.error || 'Não foi possível enviar a imagem do banner.',
      });
      return;
    }

    setBannerForm((prev) => ({ ...prev, imageUrl: res.url! }));
    setBannerUpload({
      status: 'success',
      progress: 100,
      message: existingPath
        ? 'Banner substituído com sucesso no bucket salon-media.'
        : 'Banner enviado com sucesso para o bucket salon-media.',
    });
  };

  const handleShowcaseMediaUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    replacePath?: string
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setMediaUpload({
      status: 'uploading',
      progress: 5,
      message: replacePath
        ? `Substituindo "${file.name}" em salon-media...`
        : `Enviando "${file.name}" para salon-media...`,
    });

    const res = await uploadToStorage({
      bucket: 'salon-media',
      file,
      folder: 'showcase',
      replacePath,
      allowVideo: true,
      onProgress: (progress) =>
        setMediaUpload((prev) => ({
          ...prev,
          progress,
        })),
    });

    if (!res.ok) {
      setMediaUpload({
        status: 'error',
        progress: 0,
        message: res.error || 'Falha ao enviar arquivo para salon-media.',
      });
      return;
    }

    setMediaUpload({
      status: 'success',
      progress: 100,
      message: replacePath
        ? 'Arquivo substituído com sucesso na vitrine.'
        : 'Arquivo enviado com sucesso para a vitrine (salon-media).',
    });
    await loadSalonMedia();
  };

  const handleCopyMediaUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(null), 2000);
    } catch {
      // Ignore clipboard API failure
    }
  };

  const handleSaveBanner = (e: React.FormEvent) => {
    e.preventDefault();
    if (bannerUpload.status === 'uploading' || !bannerForm.title.trim()) return;
    if (editingBanner) {
      updateBanner(editingBanner.id, bannerForm);
    } else {
      addBanner(bannerForm);
    }
    setModalOpen(false);
  };

  const handleSaveVitrineConfig = (e: React.FormEvent) => {
    e.preventDefault();
    publishVitrineDraft('Identidade e configurações publicadas na Vitrine.');
  };

  const activeProductsForSelector = useMemo(
    () =>
      state.products.filter(
        (p) => p.active && (vitrineForm.showOutOfStock || p.stock > 0)
      ),
    [state.products, vitrineForm.showOutOfStock]
  );

  const selectedCarouselIds = vitrineForm.productCarouselItemIds ?? [];

  const toggleCustomCarouselProduct = (productId: string) => {
    const exists = selectedCarouselIds.includes(productId);
    const nextIds = exists
      ? selectedCarouselIds.filter((id) => id !== productId)
      : [...selectedCarouselIds, productId];
    setVitrineForm({
      ...vitrineForm,
      productCarouselItemIds: nextIds,
    });
  };

  const moveCustomCarouselProduct = (productId: string, direction: 'up' | 'down') => {
    const idx = selectedCarouselIds.indexOf(productId);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= selectedCarouselIds.length) return;
    const nextIds = [...selectedCarouselIds];
    [nextIds[idx], nextIds[targetIdx]] = [nextIds[targetIdx], nextIds[idx]];
    setVitrineForm({
      ...vitrineForm,
      productCarouselItemIds: nextIds,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center p-1 rounded-xl bg-[#0B0D12] border border-[#D4AF37]/16 self-start overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setTab('banners')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'banners'
                ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                : 'text-[#A8A296] hover:text-[#F4EFE6]'
            }`}
          >
            Banners Promocionais
          </button>
          <button
            type="button"
            onClick={() => setTab('carousel')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'carousel'
                ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                : 'text-[#A8A296] hover:text-[#F4EFE6]'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Carrossel de Produtos</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('media')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'media'
                ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                : 'text-[#A8A296] hover:text-[#F4EFE6]'
            }`}
          >
            <Film className="w-4 h-4" />
            <span>Mídia (Fotos & Vídeos)</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('config')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'config'
                ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                : 'text-[#A8A296] hover:text-[#F4EFE6]'
            }`}
          >
            Identidade da Vitrine
          </button>
          <button
            type="button"
            onClick={() => setTab('info')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'info'
                ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                : 'text-[#A8A296] hover:text-[#F4EFE6]'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Informações Comerciais</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('preview')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'preview'
                ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                : 'text-[#A8A296] hover:text-[#F4EFE6]'
            }`}
          >
            <Eye className="w-4 h-4" />
            <span>
              Pré-visualizar Vitrine{hasDraftChanges ? ' · Rascunho' : ''}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={openNewBanner}
          className="ps-gold-button inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Novo Banner</span>
        </button>
      </div>

      {/* Tab 1: Banners & Hero Carousel Controls */}
      {tab === 'banners' && (
        <div className="space-y-6">
          {/* Carousel Playback Controls for Hero Banner */}
          <div className="ps-surface rounded-2xl p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-[#F4EFE6] flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#E6C567]" />
                  <span>Controles do Carrossel do Banner Principal</span>
                </h3>
                <p className="text-xs text-[#8D877D] mt-0.5">
                  Configure reprodução automática, tempo de exibição e efeito de transição do banner principal exibido logo abaixo da marca.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setTab('preview')}
                  className="ps-outline-button inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium"
                >
                  <Eye className="w-3.5 h-3.5 text-[#E6C567]" />
                  <span>Pré-visualizar</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    publishVitrineDraft('Controles do banner principal publicados na Vitrine.')
                  }
                  className="ps-gold-button inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Publicar Controles</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t ps-hairline items-end">
              <label className="flex items-center gap-3 cursor-pointer p-3 rounded-xl bg-[#090B0F] border border-[#D4AF37]/14 min-h-[48px]">
                <input
                  type="checkbox"
                  checked={vitrineForm.bannerAutoplay ?? true}
                  onChange={(e) =>
                    setVitrineForm({
                      ...vitrineForm,
                      bannerAutoplay: e.target.checked,
                    })
                  }
                  className="w-4 h-4 accent-[#D4AF37]"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#F4EFE6]">
                    Reprodução automática
                  </div>
                  <div className="text-[11px] text-[#8D877D]">
                    Alternar slides automaticamente
                  </div>
                </div>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#D5CFC4]">
                  Duração por slide
                </span>
                <select
                  value={vitrineForm.bannerDurationMs ?? 5000}
                  onChange={(e) =>
                    setVitrineForm({
                      ...vitrineForm,
                      bannerDurationMs: Number(e.target.value) || 5000,
                    })
                  }
                  className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
                >
                  <option value={3000}>3 segundos (Ágil)</option>
                  <option value={4000}>4 segundos</option>
                  <option value={5000}>5 segundos (Padrão)</option>
                  <option value={7000}>7 segundos</option>
                  <option value={10000}>10 segundos (Editorial)</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#D5CFC4]">
                  Transição entre slides
                </span>
                <select
                  value={vitrineForm.bannerTransition ?? 'fade'}
                  onChange={(e) =>
                    setVitrineForm({
                      ...vitrineForm,
                      bannerTransition: e.target.value as BannerTransition,
                    })
                  }
                  className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
                >
                  <option value="fade">Fade Suave</option>
                  <option value="slide">Deslizamento Lateral</option>
                  <option value="zoom">Zoom Cinematográfico</option>
                </select>
              </label>
            </div>

            {savedFeedback && (
              <div className="text-xs text-emerald-400 font-medium">
                {savedFeedback}
              </div>
            )}

            {activeHeroBannersCount === 0 && (
              <div className="rounded-xl border border-[#D4AF37]/25 bg-[#D4AF37]/8 px-4 py-3 text-xs text-[#E6C567]">
                Nenhum slide personalizado ativo na posição Hero Principal. A Vitrine mantém automaticamente os slides padrão Bela Mulher para preservar o banner principal até que você ative seus slides acima.
              </div>
            )}
          </div>

          {sortedBanners.length === 0 ? (
            <EmptyState
              icon={Store}
              title="Nenhum banner promocional cadastrado"
              description="Crie slides para destacar campanhas, lançamentos ou coleções principais na sua vitrine digital."
              actionLabel="Criar primeiro banner"
              onAction={openNewBanner}
              secondaryLabel="Configurar identidade"
              onSecondaryAction={() => setTab('config')}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {sortedBanners.map((banner, idx) => (
                <article
                  key={banner.id}
                  className="ps-surface rounded-2xl overflow-hidden flex flex-col"
                >
                  <div className="relative h-48 bg-[#090B0F]">
                    <ResilientImage
                      src={banner.imageUrl}
                      alt={banner.title}
                      className="w-full h-full object-cover"
                      fallbackLabel={banner.title}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                    <div className="absolute bottom-4 left-5 right-5">
                      <div className="text-xs text-[#E6C567] font-medium">
                        {banner.position === 'hero'
                          ? 'Banner Principal'
                          : banner.position === 'destaque'
                          ? 'Destaque Secundário'
                          : 'Banner Rodapé'}{' '}
                        · Ordem {banner.displayOrder}
                      </div>
                      <h3 className="font-display text-lg font-semibold text-[#F4EFE6] truncate mt-0.5">
                        {banner.title}
                      </h3>
                      {banner.subtitle && (
                        <p className="text-xs text-[#D5CFC4] truncate">
                          {banner.subtitle}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="p-5 flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3 text-xs text-[#A8A296]">
                      <button
                        type="button"
                        onClick={() =>
                          updateBanner(banner.id, { active: !banner.active })
                        }
                        className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                          banner.active
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-white/5 text-[#8D877D] border border-white/10'
                        }`}
                      >
                        {banner.active ? 'Ativo na Vitrine' : 'Pausado'}
                      </button>
                      <span className="truncate max-w-[140px]">
                        CTA: {banner.ctaText}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveBanner(banner, 'up')}
                        aria-label={`Mover slide ${banner.title} para cima`}
                        title="Mover para antes"
                        className="p-2 rounded-lg ps-outline-button disabled:opacity-35"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sortedBanners.length - 1}
                        onClick={() => handleMoveBanner(banner, 'down')}
                        aria-label={`Mover slide ${banner.title} para baixo`}
                        title="Mover para depois"
                        className="p-2 rounded-lg ps-outline-button disabled:opacity-35"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditBanner(banner)}
                        aria-label={`Editar banner ${banner.title}`}
                        className="p-2 rounded-lg ps-outline-button"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteBanner(banner)}
                        aria-label={`Excluir banner ${banner.title}`}
                        className="p-2 rounded-lg border border-rose-500/25 text-rose-400 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Independent Product Carousel Controls */}
      {tab === 'carousel' && (
        <div className="ps-surface rounded-2xl p-6 space-y-6 max-w-5xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b ps-hairline pb-4">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#F4EFE6] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#E6C567]" />
                <span>Carrossel de Produtos</span>
              </h3>
              <p className="text-xs text-[#8D877D] mt-0.5">
                Gerencie o carrossel de produtos de forma independente do banner principal, definindo exibição, movimento automático e seleção de itens.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setTab('preview')}
                className="ps-outline-button inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium"
              >
                <Eye className="w-3.5 h-3.5 text-[#E6C567]" />
                <span>Pré-visualizar</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  publishVitrineDraft('Configurações do carrossel de produtos publicadas.')
                }
                className="ps-gold-button inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Publicar Carrossel</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="flex items-center gap-3 cursor-pointer p-3.5 rounded-xl bg-[#090B0F] border border-[#D4AF37]/14">
              <input
                type="checkbox"
                checked={vitrineForm.productCarouselEnabled ?? true}
                onChange={(e) =>
                  setVitrineForm({
                    ...vitrineForm,
                    productCarouselEnabled: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-[#D4AF37]"
              />
              <div>
                <div className="text-sm font-medium text-[#F4EFE6]">
                  Exibir carrossel de produtos
                </div>
                <div className="text-xs text-[#8D877D]">
                  Mostra a vitrine horizontal abaixo do banner principal
                </div>
              </div>
            </label>

            <label className="flex items-center gap-3 cursor-pointer p-3.5 rounded-xl bg-[#090B0F] border border-[#D4AF37]/14">
              <input
                type="checkbox"
                checked={vitrineForm.productCarouselAutoplay ?? true}
                onChange={(e) =>
                  setVitrineForm({
                    ...vitrineForm,
                    productCarouselAutoplay: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-[#D4AF37]"
              />
              <div>
                <div className="text-sm font-medium text-[#F4EFE6] flex items-center gap-1.5">
                  <Play className="w-3.5 h-3.5 text-[#E6C567]" />
                  <span>Movimento automático</span>
                </div>
                <div className="text-xs text-[#8D877D]">
                  Desliza os produtos suavemente em intervalo contínuo
                </div>
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">
                Título da seção
              </span>
              <input
                type="text"
                value={vitrineForm.productCarouselTitle ?? 'Produtos em Destaque'}
                onChange={(e) =>
                  setVitrineForm({
                    ...vitrineForm,
                    productCarouselTitle: e.target.value,
                  })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
                placeholder="Ex: Produtos em Destaque"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#D5CFC4]">
                  Intervalo de movimento
                </span>
                <select
                  value={vitrineForm.productCarouselDurationMs ?? 4000}
                  onChange={(e) =>
                    setVitrineForm({
                      ...vitrineForm,
                      productCarouselDurationMs: Number(e.target.value) || 4000,
                    })
                  }
                  className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
                >
                  <option value={2500}>2,5 segundos (Rápido)</option>
                  <option value={4000}>4 segundos (Padrão)</option>
                  <option value={5500}>5,5 segundos</option>
                  <option value={7500}>7,5 segundos (Suave)</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#D5CFC4]">
                  Produtos exibidos
                </span>
                <select
                  value={vitrineForm.productCarouselMode ?? 'all'}
                  onChange={(e) =>
                    setVitrineForm({
                      ...vitrineForm,
                      productCarouselMode: e.target.value as ProductCarouselMode,
                    })
                  }
                  className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
                >
                  <option value="all">Todos ativos (destaques primeiro)</option>
                  <option value="featured">Somente produtos em destaque</option>
                  <option value="custom">Seleção manual personalizada</option>
                </select>
              </label>
            </div>
          </div>

          {vitrineForm.productCarouselMode === 'custom' && (
            <div className="space-y-3 pt-3 border-t ps-hairline">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-medium text-[#F4EFE6]">
                    Seleção e ordem manual ({selectedCarouselIds.length} selecionado
                    {selectedCarouselIds.length === 1 ? '' : 's'})
                  </div>
                  <p className="text-xs text-[#8D877D]">
                    Marque os produtos desejados e ajuste a ordem no carrossel usando as setas.
                  </p>
                </div>
              </div>

              {activeProductsForSelector.length === 0 ? (
                <div className="rounded-xl border border-white/10 p-4 text-xs text-[#8D877D]">
                  Nenhum produto ativo disponível para seleção.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activeProductsForSelector.map((product) => {
                    const selectedIdx = selectedCarouselIds.indexOf(product.id);
                    const isSelected = selectedIdx !== -1;
                    return (
                      <div
                        key={product.id}
                        className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${
                          isSelected
                            ? 'bg-[#D4AF37]/10 border-[#D4AF37]/35'
                            : 'bg-[#090B0F] border-white/[0.08]'
                        }`}
                      >
                        <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleCustomCarouselProduct(product.id)}
                            className="w-4 h-4 accent-[#D4AF37] shrink-0"
                          />
                          <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#0D0F14] shrink-0">
                            <ResilientImage
                              src={product.imageUrl}
                              alt={product.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#F4EFE6] truncate">
                              {product.name}
                            </div>
                            <div className="text-[11px] text-[#E6C567] font-mono">
                              {formatCurrency(
                                product.promoPrice && product.promoPrice > 0
                                  ? product.promoPrice
                                  : product.price
                              )}
                              {isSelected ? ` · Posição ${selectedIdx + 1}` : ''}
                            </div>
                          </div>
                        </label>

                        {isSelected && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={selectedIdx === 0}
                              onClick={() => moveCustomCarouselProduct(product.id, 'up')}
                              aria-label={`Subir ${product.name}`}
                              className="p-1.5 rounded-lg ps-outline-button disabled:opacity-35"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={selectedIdx === selectedCarouselIds.length - 1}
                              onClick={() => moveCustomCarouselProduct(product.id, 'down')}
                              aria-label={`Descer ${product.name}`}
                              className="p-1.5 rounded-lg ps-outline-button disabled:opacity-35"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {savedFeedback && (
            <div className="text-xs text-emerald-400 font-medium">
              {savedFeedback}
            </div>
          )}
        </div>
      )}

      {/* Tab 1b: Supabase Storage ("salon-media") Photos & Videos */}
      {tab === 'media' && (
        <div className="space-y-5">
          <div className="ps-surface rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-semibold text-[#F4EFE6]">
                Acervo Público da Vitrine (salon-media)
              </h3>
              <p className="text-xs text-[#8D877D] mt-0.5">
                Envie, substitua ou remova fotos (JPG, PNG, WebP, GIF até 10 MB) e vídeos (MP4, WebM, MOV até 50 MB). Somente o ADM pode modificar este bucket.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => void loadSalonMedia()}
                disabled={mediaLoading}
                className="ps-outline-button inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${mediaLoading ? 'animate-spin' : ''}`}
                />
                <span>Atualizar</span>
              </button>
              <label className="ps-gold-button inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Enviar Foto ou Vídeo</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                  onChange={(e) => void handleShowcaseMediaUpload(e)}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <UploadStatusBanner state={mediaUpload} />

          {mediaError && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
              {mediaError}
            </div>
          )}

          {mediaLoading && mediaItems.length === 0 ? (
            <div className="ps-surface rounded-2xl p-10 text-center text-xs text-[#A8A296]">
              Carregando arquivos da vitrine...
            </div>
          ) : mediaItems.length === 0 ? (
            <EmptyState
              icon={Film}
              title="Nenhum arquivo no acervo público"
              description="As imagens de banners, produtos, fotos e vídeos enviados pelo ADM aparecerão aqui com URL pública da vitrine."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {mediaItems.map((item) => {
                const isVideo =
                  item.mimeType.startsWith('video/') ||
                  /\.(mp4|webm|mov)$/i.test(item.name);
                return (
                  <article
                    key={item.path}
                    className="ps-surface rounded-2xl overflow-hidden flex flex-col"
                  >
                    <div className="relative h-48 bg-[#090B0F]">
                      {isVideo ? (
                        <video
                          src={item.publicUrl}
                          controls
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ResilientImage
                          src={item.publicUrl}
                          alt={item.name}
                          className="w-full h-full object-cover"
                          fallbackLabel={item.name}
                        />
                      )}
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/75 border border-[#D4AF37]/30 text-[11px] font-mono text-[#E6C567]">
                        {item.folder}
                      </span>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#F4EFE6] truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-[#8D877D] font-mono mt-0.5">
                          {formatFileSize(item.size)}
                          {item.updatedAt
                            ? ` · ${formatDateTime(item.updatedAt)}`
                            : ''}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t ps-hairline">
                        <label className="ps-outline-button inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer">
                          <Upload className="w-3.5 h-3.5 text-[#E6C567]" />
                          <span>Substituir</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                            onChange={(e) =>
                              void handleShowcaseMediaUpload(e, item.path)
                            }
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => void handleCopyMediaUrl(item.publicUrl)}
                          className="ps-outline-button inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs"
                        >
                          {copiedUrl === item.publicUrl ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copiar URL</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMedia(item)}
                          aria-label={`Excluir arquivo ${item.name}`}
                          className="ml-auto p-1.5 rounded-lg border border-rose-500/25 text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Vitrine Identity Config */}
      {tab === 'config' && (
        <form
          onSubmit={handleSaveVitrineConfig}
          className="ps-surface rounded-2xl p-6 space-y-6 max-w-4xl"
        >
          <div>
            <h3 className="font-display text-lg font-semibold text-[#F4EFE6]">
              Configurações Públicas da Vitrine
            </h3>
            <p className="text-xs text-[#8D877D] mt-0.5">
              Defina o nome comercial, slogan exibido acima do banner principal, canais de contato e comportamento do catálogo.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Nome da Vitrine</span>
              <input
                type="text"
                required
                value={vitrineForm.storeName}
                onChange={(e) =>
                  setVitrineForm({ ...vitrineForm, storeName: e.target.value })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
                placeholder="Ex: Bela Mulher"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Slug / Endereço</span>
              <input
                type="text"
                value={vitrineForm.slug}
                onChange={(e) =>
                  setVitrineForm({ ...vitrineForm, slug: e.target.value })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
                placeholder="bela-mulher"
              />
            </label>

            <label className="block space-y-1.5 md:col-span-2">
              <span className="text-xs font-medium text-[#D5CFC4]">Subtítulo / Slogan</span>
              <input
                type="text"
                value={vitrineForm.tagline}
                onChange={(e) =>
                  setVitrineForm({ ...vitrineForm, tagline: e.target.value })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
                placeholder="Curadoria exclusiva com acabamento de alto padrão"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">WhatsApp Comercial</span>
              <input
                type="text"
                value={vitrineForm.whatsapp}
                onChange={(e) =>
                  setVitrineForm({ ...vitrineForm, whatsapp: e.target.value })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
                placeholder="DDD + número"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Instagram</span>
              <input
                type="text"
                value={vitrineForm.instagram}
                onChange={(e) =>
                  setVitrineForm({ ...vitrineForm, instagram: e.target.value })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
                placeholder="@usuario"
              />
            </label>

            <label className="block space-y-1.5 md:col-span-2">
              <span className="text-xs font-medium text-[#D5CFC4]">
                Faixa de Aviso Superior (Opcional)
              </span>
              <input
                type="text"
                value={vitrineForm.announcementText}
                onChange={(e) =>
                  setVitrineForm({
                    ...vitrineForm,
                    announcementText: e.target.value,
                  })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
                placeholder="Ex: Condições especiais para pagamentos via PIX"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t ps-hairline">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={vitrineForm.announcementActive}
                onChange={(e) =>
                  setVitrineForm({
                    ...vitrineForm,
                    announcementActive: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-[#D4AF37]"
              />
              <span className="text-sm text-[#D5CFC4]">Exibir faixa de aviso</span>
            </label>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={vitrineForm.showOutOfStock}
                onChange={(e) =>
                  setVitrineForm({
                    ...vitrineForm,
                    showOutOfStock: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-[#D4AF37]"
              />
              <span className="text-sm text-[#D5CFC4]">Mostrar itens sem estoque</span>
            </label>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={vitrineForm.enableWhatsappCheckout}
                onChange={(e) =>
                  setVitrineForm({
                    ...vitrineForm,
                    enableWhatsappCheckout: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-[#D4AF37]"
              />
              <span className="text-sm text-[#D5CFC4]">Pedido via WhatsApp</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="text-xs text-emerald-400">
              {savedFeedback || ''}
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setTab('preview')}
                className="ps-outline-button inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium"
              >
                <Eye className="w-4 h-4 text-[#E6C567]" />
                <span>Pré-visualizar</span>
              </button>
              <button
                type="submit"
                className="ps-gold-button px-5 py-2.5 rounded-xl text-sm font-semibold"
              >
                Publicar Identidade
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Tab 4: Business Info Management (ADM) */}
      {tab === 'info' && (
        <BusinessInfoManager
          initialInfo={state.businessInfo}
          onUpdated={(next) => setBusinessInfoLocal(next)}
        />
      )}

      {/* Tab 5: Interactive Live Storefront Preview (Before Publishing) */}
      {tab === 'preview' && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 ps-surface rounded-2xl px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#A8A296]">
              <span>
                Pré-visualização antes de publicar ·{' '}
                <span className="font-mono text-[#E6C567]">
                  /{vitrineForm.slug || 'vitrine'}
                </span>
              </span>
              {hasDraftChanges ? (
                <span className="px-2.5 py-1 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#E6C567] font-medium">
                  Exibindo rascunho não publicado
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-medium">
                  Sincronizado com a Vitrine publicada
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {hasDraftChanges && (
                <>
                  <button
                    type="button"
                    onClick={() => setVitrineForm(state.vitrine)}
                    className="ps-outline-button px-3 py-1.5 rounded-xl text-xs font-medium"
                  >
                    Descartar Rascunho
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      publishVitrineDraft('Vitrine publicada com as novas configurações.')
                    }
                    className="ps-gold-button inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Publicar Alterações</span>
                  </button>
                </>
              )}

              <div className="inline-flex items-center p-1 rounded-xl bg-[#090B0F] border border-[#D4AF37]/16">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ${
                    previewDevice === 'desktop'
                      ? 'bg-[#D4AF37] text-[#08090C]'
                      : 'text-[#A8A296]'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>Desktop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ${
                    previewDevice === 'mobile'
                      ? 'bg-[#D4AF37] text-[#08090C]'
                      : 'text-[#A8A296]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Celular</span>
                </button>
              </div>
            </div>
          </div>

          {savedFeedback && (
            <div className="text-xs text-emerald-400 font-medium px-1">
              {savedFeedback}
            </div>
          )}

          <div className="flex justify-center">
            <div
              className={`ps-surface rounded-2xl overflow-hidden transition-all duration-200 p-4 sm:p-6 bg-[#060709] ${
                previewDevice === 'mobile' ? 'w-full max-w-[400px]' : 'w-full'
              }`}
            >
              <VitrineShowcaseContent
                vitrine={vitrineForm}
                banners={sortedBanners.filter((b) => b.active)}
                categories={state.categories.filter((c) => c.active)}
                products={activeProductsForSelector}
                compactPreview={previewDevice === 'mobile'}
                onEmptyAction={() => setActiveModule('produtos')}
                emptyActionLabel="Cadastrar produtos"
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal: Create/Edit Banner */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingBanner ? 'Editar Banner Promocional' : 'Novo Banner Promocional'}
        subtitle="Configure a arte, posição, ordem e chamada para ação da vitrine"
      >
        <form onSubmit={handleSaveBanner} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Título do Banner</span>
            <input
              type="text"
              required
              value={bannerForm.title}
              onChange={(e) =>
                setBannerForm({ ...bannerForm, title: e.target.value })
              }
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              placeholder="Ex: Coleção Lumière Dourada"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Subtítulo</span>
            <input
              type="text"
              value={bannerForm.subtitle}
              onChange={(e) =>
                setBannerForm({ ...bannerForm, subtitle: e.target.value })
              }
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              placeholder="Descrição curta exibida sobre a imagem"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Texto do Botão (CTA)</span>
              <input
                type="text"
                value={bannerForm.ctaText}
                onChange={(e) =>
                  setBannerForm({ ...bannerForm, ctaText: e.target.value })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Posição</span>
              <select
                value={bannerForm.position}
                onChange={(e) =>
                  setBannerForm({
                    ...bannerForm,
                    position: e.target.value as Banner['position'],
                  })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              >
                <option value="hero">Hero Principal</option>
                <option value="destaque">Destaque Secundário</option>
                <option value="rodape">Rodapé da Vitrine</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Ordem de Exibição</span>
              <input
                type="number"
                min={1}
                value={bannerForm.displayOrder}
                onChange={(e) =>
                  setBannerForm({
                    ...bannerForm,
                    displayOrder: Number(e.target.value) || 1,
                  })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Link de Destino</span>
              <input
                type="text"
                value={bannerForm.targetUrl}
                onChange={(e) =>
                  setBannerForm({ ...bannerForm, targetUrl: e.target.value })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-[#D5CFC4]">
              Imagem do Banner
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <label className="ps-outline-button inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {bannerUpload.status === 'uploading'
                    ? 'Enviando...'
                    : extractSalonMediaPath(bannerForm.imageUrl)
                    ? 'Substituir arquivo'
                    : 'Enviar arquivo'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  disabled={bannerUpload.status === 'uploading'}
                  onChange={(e) => void handleBannerImageUpload(e)}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setBannerUpload(INITIAL_UPLOAD_STATUS);
                  setBannerForm({
                    ...bannerForm,
                    imageUrl: STUDIO_ASSETS.vitrineBanner,
                  });
                }}
                className="ps-outline-button px-3.5 py-2 rounded-xl text-xs font-medium"
              >
                Usar fundo estúdio Ouro
              </button>
            </div>
            <UploadStatusBanner state={bannerUpload} />
            <input
              type="text"
              value={bannerForm.imageUrl}
              onChange={(e) =>
                setBannerForm({ ...bannerForm, imageUrl: e.target.value })
              }
              placeholder="Ou cole a URL da imagem"
              className="w-full ps-input rounded-xl px-3.5 py-2 text-xs font-mono"
            />
          </div>

          <label className="flex items-center gap-2.5 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={bannerForm.active}
              onChange={(e) =>
                setBannerForm({ ...bannerForm, active: e.target.checked })
              }
              className="w-4 h-4 accent-[#D4AF37]"
            />
            <span className="text-sm text-[#D5CFC4]">Ativar banner imediatamente</span>
          </label>

          <div className="flex items-center justify-end gap-3 pt-4 border-t ps-hairline">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="ps-outline-button px-4 py-2 rounded-xl text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={bannerUpload.status === 'uploading'}
              className="ps-gold-button px-5 py-2 rounded-xl text-sm font-semibold disabled:opacity-50"
            >
              {editingBanner ? 'Salvar Alterações' : 'Criar Banner'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmDeleteBanner)}
        onClose={() => setConfirmDeleteBanner(null)}
        onConfirm={() => {
          if (confirmDeleteBanner) {
            if (extractSalonMediaPath(confirmDeleteBanner.imageUrl)) {
              void deleteSalonMedia({ url: confirmDeleteBanner.imageUrl });
            }
            deleteBanner(confirmDeleteBanner.id);
            setConfirmDeleteBanner(null);
          }
        }}
        title="Excluir Banner"
        description={
          confirmDeleteBanner
            ? `Deseja realmente excluir o banner "${confirmDeleteBanner.title}" da vitrine?`
            : ''
        }
        confirmLabel="Excluir Banner"
        danger
      />

      <ConfirmModal
        open={Boolean(confirmDeleteMedia)}
        onClose={() => setConfirmDeleteMedia(null)}
        onConfirm={async () => {
          if (!confirmDeleteMedia) return;
          const res = await deleteSalonMedia({ path: confirmDeleteMedia.path });
          setConfirmDeleteMedia(null);
          if (res.ok) {
            setMediaUpload({
              status: 'success',
              progress: 100,
              message: 'Arquivo removido do bucket salon-media.',
            });
            await loadSalonMedia();
          } else {
            setMediaUpload({
              status: 'error',
              progress: 0,
              message: res.error || 'Erro ao excluir arquivo.',
            });
          }
        }}
        title="Excluir Arquivo da Vitrine"
        description={
          confirmDeleteMedia
            ? `Deseja remover "${confirmDeleteMedia.name}" permanentemente do bucket salon-media?`
            : ''
        }
        confirmLabel="Excluir Arquivo"
        danger
      />
    </div>
  );
}
