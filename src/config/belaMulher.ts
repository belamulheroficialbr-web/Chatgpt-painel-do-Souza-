export const BELA_MULHER_ASSETS = {
  heroBanner: '/src/assets/images/bela_mulher_hero_banner_1795471275078.jpg',
  promoSerum: '/src/assets/images/bela_mulher_promo_2_1795471274401.jpg',
  verticalPortrait: '/src/assets/images/bela_mulher_vertical_1_1795471275076.jpg',
  verticalRitual: '/src/assets/images/bela_mulher_vertical_2_1795471275339.jpg',
  chatbotAvatar: '/src/assets/images/bela_mulher_chatbot_avatar_1795471275640.jpg',
  studioModel: '/src/assets/images/vitrine_produto_modelo_1795465997068.jpg',
  goldBanner: '/src/assets/images/vitrine_banner_ouro_1795465995308.jpg',
  admHeroBanner: '/src/assets/images/bela_mulher_adm_hero_1795663108017.jpg',
  clienteHeroBanner: '/src/assets/images/bela_mulher_cliente_hero_1795664613494.jpg',
  profissionalHeroBanner: '/src/assets/images/bela_mulher_profissional_hero_1795664614637.jpg',
};

export interface VerticalShowcaseItem {
  id: string;
  title: string;
  category: string;
  type: 'video' | 'foto';
  durationOrLabel: string;
  posterUrl: string;
  description: string;
}

export const BELA_MULHER_BRAND = {
  name: 'BELA MULHER',
  displayTitle: 'Bela Mulher',
  slogan: 'Estética, Beleza & Curadoria Exclusiva',
};

export const DEFAULT_PROMO_BANNERS = [
  {
    id: 'promo-bm-1',
    title: 'Estética & Alta Curadoria Bela Mulher',
    subtitle:
      'Descubra rituais exclusivos de beleza, cuidados faciais e produtos selecionados para sua rotina.',
    ctaText: 'Explorar Vitrine',
    targetRoute: '/vitrine',
    imageUrl: BELA_MULHER_ASSETS.heroBanner,
  },
  {
    id: 'promo-bm-2',
    title: 'Coleção Radiance & Séruns Botânicos',
    subtitle:
      'Ativos de alta performance com acabamento luminoso para pele e cabelos impecáveis.',
    ctaText: 'Falar com Assistente',
    targetRoute: '/chatbot',
    imageUrl: BELA_MULHER_ASSETS.promoSerum,
  },
  {
    id: 'promo-bm-3',
    title: 'Experiência Exclusiva no Estúdio',
    subtitle:
      'Agende seu horário com nossas especialistas e acompanhe seus procedimentos no Painel Cliente.',
    ctaText: 'Área do Cliente',
    targetRoute: '/entrar/cliente',
    imageUrl: BELA_MULHER_ASSETS.goldBanner,
  },
];

export const VERTICAL_SHOWCASE_ITEMS: VerticalShowcaseItem[] = [
  {
    id: 'v-1',
    title: 'Glow Facial & Luminosidade',
    category: 'Estética Facial',
    type: 'video',
    durationOrLabel: '0:24 · Vertical',
    posterUrl: BELA_MULHER_ASSETS.verticalPortrait,
    description:
      'Protocolo de revitalização facial com séruns dourados, massagem modeladora e acabamento acetinado.',
  },
  {
    id: 'v-2',
    title: 'Ritual Botânico Capilar',
    category: 'Terapia Capilar',
    type: 'video',
    durationOrLabel: '0:18 · Vertical',
    posterUrl: BELA_MULHER_ASSETS.verticalRitual,
    description:
      'Aplicação de elixir nutritivo e escovação de alto brilho para recuperação imediata da fibra capilar.',
  },
  {
    id: 'v-3',
    title: 'Curadoria Signature Studio',
    category: 'Ambiente',
    type: 'foto',
    durationOrLabel: 'Galeria Editorial',
    posterUrl: BELA_MULHER_ASSETS.studioModel,
    description:
      'Detalhes da nossa curadoria de acessórios e cosméticos selecionados para o cuidado diário.',
  },
  {
    id: 'v-4',
    title: 'Atendimento & Acolhimento',
    category: 'Experiência',
    type: 'foto',
    durationOrLabel: 'Espaço Bela Mulher',
    posterUrl: BELA_MULHER_ASSETS.heroBanner,
    description:
      'Cabines confortáveis, iluminação quente e acompanhamento individualizado em cada visita.',
  },
];
