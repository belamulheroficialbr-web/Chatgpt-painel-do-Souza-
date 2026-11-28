import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { usePanelStore } from '../store/usePanelStore';
import {
  FinancialEntryStatus,
  FinancialEntryType,
  PaymentMethod,
} from '../types/panel';
import { downloadCsv, formatCurrency, formatDate } from '../utils/formatters';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';

export function FinanceiroModule() {
  const {
    state,
    addFinancialEntry,
    updateFinancialEntry,
    deleteFinancialEntry,
  } = usePanelStore();

  const [confirmDeleteEntryId, setConfirmDeleteEntryId] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<'all' | FinancialEntryType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | FinancialEntryStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    type: 'entrada' as FinancialEntryType,
    category: 'Venda Direta',
    description: '',
    amount: 0,
    paymentMethod: 'PIX' as PaymentMethod,
    status: 'Pago' as FinancialEntryStatus,
    date: new Date().toISOString().slice(0, 10),
  });

  const summary = useMemo(() => {
    const paidIn = state.financialEntries
      .filter((f) => f.type === 'entrada' && f.status === 'Pago')
      .reduce((acc, f) => acc + f.amount, 0);
    const paidOut = state.financialEntries
      .filter((f) => f.type === 'saida' && f.status === 'Pago')
      .reduce((acc, f) => acc + f.amount, 0);
    const pendingIn = state.financialEntries
      .filter((f) => f.type === 'entrada' && f.status === 'Pendente')
      .reduce((acc, f) => acc + f.amount, 0);
    const pendingOut = state.financialEntries
      .filter((f) => f.type === 'saida' && f.status === 'Pendente')
      .reduce((acc, f) => acc + f.amount, 0);

    return {
      paidIn,
      paidOut,
      balance: paidIn - paidOut,
      pendingIn,
      pendingOut,
    };
  }, [state.financialEntries]);

  const filteredEntries = useMemo(() => {
    return state.financialEntries.filter((f) => {
      const mType = typeFilter === 'all' || f.type === typeFilter;
      const mStatus = statusFilter === 'all' || f.status === statusFilter;
      return mType && mStatus;
    });
  }, [state.financialEntries, typeFilter, statusFilter]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.description.trim() || form.amount <= 0) return;
    addFinancialEntry({
      type: form.type,
      category: form.category.trim() || 'Geral',
      description: form.description.trim(),
      amount: Math.max(0, Number(form.amount)),
      paymentMethod: form.paymentMethod,
      status: form.status,
      date: form.date,
      orderId: null,
    });
    setModalOpen(false);
    setForm({
      type: 'entrada',
      category: 'Venda Direta',
      description: '',
      amount: 0,
      paymentMethod: 'PIX',
      status: 'Pago',
      date: new Date().toISOString().slice(0, 10),
    });
  };

  const handleExportCsv = () => {
    downloadCsv(
      `fluxo-caixa-ps-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Data', 'Tipo', 'Categoria', 'Descrição', 'Pagamento', 'Status', 'Valor'],
      filteredEntries.map((f) => [
        f.date,
        f.type === 'entrada' ? 'Entrada' : 'Saída',
        f.category,
        f.description,
        f.paymentMethod,
        f.status,
        f.amount.toFixed(2).replace('.', ','),
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Cashflow Summary KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="ps-surface rounded-2xl p-5">
          <div className="text-xs font-medium text-[#A8A296]">Saldo Realizado</div>
          <div
            className={`font-mono text-2xl font-semibold mt-2 tabular-nums ${
              summary.balance < 0 ? 'text-rose-400' : 'text-[#F4EFE6]'
            }`}
          >
            {formatCurrency(summary.balance)}
          </div>
        </div>

        <div className="ps-surface rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#A8A296]">
            <span>Entradas Pagas</span>
            <ArrowUpRight className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="font-mono text-2xl font-semibold text-emerald-400 mt-2 tabular-nums">
            {formatCurrency(summary.paidIn)}
          </div>
        </div>

        <div className="ps-surface rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#A8A296]">
            <span>Saídas Pagas</span>
            <ArrowDownRight className="w-4 h-4 text-rose-400" />
          </div>
          <div className="font-mono text-2xl font-semibold text-rose-400 mt-2 tabular-nums">
            {formatCurrency(summary.paidOut)}
          </div>
        </div>

        <div className="ps-surface rounded-2xl p-5">
          <div className="text-xs font-medium text-[#A8A296]">Previsão Pendente</div>
          <div className="font-mono text-xs text-[#D5CFC4] mt-2 space-y-1 tabular-nums">
            <div>A receber: {formatCurrency(summary.pendingIn)}</div>
            <div>A pagar: {formatCurrency(summary.pendingOut)}</div>
          </div>
        </div>
      </section>

      {/* Toolbar */}
      <div className="ps-surface rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 rounded-xl bg-[#090B0F] border border-[#D4AF37]/16">
            {(['all', 'entrada', 'saida'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                  typeFilter === t
                    ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                    : 'text-[#A8A296] hover:text-[#F4EFE6]'
                }`}
              >
                {t === 'all' ? 'Tudo' : t === 'entrada' ? 'Entradas' : 'Saídas'}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | FinancialEntryStatus)
            }
            className="ps-input rounded-xl px-3.5 py-2 text-xs"
          >
            <option value="all">Todos os status</option>
            <option value="Pago">Pago</option>
            <option value="Pendente">Pendente</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {state.financialEntries.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="ps-outline-button inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium"
            >
              <Download className="w-4 h-4" />
              <span>Exportar CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="ps-gold-button inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Nova Movimentação</span>
          </button>
        </div>
      </div>

      {/* Ledger Table */}
      {state.financialEntries.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="Nenhuma movimentação financeira registrada"
          description="Nenhuma entrada ou despesa fictícia é exibida. Registre lançamentos manuais ou confirme pagamentos de pedidos para construir seu fluxo de caixa real."
          actionLabel="Lançar primeira movimentação"
          onAction={() => setModalOpen(true)}
        />
      ) : filteredEntries.length === 0 ? (
        <div className="ps-surface rounded-2xl p-10 text-center text-sm text-[#A8A296]">
          Nenhuma movimentação encontrada com os filtros selecionados.
        </div>
      ) : (
        <div className="ps-surface rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b ps-hairline text-xs font-medium text-[#8D877D]">
                  <th className="py-3.5 px-5">Data</th>
                  <th className="py-3.5 px-4">Descrição</th>
                  <th className="py-3.5 px-4">Categoria</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Valor</th>
                  <th className="py-3.5 px-5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04] text-sm">
                {filteredEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 px-5 font-mono text-xs text-[#8D877D] tabular-nums whitespace-nowrap">
                      {formatDate(entry.date)}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[#F4EFE6]">
                        {entry.description}
                      </div>
                      <div className="text-xs text-[#8D877D]">
                        {entry.paymentMethod}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#D5CFC4]">
                      {entry.category}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          updateFinancialEntry(entry.id, {
                            status: entry.status === 'Pago' ? 'Pendente' : 'Pago',
                          })
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg ${
                          entry.status === 'Pago'
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                            : 'bg-amber-500/15 text-amber-300 border border-amber-500/25'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {entry.status}
                      </button>
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                        entry.type === 'entrada'
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {entry.type === 'entrada' ? '+' : '-'}{' '}
                      {formatCurrency(entry.amount)}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteEntryId(entry.id)}
                        aria-label="Excluir lançamento"
                        className="p-2 rounded-lg border border-rose-500/25 text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: New Entry */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Nova Movimentação Financeira"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Tipo</span>
              <select
                value={form.type}
                onChange={(e) =>
                  setForm({
                    ...form,
                    type: e.target.value as FinancialEntryType,
                  })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              >
                <option value="entrada">Entrada (Receita)</option>
                <option value="saida">Saída (Despesa)</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Valor (R$)</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={form.amount || ''}
                onChange={(e) =>
                  setForm({ ...form, amount: Number(e.target.value) })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Descrição</span>
            <input
              type="text"
              required
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              placeholder="Ex: Compra de embalagens, taxa de entrega..."
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Categoria</span>
              <input
                type="text"
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Pagamento</span>
              <select
                value={form.paymentMethod}
                onChange={(e) =>
                  setForm({
                    ...form,
                    paymentMethod: e.target.value as PaymentMethod,
                  })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              >
                <option value="PIX">PIX</option>
                <option value="Cartao de Credito">Cartão de Crédito</option>
                <option value="Cartao de Debito">Cartão de Débito</option>
                <option value="Boleto">Boleto</option>
                <option value="Dinheiro">Dinheiro</option>
                <option value="Transferencia">Transferência</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Data</span>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Situação</span>
            <select
              value={form.status}
              onChange={(e) =>
                setForm({
                  ...form,
                  status: e.target.value as FinancialEntryStatus,
                })
              }
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            >
              <option value="Pago">Pago / Compensado</option>
              <option value="Pendente">Pendente</option>
            </select>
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
              className="ps-gold-button px-5 py-2 rounded-xl text-sm font-semibold"
            >
              Registrar Lançamento
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmDeleteEntryId)}
        onClose={() => setConfirmDeleteEntryId(null)}
        onConfirm={() => {
          if (confirmDeleteEntryId) {
            deleteFinancialEntry(confirmDeleteEntryId);
            setConfirmDeleteEntryId(null);
          }
        }}
        title="Excluir Lançamento Financeiro"
        description="Deseja realmente remover esta movimentação do fluxo de caixa?"
        confirmLabel="Excluir Lançamento"
        danger
      />
    </div>
  );
}
