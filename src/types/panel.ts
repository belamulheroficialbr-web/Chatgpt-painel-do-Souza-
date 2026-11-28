import type { CinematicIntroConfig } from './intro';

export type ModuleId =
  | 'dashboard'
  | 'vitrine'
  | 'produtos'
  | 'categorias-estoque'
  | 'pedidos'
  | 'clientes-profissionais'
  | 'cupons'
  | 'financeiro'
  | 'relatorios'
  | 'chat'
  | 'notificacoes'
  | 'configuracoes';

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  displayOrder: number;
  active: boolean;
  createdAt: string;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  categoryId: string;
  price: number;
  promoPrice: number | null;
  costPrice: number;
  stock: number;
  minStock: number;
  description: string;
  imageUrl: string;
  active: boolean;
  featured: boolean;
  createdAt: string;
  updatedAt: string;
}

export type StockMovementType = 'entrada' | 'saida' | 'ajuste';

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  type: StockMovementType;
  quantity: number;
  previousStock: number;
  newStock: number;
  reason: string;
  createdAt: string;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  ctaText: string;
  targetUrl: string;
  imageUrl: string;
  position: 'hero' | 'destaque' | 'rodape';
  active: boolean;
  displayOrder: number;
  createdAt: string;
}

export type BannerTransition = 'fade' | 'slide' | 'zoom';
export type ProductCarouselMode = 'all' | 'featured' | 'custom';

export interface VitrineConfig {
  storeName: string;
  tagline: string;
  slug: string;
  whatsapp: string;
  instagram: string;
  layoutMode: 'grade' | 'editorial';
  showOutOfStock: boolean;
  enableWhatsappCheckout: boolean;
  announcementText: string;
  announcementActive: boolean;
  bannerAutoplay?: boolean;
  bannerDurationMs?: number;
  bannerTransition?: BannerTransition;
  productCarouselEnabled?: boolean;
  productCarouselTitle?: string;
  productCarouselAutoplay?: boolean;
  productCarouselDurationMs?: number;
  productCarouselMode?: ProductCarouselMode;
  productCarouselItemIds?: string[];
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  document: string;
  city: string;
  segment: 'Novo' | 'Recorrente' | 'VIP';
  notes: string;
  createdAt: string;
}

export interface Professional {
  id: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  commissionRate: number;
  active: boolean;
  notes: string;
  createdAt: string;
}

export type OrderStatus =
  | 'Pendente'
  | 'Confirmado'
  | 'Em separacao'
  | 'Enviado'
  | 'Entregue'
  | 'Cancelado';

export type PaymentMethod =
  | 'PIX'
  | 'Cartao de Credito'
  | 'Cartao de Debito'
  | 'Boleto'
  | 'Dinheiro'
  | 'Transferencia';

export interface OrderItem {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface Order {
  id: string;
  code: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  professionalId: string | null;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  couponCode: string | null;
  shippingCost: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentConfirmed: boolean;
  status: OrderStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Coupon {
  id: string;
  code: string;
  description: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderValue: number;
  maxUses: number | null;
  usedCount: number;
  expiresAt: string;
  active: boolean;
  createdAt: string;
}

export type FinancialEntryType = 'entrada' | 'saida';
export type FinancialEntryStatus = 'Pago' | 'Pendente';

export interface FinancialEntry {
  id: string;
  type: FinancialEntryType;
  category: string;
  description: string;
  amount: number;
  paymentMethod: PaymentMethod;
  status: FinancialEntryStatus;
  date: string;
  orderId: string | null;
  createdAt: string;
}

export type TicketStatus = 'Aberto' | 'Em atendimento' | 'Resolvido';
export type TicketChannel = 'Vitrine' | 'WhatsApp' | 'E-mail' | 'Instagram';

export interface ChatMessage {
  id: string;
  sender: 'cliente' | 'atendente';
  senderName: string;
  content: string;
  imageUrl?: string;
  createdAt: string;
}

export interface ChatTicket {
  id: string;
  protocol: string;
  customerId: string | null;
  customerName: string;
  customerContact: string;
  subject: string;
  channel: TicketChannel;
  status: TicketStatus;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export type NotificationCategory = 'Pedidos' | 'Estoque' | 'Financeiro' | 'Atendimento' | 'Sistema';

export interface AppNotification {
  id: string;
  title: string;
  description: string;
  category: NotificationCategory;
  targetModule: ModuleId;
  read: boolean;
  createdAt: string;
}

export interface AccountSettings {
  ownerName: string;
  roleTitle: string;
  email: string;
  phone: string;
  avatarUrl: string;
  companyDocument: string;
  currency: 'BRL';
  notifyLowStock: boolean;
  notifyNewOrders: boolean;
  notifySupportTickets: boolean;
  twoFactorEnabled: boolean;
}

export interface BusinessLinkItem {
  id: string;
  label: string;
  handleOrSubtitle?: string;
  url: string;
}

export interface BusinessInfo {
  establishmentName: string;
  fullAddress: string;
  phone: string;
  whatsapp: string;
  cnpj: string;
  openingHours: string;
  instagram: string;
  otherSocials: BusinessLinkItem[];
  links: BusinessLinkItem[];
  mapUrl: string;
  updatedAt: string;
}

export interface BrandConfig {
  appName: string;
  appSubtitle: string;
  logoUrl: string;
  loginTitle: string;
}

export type AgentSpecialistId =
  | 'atendimento'
  | 'comercial'
  | 'aprendizado'
  | 'tecnico';

export type KnowledgeCategory =
  | 'Atendimento'
  | 'Comercial'
  | 'Serviços'
  | 'Políticas'
  | 'Técnico';

export interface KnowledgeBaseEntry {
  id: string;
  category: KnowledgeCategory;
  title: string;
  content: string;
  active: boolean;
  approvedBy: string;
  createdAt: string;
  updatedAt: string;
}

export type AgentActionType =
  | 'knowledge_add'
  | 'knowledge_update'
  | 'knowledge_toggle'
  | 'knowledge_delete'
  | 'product_update_stock'
  | 'product_update_price'
  | 'vitrine_update'
  | 'ticket_status'
  | 'appointment_status';

export interface PendingAgentAction {
  id: string;
  specialist: AgentSpecialistId;
  actionType: AgentActionType;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  executionResult?: string;
}

export interface AdminAgentMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  specialist?: AgentSpecialistId;
  routingReason?: string;
  executedTool?: string;
  pendingAction?: PendingAgentAction;
  provider?: 'groq' | 'gemini' | 'system';
  createdAt: string;
}

export interface PanelState {
  vitrine: VitrineConfig;
  banners: Banner[];
  categories: Category[];
  products: Product[];
  stockMovements: StockMovement[];
  customers: Customer[];
  professionals: Professional[];
  orders: Order[];
  coupons: Coupon[];
  financialEntries: FinancialEntry[];
  chatTickets: ChatTicket[];
  notifications: AppNotification[];
  account: AccountSettings;
  businessInfo: BusinessInfo;
  brandConfig: BrandConfig;
  cinematicIntro?: CinematicIntroConfig;
}
