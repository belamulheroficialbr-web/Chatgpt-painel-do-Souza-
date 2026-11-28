import fs from 'node:fs';
import path from 'node:path';
import type {
  AdminAgentMessage,
  KnowledgeBaseEntry,
  PanelState,
} from '../src/types/panel.ts';
import {
  EMPTY_BUSINESS_INFO,
  normalizeBusinessInfo,
} from '../src/utils/businessInfo.ts';

export type UserRole = 'admin' | 'cliente' | 'profissional';

export interface UserPreferences {
  notifyOrders: boolean;
  notifyAppointments: boolean;
  notifyMessages: boolean;
}

export interface ServerUser {
  id: string;
  role: UserRole;
  email: string;
  username: string;
  name: string;
  phone: string;
  document: string;
  city: string;
  bio: string;
  specialties: string;
  avatarUrl: string;
  bannerUrl: string;
  approved: boolean;
  active: boolean;
  passwordHash: string;
  preferences: UserPreferences;
  supabaseUserId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUser {
  id: string;
  role: UserRole;
  email: string;
  username: string;
  name: string;
  phone: string;
  document: string;
  city: string;
  bio: string;
  specialties: string;
  avatarUrl: string;
  bannerUrl: string;
  approved: boolean;
  active: boolean;
  preferences: UserPreferences;
  createdAt: string;
  updatedAt: string;
}

export interface ServerSession {
  tokenHash: string;
  userId: string;
  role: UserRole;
  expiresAt: string;
  createdAt: string;
  supabaseAccessToken?: string;
  supabaseRefreshToken?: string;
  supabaseExpiresAt?: number;
  supabaseUserId?: string;
  supabaseAuthNotice?: string;
}

export interface PasswordResetRequest {
  id: string;
  userId: string;
  role: UserRole;
  identifier: string;
  userName: string;
  status: 'pendente' | 'concluido';
  createdAt: string;
}

export interface AppointmentRecord {
  id: string;
  code: string;
  clientId: string;
  clientName: string;
  professionalId: string;
  professionalName: string;
  serviceTitle: string;
  notes: string;
  procedureSummary: string;
  date: string;
  time: string;
  status: 'Agendado' | 'Confirmado' | 'Concluido' | 'Cancelado';
  createdAt: string;
  updatedAt: string;
}

export interface GalleryItemRecord {
  id: string;
  ownerId: string;
  ownerRole: UserRole;
  title: string;
  category: string;
  imageUrl: string;
  createdAt: string;
}

export interface IntegratedMessage {
  id: string;
  senderId: string;
  senderRole: UserRole;
  senderName: string;
  text: string;
  imageUrl: string;
  createdAt: string;
}

export interface IntegratedConversation {
  id: string;
  protocol: string;
  clientId: string;
  clientName: string;
  professionalId: string;
  professionalName: string;
  subject: string;
  status: 'Aberto' | 'Em atendimento' | 'Resolvido';
  messages: IntegratedMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface UserNotificationRecord {
  id: string;
  userId: string;
  title: string;
  description: string;
  category: 'Pedidos' | 'Agenda' | 'Chat' | 'Sistema';
  read: boolean;
  createdAt: string;
}

export interface ServerDatabase {
  users: ServerUser[];
  sessions: ServerSession[];
  passwordResets: PasswordResetRequest[];
  panelData: PanelState;
  appointments: AppointmentRecord[];
  gallery: GalleryItemRecord[];
  conversations: IntegratedConversation[];
  userNotifications: UserNotificationRecord[];
  knowledgeBase: KnowledgeBaseEntry[];
  adminAgentMessages: AdminAgentMessage[];
}

export const INITIAL_PANEL_DATA: PanelState = {
  vitrine: {
    storeName: 'Vitrine Bela Mulher',
    tagline: 'Curadoria exclusiva com acabamento de alto padrão',
    slug: 'vitrine-bela-mulher',
    whatsapp: '',
    instagram: '',
    layoutMode: 'grade',
    showOutOfStock: false,
    enableWhatsappCheckout: true,
    announcementText: '',
    announcementActive: false,
    bannerAutoplay: true,
    bannerDurationMs: 5000,
    bannerTransition: 'fade',
    productCarouselEnabled: true,
    productCarouselTitle: 'Destaques em Movimento',
    productCarouselAutoplay: true,
    productCarouselDurationMs: 4000,
    productCarouselMode: 'all',
    productCarouselItemIds: [],
  },
  banners: [],
  categories: [],
  products: [],
  stockMovements: [],
  customers: [],
  professionals: [],
  orders: [],
  coupons: [],
  financialEntries: [],
  chatTickets: [],
  notifications: [],
  account: {
    ownerName: 'Souza',
    roleTitle: 'Administrador Geral',
    email: 'belamulheroficial.br@gmail.com',
    phone: '',
    avatarUrl: '/src/assets/images/avatar_souza_1795465996556.jpg',
    companyDocument: '',
    currency: 'BRL',
    notifyLowStock: true,
    notifyNewOrders: true,
    notifySupportTickets: true,
    twoFactorEnabled: false,
  },
  businessInfo: {
    ...EMPTY_BUSINESS_INFO,
    otherSocials: [],
    links: [],
  },
  brandConfig: {
    appName: 'BELA MULHER',
    appSubtitle: 'Salão & Estética',
    logoUrl: '/src/assets/images/bela_mulher_chatbot_avatar_1795471275640.jpg',
    loginTitle: 'BELA MULHER',
  },
};

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'ps_database.json');

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function readDb(): ServerDatabase {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    const initial: ServerDatabase = {
      users: [],
      sessions: [],
      passwordResets: [],
      panelData: structuredClone(INITIAL_PANEL_DATA),
      appointments: [],
      gallery: [],
      conversations: [],
      userNotifications: [],
      knowledgeBase: [],
      adminAgentMessages: [],
    };
    writeDb(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerDatabase>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      passwordResets: Array.isArray(parsed.passwordResets) ? parsed.passwordResets : [],
      panelData: {
        ...INITIAL_PANEL_DATA,
        ...(parsed.panelData ?? {}),
        vitrine: {
          ...INITIAL_PANEL_DATA.vitrine,
          ...(parsed.panelData?.vitrine ?? {}),
        },
        brandConfig: {
          ...INITIAL_PANEL_DATA.brandConfig,
          ...(parsed.panelData?.brandConfig ?? {}),
        },
        account: {
          ...INITIAL_PANEL_DATA.account,
          ...(parsed.panelData?.account ?? {}),
        },
        businessInfo: normalizeBusinessInfo(parsed.panelData?.businessInfo),
      },
      appointments: Array.isArray(parsed.appointments) ? parsed.appointments : [],
      gallery: Array.isArray(parsed.gallery) ? parsed.gallery : [],
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      userNotifications: Array.isArray(parsed.userNotifications)
        ? parsed.userNotifications
        : [],
      knowledgeBase: Array.isArray(parsed.knowledgeBase) ? parsed.knowledgeBase : [],
      adminAgentMessages: Array.isArray(parsed.adminAgentMessages)
        ? parsed.adminAgentMessages
        : [],
    };
  } catch {
    return {
      users: [],
      sessions: [],
      passwordResets: [],
      panelData: structuredClone(INITIAL_PANEL_DATA),
      appointments: [],
      gallery: [],
      conversations: [],
      userNotifications: [],
      knowledgeBase: [],
      adminAgentMessages: [],
    };
  }
}

export function writeDb(db: ServerDatabase): void {
  ensureDataDir();
  const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function sanitizeUser(user: ServerUser): PublicUser {
  const { passwordHash: _ignored, ...rest } = user;
  return rest;
}

export function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/src/assets/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 5_500_000;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function serverId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
