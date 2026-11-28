import {
  LayoutDashboard,
  Store,
  Package,
  Layers,
  ShoppingBag,
  Users,
  TicketPercent,
  Wallet,
  BarChart3,
  MessageSquare,
  Bell,
  Settings,
  LucideIcon,
} from 'lucide-react';
import { ModuleId } from '../types/panel';

export interface NavItem {
  id: ModuleId;
  label: string;
  shortTitle: string;
  description: string;
  icon: LucideIcon;
  group: 'Visão Geral' | 'Vitrine & Catálogo' | 'Operações' | 'Gestão & Conta';
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    shortTitle: 'Dashboard',
    description: 'Indicadores gerais, vendas reais e desempenho da vitrine',
    icon: LayoutDashboard,
    group: 'Visão Geral',
  },
  {
    id: 'vitrine',
    label: 'Vitrine & Banners',
    shortTitle: 'Vitrine Digital',
    description: 'Aparência pública, banners promocionais e pré-visualização',
    icon: Store,
    group: 'Vitrine & Catálogo',
  },
  {
    id: 'produtos',
    label: 'Produtos',
    shortTitle: 'Produtos',
    description: 'Cadastro completo, preços, margens e visibilidade na vitrine',
    icon: Package,
    group: 'Vitrine & Catálogo',
  },
  {
    id: 'categorias-estoque',
    label: 'Categorias & Estoque',
    shortTitle: 'Categorias e Estoque',
    description: 'Organização por categorias e controle de entradas e saídas',
    icon: Layers,
    group: 'Vitrine & Catálogo',
  },
  {
    id: 'pedidos',
    label: 'Pedidos & Vendas',
    shortTitle: 'Pedidos e Vendas',
    description: 'Registro de vendas, acompanhamento de status e faturamento',
    icon: ShoppingBag,
    group: 'Operações',
  },
  {
    id: 'clientes-profissionais',
    label: 'Clientes & Equipe',
    shortTitle: 'Clientes e Profissionais',
    description: 'Base de clientes, parceiros e profissionais vinculados',
    icon: Users,
    group: 'Operações',
  },
  {
    id: 'cupons',
    label: 'Cupons & Promoções',
    shortTitle: 'Cupons e Promoções',
    description: 'Regras de desconto, validade e acompanhamento de usos',
    icon: TicketPercent,
    group: 'Operações',
  },
  {
    id: 'financeiro',
    label: 'Financeiro & Caixa',
    shortTitle: 'Financeiro e Fluxo',
    description: 'Fluxo de caixa, entradas, despesas e conciliação',
    icon: Wallet,
    group: 'Gestão & Conta',
  },
  {
    id: 'relatorios',
    label: 'Relatórios',
    shortTitle: 'Relatórios e Estatísticas',
    description: 'Análises consolidadas de estoque, vendas e métodos de pagamento',
    icon: BarChart3,
    group: 'Gestão & Conta',
  },
  {
    id: 'chat',
    label: 'Chat & Atendimento',
    shortTitle: 'Chat e Atendimento',
    description: 'Central de chamados e atendimento ao cliente',
    icon: MessageSquare,
    group: 'Gestão & Conta',
  },
  {
    id: 'notificacoes',
    label: 'Notificações',
    shortTitle: 'Notificações',
    description: 'Alertas operacionais de estoque, pedidos e atendimentos',
    icon: Bell,
    group: 'Gestão & Conta',
  },
  {
    id: 'configuracoes',
    label: 'Configurações',
    shortTitle: 'Configurações e Conta',
    description: 'Dados da conta, segurança, preferências e backup JSON',
    icon: Settings,
    group: 'Gestão & Conta',
  },
];

export const NAV_GROUPS: NavItem['group'][] = [
  'Visão Geral',
  'Vitrine & Catálogo',
  'Operações',
  'Gestão & Conta',
];
