import React, { useMemo, useState } from 'react';
import { BarChart3, Download } from 'lucide-react';
import { usePanelStore } from '../store/usePanelStore';
import { downloadCsv, formatCurrency, formatNumber } from '../utils/formatters';

export function RelatoriosModule() {
  const { state } = usePanelStore();
  const [range, setRange] = useState<'7' | '30' | 'all'>('30');

  const filteredOrders = useMemo(() => {
    const valid = state.orders.filter((o) => o.status !== 'Cancelado');
    if (range === 'all') return valid;
    const days = Number(range);
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    return valid.filter((o) => new Date(o.createdAt) >= cutoff);
  }, [state.orders, range]);

  const report = useMemo(() => {
    const revenue = filteredOrders.reduce((acc, o) => acc + o.total, 0);
    const discounts = filteredOrders.reduce((acc, o) => acc + o.discount, 0);
    const itemsSold = filteredOrders.reduce(
      (acc, o) => acc + o.items.reduce((s, i) => s + i.quantity, 0),
      0
    );

    const byPayment = new Map<string, { count: number; total: number }>();
    filteredOrders.forEach((o) => {
      const prev = byPayment.get(o.paymentMethod) ?? { count: 0, total: 0 };
      byPayment.set(o.paymentMethod, {
        count: prev.count + 1,
        total: prev.total + o.total,
      });
    });

    const byProduct = new Map<string, { name: string; qty: number; total: number }>();
    filteredOrders.forEach((o) => {
      o.items.forEach((item) => {
        const prev = byProduct.get(item.productName) ?? {
          name: item.productName,
          qty: 0,
          total: 0,
        };
        byProduct.set(item.productName, {
          name: item.productName,
          qty: prev.qty + item.quantity,
          total: prev.total + item.total,
        });
      });
    });

    const stockCostValue = state.products.reduce(
      (acc, p) => acc + p.costPrice * p.stock,
      0
    );
    const stockRetailValue = state.products.reduce((acc, p) => {
      const effectivePrice =
        p.promoPrice && p.promoPrice > 0 ? p.promoPrice : p.price;
      return acc + effectivePrice * p.stock;
    }, 0);

    return {
      revenue,
      discounts,
      itemsSold,
      paymentRows: Array.from(byPayment.entries()),
      topProducts: Array.from(byProduct.values()).sort((a, b) => b.total - a.total),
      stockCostValue,
      stockRetailValue,
      potentialGrossProfit: Math.max(0, stockRetailValue - stockCostValue),
    };
  }, [filteredOrders, state.products]);

  const exportOrdersCsv = () => {
    downloadCsv(
      `relatorio-pedidos-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Código', 'Data', 'Cliente', 'Pagamento', 'Status', 'Subtotal', 'Desconto', 'Total'],
      filteredOrders.map((o) => [
        o.code,
        o.createdAt.slice(0, 10),
        o.customerName,
        o.paymentMethod,
        o.status,
        o.subtotal.toFixed(2).replace('.', ','),
        o.discount.toFixed(2).replace('.', ','),
        o.total.toFixed(2).replace('.', ','),
      ])
    );
  };

  const exportInventoryCsv = () => {
    downloadCsv(
      `relatorio-estoque-${new Date().toISOString().slice(0, 10)}.csv`,
      ['SKU', 'Produto', 'Estoque', 'Mínimo', 'Custo Unit.', 'Venda Unit.', 'Valor em Estoque'],
      state.products.map((p) => [
        p.sku,
        p.name,
        p.stock,
        p.minStock,
        p.costPrice.toFixed(2).replace('.', ','),
        p.price.toFixed(2).replace('.', ','),
        (p.price * p.stock).toFixed(2).replace('.', ','),
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="ps-surface rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center p-1 rounded-xl bg-[#090B0F] border border-[#D4AF37]/16 self-start">
          {[
            { id: '7', label: 'Últimos 7 dias' },
            { id: '30', label: 'Últimos 30 dias' },
            { id: 'all', label: 'Todo o período' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id as '7' | '30' | 'all')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                range === opt.id
                  ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                  : 'text-[#A8A296] hover:text-[#F4EFE6]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={exportOrdersCsv}
            className="ps-outline-button inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium"
          >
            <Download className="w-3.5 h-3.5 text-[#E6C567]" />
            <span>Exportar Vendas (CSV)</span>
          </button>
          <button
            type="button"
            onClick={exportInventoryCsv}
            className="ps-outline-button inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium"
          >
            <Download className="w-3.5 h-3.5 text-[#E6C567]" />
            <span>Exportar Estoque (CSV)</span>
          </button>
        </div>
      </div>

      {/* Consolidated Metrics */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="ps-surface rounded-2xl p-5">
          <div className="text-xs text-[#A8A296]">Receita no Período</div>
          <div className="font-mono text-2xl font-semibold text-[#F4EFE6] mt-2 tabular-nums">
            {formatCurrency(report.revenue)}
          </div>
          <div className="text-xs text-[#8D877D] mt-1 font-mono tabular-nums">
            {formatNumber(filteredOrders.length)} pedido(s) · {formatNumber(report.itemsSold)} item(ns)
          </div>
        </div>

        <div className="ps-surface rounded-2xl p-5">
          <div className="text-xs text-[#A8A296]">Descontos Concedidos</div>
          <div className="font-mono text-2xl font-semibold text-[#E6C567] mt-2 tabular-nums">
            {formatCurrency(report.discounts)}
          </div>
          <div className="text-xs text-[#8D877D] mt-1">Via cupons promocionais</div>
        </div>

        <div className="ps-surface rounded-2xl p-5">
          <div className="text-xs text-[#A8A296]">Custo Total em Estoque</div>
          <div className="font-mono text-2xl font-semibold text-[#F4EFE6] mt-2 tabular-nums">
            {formatCurrency(report.stockCostValue)}
          </div>
          <div className="text-xs text-[#8D877D] mt-1">
            Baseado no preço de custo cadastrado
          </div>
        </div>

        <div className="ps-surface rounded-2xl p-5">
          <div className="text-xs text-[#A8A296]">Potencial de Venda do Estoque</div>
          <div className="font-mono text-2xl font-semibold text-emerald-400 mt-2 tabular-nums">
            {formatCurrency(report.stockRetailValue)}
          </div>
          <div className="text-xs text-[#8D877D] mt-1 font-mono tabular-nums">
            Margem bruta potencial: {formatCurrency(report.potentialGrossProfit)}
          </div>
        </div>
      </section>

      {/* Detailed Breakdown Grids */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="ps-surface rounded-2xl p-6">
          <h3 className="font-display text-base font-semibold text-[#F4EFE6] mb-4">
            Vendas por Forma de Pagamento
          </h3>
          {report.paymentRows.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#8D877D]">
              <BarChart3 className="w-6 h-6 text-[#D4AF37]/40 mx-auto mb-2" />
              Sem vendas registradas no período selecionado.
            </div>
          ) : (
            <div className="space-y-3">
              {report.paymentRows.map(([method, info]) => {
                const pct =
                  report.revenue > 0
                    ? Math.round((info.total / report.revenue) * 100)
                    : 0;
                return (
                  <div key={method} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#F4EFE6] font-medium">
                        {method} ({info.count})
                      </span>
                      <span className="font-mono text-[#E6C567] tabular-nums">
                        {formatCurrency(info.total)} · {pct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/[0.05] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#9A7422] to-[#F3D578]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="ps-surface rounded-2xl p-6">
          <h3 className="font-display text-base font-semibold text-[#F4EFE6] mb-4">
            Produtos Mais Vendidos no Período
          </h3>
          {report.topProducts.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#8D877D]">
              <BarChart3 className="w-6 h-6 text-[#D4AF37]/40 mx-auto mb-2" />
              Nenhum item vendido no período selecionado.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {report.topProducts.slice(0, 6).map((prod) => (
                <div
                  key={prod.name}
                  className="py-2.5 flex items-center justify-between gap-4 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[#F4EFE6] truncate">
                      {prod.name}
                    </div>
                    <div className="font-mono text-[#8D877D] tabular-nums">
                      {prod.qty} unidade(s)
                    </div>
                  </div>
                  <div className="font-mono font-semibold text-[#E6C567] tabular-nums shrink-0">
                    {formatCurrency(prod.total)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
