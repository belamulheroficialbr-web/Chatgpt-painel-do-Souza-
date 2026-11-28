import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  DollarSign,
  Layers,
  MessageSquare,
  Package,
  Plus,
  Settings,
  ShoppingBag,
  Store,
  TicketPercent,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { usePanelStore } from '../store/usePanelStore';
import type { ModuleId } from '../types/panel';
import { formatCurrency, formatDateTime, formatNumber } from '../utils/formatters';

interface DashboardModuleProps {
  onOpenNewOrder: () => void;
}

export function DashboardModule({ onOpenNewOrder }: DashboardModuleProps) {
  const { state, setActiveModule, setConfigSection } = usePanelStore();
  const [periodDays, setPeriodDays] = useState<7 | 30 | 90>(30);
  const [hoveredBarIndex, setHoveredBarIndex] = useState<number | null>(null);

  const metrics = useMemo(() => {
    const validOrders = state.orders.filter((o) => o.status !== 'Cancelado');
    const totalSalesRevenue = validOrders.reduce((acc, o) => acc + o.total, 0);
    const totalOrders = validOrders.length;
    const avgTicket = totalOrders > 0 ? totalSalesRevenue / totalOrders : 0;

    const paidEntries = state.financialEntries.filter((f) => f.status === 'Pago');
    const totalInflow = paidEntries
      .filter((f) => f.type === 'entrada')
      .reduce((acc, f) => acc + f.amount, 0);
    const totalOutflow = paidEntries
      .filter((f) => f.type === 'saida')
      .reduce((acc, f) => acc + f.amount, 0);
    const netBalance = totalInflow - totalOutflow;

    const activeProducts = state.products.filter((p) => p.active).length;
    const lowStockProducts = state.products.filter((p) => p.stock <= p.minStock);
    const stockValuation = state.products.reduce(
      (acc, p) => acc + p.price * p.stock,
      0
    );

    return {
      totalSalesRevenue,
      totalOrders,
      avgTicket,
      totalInflow,
      totalOutflow,
      netBalance,
      activeProducts,
      totalProducts: state.products.length,
      lowStockProducts,
      stockValuation,
      totalCustomers: state.customers.length,
    };
  }, [state.orders, state.financialEntries, state.products, state.customers.length]);

  const chartSeries = useMemo(() => {
    const now = new Date();
    const bucketCount = periodDays === 7 ? 7 : periodDays === 30 ? 10 : 12;
    const bucketSizeDays = periodDays / bucketCount;
    const buckets: {
      label: string;
      sales: number;
      expenses: number;
      orders: number;
    }[] = [];

    for (let i = bucketCount - 1; i >= 0; i--) {
      const end = new Date(now);
      end.setDate(now.getDate() - Math.floor(i * bucketSizeDays));
      end.setHours(23, 59, 59, 999);

      const start = new Date(now);
      start.setDate(now.getDate() - Math.floor((i + 1) * bucketSizeDays));
      start.setHours(23, 59, 59, 999);

      const label = new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
      }).format(end);

      const sales = state.orders
        .filter((o) => {
          if (o.status === 'Cancelado') return false;
          const d = new Date(o.createdAt);
          return d > start && d <= end;
        })
        .reduce((acc, o) => acc + o.total, 0);

      const orders = state.orders.filter((o) => {
        if (o.status === 'Cancelado') return false;
        const d = new Date(o.createdAt);
        return d > start && d <= end;
      }).length;

      const expenses = state.financialEntries
        .filter((f) => {
          if (f.type !== 'saida' || f.status !== 'Pago') return false;
          const d = f.date ? new Date(`${f.date}T12:00:00`) : new Date(f.createdAt);
          return d > start && d <= end;
        })
        .reduce((acc, f) => acc + f.amount, 0);

      buckets.push({ label, sales, expenses, orders });
    }

    const maxValue = Math.max(
      1,
      ...buckets.map((b) => Math.max(b.sales, b.expenses))
    );

    return { buckets, maxValue };
  }, [periodDays, state.orders, state.financialEntries]);

  const hasChartData = chartSeries.buckets.some((b) => b.sales > 0 || b.expenses > 0);

  const statusDistribution = useMemo(() => {
    const map: Record<string, number> = {
      Pendente: 0,
      Confirmado: 0,
      'Em separacao': 0,
      Enviado: 0,
      Entregue: 0,
      Cancelado: 0,
    };
    state.orders.forEach((o) => {
      map[o.status] = (map[o.status] ?? 0) + 1;
    });
    return Object.entries(map);
  }, [state.orders]);

  return (
    <div className="space-y-6">
      {/* Top Executive Summary Banner */}
      <section className="ps-surface rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-medium text-[#D4AF37]">
            Visão Executiva · {state.vitrine.storeName}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#F4EFE6]">
            Controle em tempo real da sua operação digital
          </h2>
          <p className="text-sm text-[#A8A296] leading-relaxed">
            Todos os indicadores abaixo refletem exclusivamente os pedidos, produtos e movimentações financeiras reais cadastrados neste painel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setActiveModule('produtos')}
            className="ps-outline-button inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap shrink-0"
          >
            <Package className="w-4 h-4 text-[#E6C567]" />
            <span>Cadastrar Produto</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewOrder}
            className="ps-gold-button inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar Pedido</span>
          </button>
        </div>
      </section>

      {/* Primary KPI Grid (4 Columns) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="ps-surface rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#A8A296]">
              Faturamento em Pedidos
            </span>
            <DollarSign className="w-4 h-4 text-[#E6C567]" />
          </div>
          <div>
            <div className="font-mono text-2xl font-semibold text-[#F4EFE6] tabular-nums">
              {formatCurrency(metrics.totalSalesRevenue)}
            </div>
            <div className="text-xs text-[#8D877D] mt-1 font-mono tabular-nums">
              Ticket médio: {formatCurrency(metrics.avgTicket)}
            </div>
          </div>
        </div>

        <div className="ps-surface rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#A8A296]">
              Pedidos Válidos
            </span>
            <ShoppingBag className="w-4 h-4 text-[#E6C567]" />
          </div>
          <div>
            <div className="font-mono text-2xl font-semibold text-[#F4EFE6] tabular-nums">
              {formatNumber(metrics.totalOrders)}
            </div>
            <div className="text-xs text-[#8D877D] mt-1 font-mono tabular-nums">
              Total registrado: {formatNumber(state.orders.length)} pedido(s)
            </div>
          </div>
        </div>

        <div className="ps-surface rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#A8A296]">
              Saldo Líquido em Caixa
            </span>
            <TrendingUp className="w-4 h-4 text-[#E6C567]" />
          </div>
          <div>
            <div
              className={`font-mono text-2xl font-semibold tabular-nums ${
                metrics.netBalance < 0 ? 'text-red-400' : 'text-[#F4EFE6]'
              }`}
            >
              {formatCurrency(metrics.netBalance)}
            </div>
            <div className="flex items-center gap-3 text-xs text-[#8D877D] mt-1 font-mono tabular-nums">
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <ArrowUpRight className="w-3.5 h-3.5" />
                {formatCurrency(metrics.totalInflow)}
              </span>
              <span className="inline-flex items-center gap-1 text-rose-400">
                <ArrowDownRight className="w-3.5 h-3.5" />
                {formatCurrency(metrics.totalOutflow)}
              </span>
            </div>
          </div>
        </div>

        <div className="ps-surface rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#A8A296]">
              Catálogo & Valor em Estoque
            </span>
            <Layers className="w-4 h-4 text-[#E6C567]" />
          </div>
          <div>
            <div className="font-mono text-2xl font-semibold text-[#F4EFE6] tabular-nums">
              {formatCurrency(metrics.stockValuation)}
            </div>
            <div className="text-xs text-[#8D877D] mt-1 font-mono tabular-nums">
              {formatNumber(metrics.activeProducts)} ativo(s) ·{' '}
              {formatNumber(metrics.totalCustomers)} cliente(s)
            </div>
          </div>
        </div>
      </section>

      {/* Central Module Shortcuts Grid (2 cols mobile, 4 cols sm+) */}
      <section aria-label="Atalhos visuais dos módulos" className="space-y-3.5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h3 className="font-display text-base sm:text-lg font-semibold text-[#F4EFE6]">
              Atalhos dos Módulos
            </h3>
            <p className="text-xs text-[#8D877D]">
              Acesse diretamente qualquer área de gestão do painel
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {(
            [
              {
                id: 'pedidos' as ModuleId,
                title: 'Pedidos',
                detail: `${formatNumber(metrics.totalOrders)} válido(s)`,
                icon: ShoppingBag,
              },
              {
                id: 'produtos' as ModuleId,
                title: 'Produtos',
                detail: `${formatNumber(metrics.activeProducts)} ativo(s)`,
                icon: Package,
              },
              {
                id: 'vitrine' as ModuleId,
                title: 'Vitrine',
                detail: `${formatNumber(state.banners.filter((b) => b.active).length)} banner(s)`,
                icon: Store,
              },
              {
                id: 'clientes-profissionais' as ModuleId,
                title: 'Clientes',
                detail: `${formatNumber(state.customers.length + state.professionals.length)} registro(s)`,
                icon: Users,
              },
              {
                id: 'financeiro' as ModuleId,
                title: 'Financeiro',
                detail: `${formatNumber(state.financialEntries.length)} lançamento(s)`,
                icon: Wallet,
              },
              {
                id: 'categorias-estoque' as ModuleId,
                title: 'Estoque',
                detail: `${formatNumber(metrics.lowStockProducts.length)} alerta(s)`,
                icon: Layers,
              },
              {
                id: 'relatorios' as ModuleId,
                title: 'Relatórios',
                detail: 'Métricas e análises',
                icon: BarChart3,
              },
              {
                id: 'configuracoes' as ModuleId,
                title: 'Configurações',
                detail: 'Conta, temas e acesso',
                icon: Settings,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'configuracoes') {
                    setConfigSection('conta');
                  }
                  setActiveModule(item.id);
                }}
                className="group ps-surface-interactive rounded-2xl p-4 text-left flex flex-col justify-between gap-3 min-h-[108px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className="w-10 h-10 rounded-xl bg-[#D4AF37]/12 border border-[#D4AF37]/25 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-[#E6C567]" />
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-[#6E6A63] group-hover:text-[#E6C567] transition-colors shrink-0" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm sm:text-base font-semibold text-[#F4EFE6] truncate">
                    {item.title}
                  </div>
                  <div className="text-xs text-[#8D877D] font-mono tabular-nums truncate mt-0.5">
                    {item.detail}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Chart + Order Status Breakdown */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left 2 Columns: Revenue & Expenses Chart */}
        <div className="xl:col-span-2 ps-surface rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#F4EFE6]">
                Desempenho de Vendas e Saídas
              </h3>
              <p className="text-xs text-[#8D877D] mt-0.5">
                Comparativo por período baseado nos registros reais do painel
              </p>
            </div>

            <div className="inline-flex items-center p-1 rounded-xl bg-[#090B0F] border border-[#D4AF37]/16 self-start">
              {([7, 30, 90] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setPeriodDays(days)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    periodDays === days
                      ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                      : 'text-[#A8A296] hover:text-[#F4EFE6]'
                  }`}
                >
                  {days} dias
                </button>
              ))}
            </div>
          </div>

          {!hasChartData ? (
            <div className="h-[260px] rounded-xl border border-dashed border-[#D4AF37]/20 bg-[#090B0F]/60 flex flex-col items-center justify-center p-6 text-center">
              <ShoppingBag className="w-8 h-8 text-[#D4AF37]/50 mb-3" />
              <p className="text-sm font-medium text-[#F4EFE6]">
                Nenhuma venda ou movimentação financeira registrada neste período
              </p>
              <p className="text-xs text-[#8D877D] mt-1 max-w-md">
                O gráfico é alimentado automaticamente assim que você registrar pedidos em Pedidos & Vendas ou lançamentos no Financeiro.
              </p>
              <button
                type="button"
                onClick={onOpenNewOrder}
                className="mt-4 ps-outline-button px-4 py-2 rounded-xl text-xs font-medium"
              >
                Registrar primeiro pedido
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Interactive SVG Bar Comparison */}
              <div className="relative h-[240px] w-full pt-4">
                <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                  {[1, 0.75, 0.5, 0.25, 0].map((tick) => (
                    <div
                      key={tick}
                      className="flex items-center gap-3 border-b border-white/[0.04] pb-1"
                    >
                      <span className="font-mono text-[10px] text-[#6E6A63] w-20 text-right tabular-nums shrink-0">
                        {formatCurrency(chartSeries.maxValue * tick)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="relative h-full pl-24 pr-2 flex items-end justify-between gap-2">
                  {chartSeries.buckets.map((bucket, idx) => {
                    const salesHeight = (bucket.sales / chartSeries.maxValue) * 100;
                    const expenseHeight =
                      (bucket.expenses / chartSeries.maxValue) * 100;
                    const isHovered = hoveredBarIndex === idx;

                    return (
                      <div
                        key={bucket.label + idx}
                        className="relative flex-1 h-full flex flex-col justify-end items-center group"
                        onMouseEnter={() => setHoveredBarIndex(idx)}
                        onMouseLeave={() => setHoveredBarIndex(null)}
                      >
                        {isHovered && (
                          <div className="absolute -top-2 z-20 px-3 py-2 rounded-xl bg-[#0D0F14] border border-[#D4AF37]/40 shadow-xl text-left pointer-events-none whitespace-nowrap">
                            <div className="text-[11px] font-medium text-[#E6C567]">
                              Até {bucket.label}
                            </div>
                            <div className="font-mono text-xs text-[#F4EFE6] tabular-nums">
                              Vendas: {formatCurrency(bucket.sales)}
                            </div>
                            <div className="font-mono text-xs text-rose-400 tabular-nums">
                              Saídas: {formatCurrency(bucket.expenses)}
                            </div>
                          </div>
                        )}

                        <div className="w-full max-w-[36px] h-[190px] flex items-end justify-center gap-1">
                          <div
                            style={{ height: `${Math.max(salesHeight, bucket.sales > 0 ? 4 : 0)}%` }}
                            className="w-1/2 rounded-t-md bg-gradient-to-t from-[#9A7422] via-[#D4AF37] to-[#F3D578] transition-all duration-200"
                          />
                          <div
                            style={{ height: `${Math.max(expenseHeight, bucket.expenses > 0 ? 4 : 0)}%` }}
                            className="w-1/2 rounded-t-md bg-gradient-to-t from-rose-900/80 to-rose-400/85 transition-all duration-200"
                          />
                        </div>
                        <span className="mt-2 font-mono text-[10px] text-[#8D877D] tabular-nums">
                          {bucket.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-5 text-xs text-[#A8A296] pt-2 border-t ps-hairline">
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-3 rounded-xs bg-[#D4AF37]" />
                  Vendas
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-3 rounded-xs bg-rose-400" />
                  Saídas Pagas
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Orders by Status & Low Stock Alerts */}
        <div className="space-y-6">
          <div className="ps-surface rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-semibold text-[#F4EFE6]">
                Pedidos por Status
              </h3>
              <button
                type="button"
                onClick={() => setActiveModule('pedidos')}
                className="text-xs text-[#E6C567] hover:underline"
              >
                Ver todos
              </button>
            </div>
            <div className="space-y-2.5">
              {statusDistribution.map(([status, count]) => {
                const pct =
                  state.orders.length > 0
                    ? Math.round((count / state.orders.length) * 100)
                    : 0;
                return (
                  <div key={status} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#D5CFC4]">
                        {status === 'Em separacao' ? 'Em separação' : status}
                      </span>
                      <span className="font-mono text-[#A8A296] tabular-nums">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/[0.05] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#9A7422] to-[#F3D578] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="ps-surface rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-semibold text-[#F4EFE6]">
                Atenção de Estoque
              </h3>
              <button
                type="button"
                onClick={() => setActiveModule('categorias-estoque')}
                className="text-xs text-[#E6C567] hover:underline"
              >
                Gerenciar
              </button>
            </div>

            {metrics.lowStockProducts.length === 0 ? (
              <p className="text-xs text-[#8D877D] leading-relaxed">
                {state.products.length === 0
                  ? 'Nenhum produto cadastrado ainda. Cadastre itens para monitorar níveis mínimos automaticamente.'
                  : 'Todos os produtos estão acima do estoque mínimo configurado.'}
              </p>
            ) : (
              <ul className="space-y-2.5">
                {metrics.lowStockProducts.slice(0, 4).map((prod) => (
                  <li
                    key={prod.id}
                    className="flex items-center justify-between gap-3 py-2 border-b last:border-b-0 ps-hairline"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="text-xs font-medium text-[#F4EFE6] truncate">
                        {prod.name}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-amber-400 tabular-nums shrink-0">
                      {prod.stock} / mín {prod.minStock}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Recent Orders & Quick Module Access */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 ps-surface rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-[#F4EFE6]">
                Últimos Pedidos Reais
              </h3>
              <p className="text-xs text-[#8D877D]">
                Movimentações recentes registradas no painel
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('pedidos')}
              className="ps-outline-button px-3 py-1.5 rounded-lg text-xs font-medium"
            >
              Abrir Pedidos
            </button>
          </div>

          {state.orders.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#8D877D]">
              Nenhum pedido registrado até o momento.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b ps-hairline text-[11px] font-medium text-[#8D877D]">
                    <th className="py-2.5 pr-4">Código</th>
                    <th className="py-2.5 pr-4">Cliente</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Data</th>
                    <th className="py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04] text-sm">
                  {state.orders.slice(0, 5).map((order) => (
                    <tr key={order.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-4 font-mono text-xs text-[#E6C567] tabular-nums">
                        {order.code}
                      </td>
                      <td className="py-3 pr-4 text-[#F4EFE6] truncate max-w-[180px]">
                        {order.customerName}
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#D5CFC4]">
                        {order.status === 'Em separacao' ? 'Em separação' : order.status}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-[#8D877D] tabular-nums">
                        {formatDateTime(order.createdAt)}
                      </td>
                      <td className="py-3 text-right font-mono text-xs font-semibold text-[#F4EFE6] tabular-nums">
                        {formatCurrency(order.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="ps-surface rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-[#F4EFE6]">
              Atendimento e Alertas
            </h3>
            <p className="text-xs text-[#8D877D] mt-0.5">
              Acesso rápido aos canais de suporte, cupons e avisos
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2.5">
            <button
              type="button"
              onClick={() => setActiveModule('chat')}
              className="ps-surface-interactive rounded-xl p-3.5 flex items-center justify-between text-left"
            >
              <span className="flex items-center gap-3">
                <MessageSquare className="w-4 h-4 text-[#E6C567]" />
                <span className="text-sm font-medium text-[#F4EFE6]">
                  Chat & Atendimento
                </span>
              </span>
              <span className="font-mono text-xs text-[#8D877D] tabular-nums">
                {state.chatTickets.filter((t) => t.status !== 'Resolvido').length} abertos
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveModule('cupons')}
              className="ps-surface-interactive rounded-xl p-3.5 flex items-center justify-between text-left"
            >
              <span className="flex items-center gap-3">
                <TicketPercent className="w-4 h-4 text-[#E6C567]" />
                <span className="text-sm font-medium text-[#F4EFE6]">
                  Cupons & Promoções
                </span>
              </span>
              <span className="font-mono text-xs text-[#8D877D] tabular-nums">
                {state.coupons.filter((c) => c.active).length} ativos
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveModule('notificacoes')}
              className="ps-surface-interactive rounded-xl p-3.5 flex items-center justify-between text-left"
            >
              <span className="flex items-center gap-3">
                <Bell className="w-4 h-4 text-[#E6C567]" />
                <span className="text-sm font-medium text-[#F4EFE6]">
                  Central de Notificações
                </span>
              </span>
              <span className="font-mono text-xs text-[#8D877D] tabular-nums">
                {state.notifications.filter((n) => !n.read).length} não lidas
              </span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
