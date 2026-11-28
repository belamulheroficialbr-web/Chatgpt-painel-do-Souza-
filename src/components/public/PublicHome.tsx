import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  MessageCircle,
  Pause,
  Play,
} from 'lucide-react';
import {
  BELA_MULHER_ASSETS,
  BELA_MULHER_BRAND,
  VERTICAL_SHOWCASE_ITEMS,
  VerticalShowcaseItem,
} from '../../config/belaMulher';
import { useRouter } from '../../store/useRouter';
import { Banner, VitrineConfig } from '../../types/panel';
import { apiRequest } from '../../utils/apiClient';
import { Modal } from '../ui/Modal';
import { ResilientImage } from '../ui/ResilientImage';
import { VitrineHeroBannerCarousel } from '../vitrine/VitrineHeroBannerCarousel';

interface StorefrontSummary {
  vitrine: VitrineConfig;
  banners: Banner[];
}

export function PublicHome() {
  const { navigate } = useRouter();
  const [banners, setBanners] = useState<Banner[]>([]);
  const [vitrine, setVitrine] = useState<VitrineConfig | null>(null);

  // Vertical media preview modal
  const [activeMedia, setActiveMedia] = useState<VerticalShowcaseItem | null>(
    null
  );
  const [videoPlaying, setVideoPlaying] = useState(true);

  useEffect(() => {
    let mounted = true;
    apiRequest<StorefrontSummary>('/api/storefront').then((res) => {
      if (!mounted || !res.ok || !res.data) return;
      setVitrine(res.data.vitrine);
      setBanners(res.data.banners || []);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleBannerCta = (target: string) => {
    if (target === '/chatbot') return navigate('/chatbot');
    if (target === '/entrar/cliente') return navigate('/entrar/cliente');
    return navigate('/vitrine');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-8 space-y-10">
      {/* 2. Carrossel de Banners Promocionais em Loop Automático */}
      <VitrineHeroBannerCarousel
        banners={banners}
        vitrine={vitrine}
        onNavigateTarget={handleBannerCta}
        eyebrow={`${BELA_MULHER_BRAND.displayTitle} · Campanha em Destaque`}
      />

      {/* 3. Área Visual para Conteúdo de Fotos e Vídeos Verticais (Etapa 2.3) */}
      <section aria-label="Fotos e vídeos verticais" className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F4EFE6]">
              Galeria & Vídeos Verticais
            </h2>
            <p className="text-xs sm:text-sm text-[#A8A296] mt-0.5">
              Rituais de beleza, resultados em destaque e bastidores do estúdio
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/vitrine')}
            className="text-xs font-medium text-[#E6C567] hover:underline whitespace-nowrap shrink-0 min-h-[40px] inline-flex items-center gap-1"
          >
            <span>Ver vitrine</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex lg:grid lg:grid-cols-4 gap-4 overflow-x-auto pb-2 snap-x snap-mandatory">
          {VERTICAL_SHOWCASE_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveMedia(item);
                setVideoPlaying(true);
              }}
              className="group relative snap-start shrink-0 w-[64vw] sm:w-[220px] lg:w-auto aspect-[9/16] rounded-2xl overflow-hidden border border-[#D4AF37]/18 bg-[#0B0D12] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
            >
              <ResilientImage
                src={item.posterUrl}
                alt={item.title}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#060709]/92 via-[#060709]/30 to-transparent"
              />

              {item.type === 'video' && (
                <div className="absolute top-3 right-3 w-10 h-10 rounded-full bg-black/60 border border-[#D4AF37]/45 text-[#F8E49D] flex items-center justify-center backdrop-blur-sm">
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </div>
              )}

              <div className="absolute inset-x-0 bottom-0 p-4 space-y-1">
                <div className="text-[11px] text-[#E6C567]">
                  {item.category} · {item.durationOrLabel}
                </div>
                <div className="font-display text-sm sm:text-base font-semibold text-[#F4EFE6] leading-snug">
                  {item.title}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 4. Rodapé com cartão compacto único de acesso ao Chatbot */}
      <footer
        aria-label="Rodapé e acesso ao Chatbot"
        className="pt-2 border-t border-white/[0.06]"
      >
        <div className="max-w-lg mx-auto ps-surface rounded-xl px-3 py-2 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg overflow-hidden border border-[#D4AF37]/40 shrink-0 bg-[#0A0C10]">
              <ResilientImage
                src={BELA_MULHER_ASSETS.chatbotAvatar}
                alt="Assistente Bela Mulher"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-xs sm:text-sm font-semibold text-[#F4EFE6] truncate leading-tight">
                Chat Bela Mulher
              </h2>
              <p className="text-[11px] text-[#A8A296] truncate leading-tight">
                Dúvidas sobre produtos e agendamentos.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/chatbot')}
            className="ps-gold-button min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Chatbot</span>
          </button>
        </div>
      </footer>

      {/* Modal de Visualização Vertical (Foto / Vídeo Vertical) */}
      <Modal
        open={Boolean(activeMedia)}
        onClose={() => setActiveMedia(null)}
        title={activeMedia?.title || 'Visualização Vertical'}
        subtitle={
          activeMedia
            ? `${activeMedia.category} · ${activeMedia.durationOrLabel}`
            : undefined
        }
        size="md"
      >
        {activeMedia && (
          <div className="space-y-4">
            <div className="mx-auto max-w-[300px] aspect-[9/16] rounded-2xl overflow-hidden border border-[#D4AF37]/25 bg-[#060709] relative">
              <ResilientImage
                src={activeMedia.posterUrl}
                alt={activeMedia.title}
                className={`w-full h-full object-cover transition-transform duration-[4000ms] ease-out ${
                  activeMedia.type === 'video' && videoPlaying
                    ? 'scale-105'
                    : 'scale-100'
                }`}
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20"
              />
              {activeMedia.type === 'video' && (
                <button
                  type="button"
                  onClick={() => setVideoPlaying((p) => !p)}
                  aria-label={videoPlaying ? 'Pausar reprodução' : 'Reproduzir'}
                  className="absolute bottom-4 right-4 min-h-[44px] px-3.5 rounded-xl bg-black/70 border border-[#D4AF37]/40 text-xs font-medium text-[#F8E49D] inline-flex items-center gap-1.5 backdrop-blur-sm"
                >
                  {videoPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pausar</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>Reproduzir</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <p className="text-sm text-[#D6CFC2] leading-relaxed">
              {activeMedia.description}
            </p>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setActiveMedia(null);
                  navigate('/chatbot');
                }}
                className="ps-outline-button min-h-[42px] px-4 py-2 rounded-xl text-xs font-medium"
              >
                Tirar Dúvida no Chatbot
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveMedia(null);
                  navigate('/entrar/cliente');
                }}
                className="ps-gold-button min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold"
              >
                Agendar ou Comprar
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
