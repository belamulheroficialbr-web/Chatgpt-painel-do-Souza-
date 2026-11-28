import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Info,
  Instagram,
  Link2,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  RefreshCw,
  Share2,
  ShieldCheck,
  Smartphone,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { BELA_MULHER_ASSETS, BELA_MULHER_BRAND } from '../../config/belaMulher';
import {
  useOnlineStatus,
  usePWAInstall,
  usePWAUpdate,
} from '../../hooks/usePWA';
import { useAuth } from '../../store/useAuth';
import { useRouter } from '../../store/useRouter';
import { BusinessInfo } from '../../types/panel';
import { apiRequest } from '../../utils/apiClient';
import {
  EMPTY_BUSINESS_INFO,
  getValidInstagram,
  getValidPhoneHref,
  getValidWhatsappHref,
  normalizeBusinessInfo,
  sanitizeHttpUrl,
} from '../../utils/businessInfo';
import { BusinessInfoManager } from '../shared/BusinessInfoManager';
import { EmptyState } from '../ui/EmptyState';
import { ResilientImage } from '../ui/ResilientImage';

interface StorefrontBusinessResp {
  businessInfo?: BusinessInfo;
}

export function SocialMediaView() {
  const { navigate } = useRouter();
  const [info, setInfo] = useState<BusinessInfo>(EMPTY_BUSINESS_INFO);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    apiRequest<StorefrontBusinessResp>('/api/storefront').then((res) => {
      if (!mounted) return;
      if (res.ok && res.data?.businessInfo) {
        setInfo(normalizeBusinessInfo(res.data.businessInfo));
      }
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const ig = getValidInstagram(info.instagram);
  const waHref = getValidWhatsappHref(info.whatsapp);

  const channels: Array<{
    id: string;
    name: string;
    handle: string;
    url: string;
  }> = [];

  if (ig) {
    channels.push({
      id: 'instagram',
      name: 'Instagram Oficial',
      handle: ig.display,
      url: ig.href,
    });
  }

  if (waHref) {
    channels.push({
      id: 'whatsapp',
      name: 'WhatsApp Atendimento',
      handle: info.whatsapp,
      url: waHref,
    });
  }

  for (const item of info.otherSocials) {
    const validUrl = sanitizeHttpUrl(item.url);
    if (validUrl) {
      channels.push({
        id: item.id,
        name: item.label,
        handle: item.handleOrSubtitle || item.url,
        url: validUrl,
      });
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="text-xs text-[#A8A296] hover:text-[#F8E49D] inline-flex items-center gap-1.5 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar ao Início</span>
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F4EFE6]">
            Redes Sociais · {info.establishmentName || BELA_MULHER_BRAND.displayTitle}
          </h1>
          <p className="text-sm text-[#A8A296] mt-1">
            Canais sociais oficiais cadastrados pelo estabelecimento.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="ps-surface rounded-2xl p-6 text-xs text-[#A8A296]">
          Carregando canais sociais cadastrados...
        </div>
      ) : channels.length === 0 ? (
        <EmptyState
          icon={Share2}
          title="Nenhuma rede social cadastrada"
          description="Os canais sociais oficiais serão exibidos aqui assim que forem cadastrados pela administração na página Informações."
          actionLabel="Ir para Informações"
          onAction={() => navigate('/informacoes')}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {channels.map((channel) => (
            <a
              key={channel.id}
              href={channel.url}
              target="_blank"
              rel="noopener noreferrer"
              className="ps-surface-interactive rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-base font-semibold text-[#F4EFE6]">
                    {channel.name}
                  </span>
                  <ExternalLink className="w-4 h-4 text-[#E6C567] shrink-0" />
                </div>
                <div className="text-xs font-mono text-[#E6C567] break-all">
                  {channel.handle}
                </div>
              </div>

              <div className="text-xs font-medium text-[#F8E49D] pt-2 border-t border-white/[0.06]">
                Abrir canal oficial
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

export function BusinessInfoView() {
  const { user } = useAuth();
  const { navigate } = useRouter();
  const [info, setInfo] = useState<BusinessInfo>(EMPTY_BUSINESS_INFO);
  const [loading, setLoading] = useState(true);

  const loadInfo = useCallback(async () => {
    const res = await apiRequest<StorefrontBusinessResp>('/api/storefront');
    if (res.ok && res.data?.businessInfo) {
      setInfo(normalizeBusinessInfo(res.data.businessInfo));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadInfo();
  }, [loadInfo]);

  const phoneHref = getValidPhoneHref(info.phone);
  const whatsappHref = getValidWhatsappHref(info.whatsapp);
  const ig = getValidInstagram(info.instagram);
  const safeMapUrl = sanitizeHttpUrl(info.mapUrl);

  const hasAnyPublicInfo = Boolean(
    info.establishmentName ||
      info.fullAddress ||
      info.phone ||
      info.whatsapp ||
      info.cnpj ||
      info.openingHours ||
      info.instagram ||
      info.mapUrl ||
      info.otherSocials.length > 0 ||
      info.links.length > 0
  );

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-8">
      <div>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="text-xs text-[#A8A296] hover:text-[#F8E49D] inline-flex items-center gap-1.5 mb-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Voltar ao Início</span>
        </button>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F4EFE6]">
          {info.establishmentName
            ? `${info.establishmentName} — Informações`
            : 'Informações do Estabelecimento'}
        </h1>
        <p className="text-sm text-[#A8A296] mt-1.5 max-w-3xl leading-relaxed">
          Dados comerciais, canais oficiais e localização publicados diretamente pela administração.
        </p>
      </div>

      {loading ? (
        <div className="ps-surface rounded-2xl p-6 text-xs text-[#A8A296]">
          Carregando informações do estabelecimento...
        </div>
      ) : !hasAnyPublicInfo ? (
        <EmptyState
          icon={Info}
          title="Nenhuma informação comercial cadastrada"
          description="Este espaço exibirá nome comercial, endereço, telefone, WhatsApp, CNPJ, horários, redes sociais e mapa apenas quando dados verdadeiros forem cadastrados pelo administrador."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Primary Contact & Business Data */}
          <div className="lg:col-span-7 ps-surface rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl overflow-hidden border border-[#D4AF37]/40 shrink-0">
                <ResilientImage
                  src={BELA_MULHER_ASSETS.chatbotAvatar}
                  alt={info.establishmentName || BELA_MULHER_BRAND.displayTitle}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <div className="font-display text-xl font-bold ps-gold-text truncate">
                  {info.establishmentName || BELA_MULHER_BRAND.displayTitle}
                </div>
                {info.cnpj ? (
                  <div className="text-xs font-mono text-[#A8A296] mt-0.5 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#E6C567] shrink-0" />
                    <span>CNPJ: {info.cnpj}</span>
                  </div>
                ) : (
                  <div className="text-xs text-[#A8A296]">
                    {BELA_MULHER_BRAND.slogan}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-4 border-t border-white/[0.07] pt-4 text-sm">
              {info.establishmentName && (
                <div className="flex items-start gap-3">
                  <Building2 className="w-4 h-4 text-[#E6C567] mt-1 shrink-0" />
                  <div>
                    <div className="font-medium text-[#F4EFE6]">
                      Nome do Estabelecimento
                    </div>
                    <div className="text-[#D6CFC2] mt-0.5">
                      {info.establishmentName}
                    </div>
                  </div>
                </div>
              )}

              {info.fullAddress && (
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#E6C567] mt-1 shrink-0" />
                  <div>
                    <div className="font-medium text-[#F4EFE6]">
                      Endereço Completo
                    </div>
                    <div className="text-[#D6CFC2] mt-0.5 whitespace-pre-line">
                      {info.fullAddress}
                    </div>
                  </div>
                </div>
              )}

              {info.openingHours && (
                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-[#E6C567] mt-1 shrink-0" />
                  <div className="w-full">
                    <div className="font-medium text-[#F4EFE6] mb-1">
                      Horários de Funcionamento
                    </div>
                    <div className="text-xs text-[#D6CFC2] whitespace-pre-line leading-relaxed">
                      {info.openingHours}
                    </div>
                  </div>
                </div>
              )}

              {(info.phone || info.whatsapp || info.instagram) && (
                <div className="flex flex-wrap gap-3 pt-2">
                  {info.phone &&
                    (phoneHref ? (
                      <a
                        href={phoneHref}
                        className="ps-outline-button min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2"
                      >
                        <Phone className="w-4 h-4 text-[#E6C567]" />
                        <span className="font-mono tabular-nums">
                          {info.phone}
                        </span>
                      </a>
                    ) : (
                      <div className="ps-outline-button min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2">
                        <Phone className="w-4 h-4 text-[#E6C567]" />
                        <span className="font-mono tabular-nums">
                          {info.phone}
                        </span>
                      </div>
                    ))}

                  {info.whatsapp &&
                    (whatsappHref ? (
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ps-gold-button min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2"
                      >
                        <MessageSquare className="w-4 h-4" />
                        <span>WhatsApp {info.whatsapp}</span>
                      </a>
                    ) : (
                      <div className="ps-outline-button min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2">
                        <MessageSquare className="w-4 h-4 text-[#E6C567]" />
                        <span>WhatsApp {info.whatsapp}</span>
                      </div>
                    ))}

                  {info.instagram &&
                    (ig ? (
                      <a
                        href={ig.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ps-outline-button min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2"
                      >
                        <Instagram className="w-4 h-4 text-[#E6C567]" />
                        <span>{ig.display}</span>
                      </a>
                    ) : null)}
                </div>
              )}
            </div>
          </div>

          {/* Map & Additional Links */}
          <div className="lg:col-span-5 space-y-6">
            <div className="ps-surface rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-display text-sm font-semibold text-[#F4EFE6]">
                    Localização no Mapa
                  </div>
                  <div className="text-xs text-[#A8A296]">
                    {safeMapUrl
                      ? 'Acesse a rota oficial no mapa.'
                      : 'Nenhum link de mapa cadastrado.'}
                  </div>
                </div>
                {safeMapUrl && (
                  <a
                    href={safeMapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ps-gold-button min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Abrir no Mapa</span>
                  </a>
                )}
              </div>

              {!safeMapUrl && (
                <div className="rounded-xl bg-[#090B0F] border border-dashed border-white/[0.08] p-4 text-xs text-[#6E6A63] italic">
                  A localização no mapa aparecerá aqui após ser cadastrada pelo administrador.
                </div>
              )}
            </div>

            {info.otherSocials.length > 0 && (
              <div className="ps-surface rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#F4EFE6]">
                  <Share2 className="w-4 h-4 text-[#E6C567]" />
                  <span>Outras Redes Sociais</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {info.otherSocials.map((social) => {
                    const url = sanitizeHttpUrl(social.url);
                    if (!url) return null;
                    return (
                      <a
                        key={social.id}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ps-outline-button px-3 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
                      >
                        <span>
                          {social.label}
                          {social.handleOrSubtitle
                            ? ` (${social.handleOrSubtitle})`
                            : ''}
                        </span>
                        <ExternalLink className="w-3 h-3 text-[#E6C567]" />
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            {info.links.length > 0 && (
              <div className="ps-surface rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#F4EFE6]">
                  <Link2 className="w-4 h-4 text-[#E6C567]" />
                  <span>Links Oficiais</span>
                </div>
                <div className="space-y-2">
                  {info.links.map((link) => {
                    const url = sanitizeHttpUrl(link.url);
                    if (!url) return null;
                    return (
                      <a
                        key={link.id}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 rounded-xl bg-[#090B0F] border border-white/[0.07] hover:border-[#D4AF37]/40 px-3.5 py-2.5 text-xs transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-[#F4EFE6] truncate">
                            {link.label}
                          </div>
                          {link.handleOrSubtitle && (
                            <div className="text-[11px] text-[#8D877D] truncate">
                              {link.handleOrSubtitle}
                            </div>
                          )}
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-[#E6C567] shrink-0" />
                      </a>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADM-only editor right inside Informações */}
      {user?.role === 'admin' && (
        <div className="pt-4 border-t border-[#D4AF37]/16">
          <BusinessInfoManager
            initialInfo={info}
            onUpdated={(next) => setInfo(next)}
          />
        </div>
      )}
    </div>
  );
}

export function PWAView() {
  const { navigate } = useRouter();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const {
    offlineReady,
    needRefresh,
    checking,
    lastCheckMsg,
    applyUpdate,
    checkForUpdates,
  } = usePWAUpdate();
  const [installFeedback, setInstallFeedback] = useState('');

  const handleInstall = async () => {
    const accepted = await install();
    setInstallFeedback(
      accepted
        ? 'Aplicativo Bela Mulher instalado na sua tela inicial.'
        : 'Instalação cancelada. Você pode tentar novamente a qualquer momento.'
    );
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="text-xs text-[#A8A296] hover:text-[#F8E49D] inline-flex items-center gap-1.5 mb-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Voltar ao Início</span>
        </button>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F4EFE6]">
          Aplicativo PWA · Bela Mulher
        </h1>
        <p className="text-sm text-[#A8A296] mt-1">
          Instale o Bela Mulher no celular ou computador para acesso rápido e experiência dedicada.
        </p>
      </div>

      {/* Main Install Card */}
      <div className="ps-surface rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl overflow-hidden border border-[#D4AF37]/45 shrink-0">
            <img
              src="/pwa-192x192.png"
              alt="Ícone PWA Bela Mulher"
              className="w-full h-full object-cover"
            />
          </div>
          <div>
            <div className="font-display text-lg font-bold ps-gold-text">
              Bela Mulher
            </div>
            <div className="text-xs text-[#A8A296]">
              Estética, Vitrine Digital e Assistente Virtual
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          {isInstalled ? (
            <div className="inline-flex items-center gap-2 text-sm font-medium text-emerald-300">
              <CheckCircle2 className="w-4 h-4" />
              <span>Aplicativo instalado em modo dedicado.</span>
            </div>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={handleInstall}
              className="ps-gold-button min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Instalar na Tela Inicial</span>
            </button>
          ) : isIOS ? (
            <div className="w-full rounded-xl bg-[#0B0D12] border border-[#D4AF37]/25 p-4 text-xs text-[#D6CFC2] space-y-1.5">
              <div className="font-semibold text-[#F8E49D]">
                Instalação no iPhone / iPad (Safari)
              </div>
              <p>
                1. Toque no botão <strong>Compartilhar</strong> na barra do Safari.
              </p>
              <p>
                2. Selecione <strong>Adicionar à Tela de Início</strong> e confirme em{' '}
                <strong>Adicionar</strong>.
              </p>
            </div>
          ) : (
            <div className="w-full rounded-xl bg-[#0B0D12] border border-white/[0.08] p-4 text-xs text-[#D6CFC2] flex items-start gap-2.5">
              <Smartphone className="w-4 h-4 text-[#E6C567] shrink-0 mt-0.5" />
              <span>
                Para instalar manualmente no Chrome ou Edge, abra o menu do navegador e selecione{' '}
                <strong>Instalar aplicativo</strong> ou{' '}
                <strong>Adicionar à tela inicial</strong>.
              </span>
            </div>
          )}

          {needRefresh && (
            <button
              type="button"
              onClick={applyUpdate}
              className="ps-gold-button min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Atualizar Agora</span>
            </button>
          )}

          <button
            type="button"
            disabled={checking}
            onClick={checkForUpdates}
            className="ps-outline-button min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            <span>Verificar Atualizações</span>
          </button>
        </div>

        {installFeedback && (
          <div className="text-xs text-[#F3D578]">{installFeedback}</div>
        )}
        {lastCheckMsg && (
          <div className="text-xs text-[#A8A296]">{lastCheckMsg}</div>
        )}
      </div>

      {/* Security & Offline Policy Transparency */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="ps-surface rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F4EFE6]">
            {isOnline ? (
              <Wifi className="w-4 h-4 text-[#E6C567]" />
            ) : (
              <WifiOff className="w-4 h-4 text-amber-400" />
            )}
            <span>Conectividade & Cache Público</span>
          </div>
          <p className="text-xs text-[#A8A296] leading-relaxed">
            Status atual: <strong>{isOnline ? 'Conectado' : 'Offline'}</strong>.{' '}
            {offlineReady
              ? 'Recursos públicos iniciais prontos para carregamento rápido.'
              : 'Service Worker ativo para recursos estáticos e catálogo público.'}
          </p>
        </div>

        <div className="ps-surface rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F4EFE6]">
            <ShieldCheck className="w-4 h-4 text-[#E6C567]" />
            <span>Privacidade Offline</span>
          </div>
          <p className="text-xs text-[#A8A296] leading-relaxed">
            Dados privados de Clientes, Profissionais, Pedidos, Financeiro e ADM operam exclusivamente via rede e nunca são gravados em cache offline compartilhado.
          </p>
        </div>
      </div>
    </div>
  );
}
