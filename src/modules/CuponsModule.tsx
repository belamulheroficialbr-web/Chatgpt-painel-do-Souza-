import React, { useState } from 'react';
import { Copy, Edit2, Plus, TicketPercent, Trash2 } from 'lucide-react';
import { usePanelStore } from '../store/usePanelStore';
import { Coupon } from '../types/panel';
import { formatCurrency, formatDate } from '../utils/formatters';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';

export function CuponsModule() {
  const { state, addCoupon, updateCoupon, deleteCoupon } = usePanelStore();
  const [confirmDeleteCoupon, setConfirmDeleteCoupon] = useState<Coupon | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [form, setForm] = useState({
    code: '',
    description: '',
    discountType: 'percentage' as Coupon['discountType'],
    discountValue: 10,
    minOrderValue: 0,
    maxUses: '' as string,
    expiresAt: '',
    active: true,
  });

  const openNew = () => {
    setEditing(null);
    setForm({
      code: '',
      description: '',
      discountType: 'percentage',
      discountValue: 10,
      minOrderValue: 0,
      maxUses: '',
      expiresAt: '',
      active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (coupon: Coupon) => {
    setEditing(coupon);
    setForm({
      code: coupon.code,
      description: coupon.description,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      minOrderValue: coupon.minOrderValue,
      maxUses: coupon.maxUses !== null ? String(coupon.maxUses) : '',
      expiresAt: coupon.expiresAt ? coupon.expiresAt.slice(0, 10) : '',
      active: coupon.active,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code.trim()) return;
    const payload = {
      code: form.code.trim().toUpperCase(),
      description: form.description.trim(),
      discountType: form.discountType,
      discountValue: Math.max(0, Number(form.discountValue) || 0),
      minOrderValue: Math.max(0, Number(form.minOrderValue) || 0),
      maxUses: form.maxUses ? Math.max(1, Math.floor(Number(form.maxUses))) : null,
      expiresAt: form.expiresAt,
      active: form.active,
    };
    if (editing) updateCoupon(editing.id, payload);
    else addCoupon(payload);
    setModalOpen(false);
  };

  const copyCode = (coupon: Coupon) => {
    navigator.clipboard?.writeText(coupon.code);
    setCopiedId(coupon.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#F4EFE6]">
            Regras de Desconto e Campanhas
          </h2>
          <p className="text-xs text-[#8D877D]">
            Cupons válidos são aplicados diretamente nos pedidos registrados no painel.
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="ps-gold-button inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Novo Cupom</span>
        </button>
      </div>

      {state.coupons.length === 0 ? (
        <EmptyState
          icon={TicketPercent}
          title="Nenhum cupom promocional cadastrado"
          description="Crie códigos de desconto percentual ou em reais com pedido mínimo, validade e limite de uso."
          actionLabel="Criar primeiro cupom"
          onAction={openNew}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {state.coupons.map((coupon) => {
            const isExpired =
              coupon.expiresAt &&
              new Date(`${coupon.expiresAt.slice(0, 10)}T23:59:59`) < new Date();
            return (
              <div
                key={coupon.id}
                className="ps-surface rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-base font-bold text-[#E6C567] tracking-wider">
                        {coupon.code}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyCode(coupon)}
                        title="Copiar código"
                        className="p-1.5 rounded-lg text-[#8D877D] hover:text-[#F4EFE6] hover:bg-white/5"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {copiedId === coupon.id && (
                        <span className="text-[11px] text-emerald-400">Copiado</span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        updateCoupon(coupon.id, { active: !coupon.active })
                      }
                      className={`text-xs px-2.5 py-1 rounded-lg ${
                        coupon.active && !isExpired
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                          : 'bg-white/5 text-[#8D877D] border border-white/10'
                      }`}
                    >
                      {isExpired ? 'Expirado' : coupon.active ? 'Ativo' : 'Pausado'}
                    </button>
                  </div>

                  <div className="font-mono text-xl font-semibold text-[#F4EFE6] tabular-nums">
                    {coupon.discountType === 'percentage'
                      ? `${coupon.discountValue}% de desconto`
                      : `${formatCurrency(coupon.discountValue)} de desconto`}
                  </div>

                  {coupon.description && (
                    <p className="text-xs text-[#A8A296]">{coupon.description}</p>
                  )}

                  <div className="text-xs text-[#8D877D] space-y-1 font-mono tabular-nums">
                    <div>
                      Mínimo: {formatCurrency(coupon.minOrderValue)} · Usos:{' '}
                      {coupon.usedCount}
                      {coupon.maxUses !== null ? ` / ${coupon.maxUses}` : ''}
                    </div>
                    <div>
                      Validade:{' '}
                      {coupon.expiresAt
                        ? formatDate(coupon.expiresAt)
                        : 'Sem expiração'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-3 border-t ps-hairline">
                  <button
                    type="button"
                    onClick={() => openEdit(coupon)}
                    className="p-2 rounded-lg ps-outline-button"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteCoupon(coupon)}
                    className="p-2 rounded-lg border border-rose-500/25 text-rose-400 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar Cupom' : 'Novo Cupom Promocional'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Código do Cupom</span>
              <input
                type="text"
                required
                value={form.code}
                onChange={(e) =>
                  setForm({ ...form, code: e.target.value.toUpperCase() })
                }
                placeholder="Ex: SOUZA10"
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono uppercase"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Tipo de Desconto</span>
              <select
                value={form.discountType}
                onChange={(e) =>
                  setForm({
                    ...form,
                    discountType: e.target.value as Coupon['discountType'],
                  })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              >
                <option value="percentage">Percentual (%)</option>
                <option value="fixed">Valor Fixo (R$)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">
                {form.discountType === 'percentage' ? 'Desconto (%)' : 'Desconto (R$)'}
              </span>
              <input
                type="number"
                step="0.01"
                min={0}
                required
                value={form.discountValue}
                onChange={(e) =>
                  setForm({ ...form, discountValue: Number(e.target.value) })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Pedido Mínimo (R$)</span>
              <input
                type="number"
                step="0.01"
                min={0}
                value={form.minOrderValue}
                onChange={(e) =>
                  setForm({ ...form, minOrderValue: Number(e.target.value) })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Limite de Usos</span>
              <input
                type="number"
                min={1}
                value={form.maxUses}
                onChange={(e) => setForm({ ...form, maxUses: e.target.value })}
                placeholder="Ilimitado"
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Data de Expiração</span>
              <input
                type="date"
                value={form.expiresAt}
                onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Descrição</span>
              <input
                type="text"
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="Ex: Primeira compra na vitrine"
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>
          </div>

          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
              className="w-4 h-4 accent-[#D4AF37]"
            />
            <span className="text-sm text-[#D5CFC4]">Cupom ativo</span>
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
              Salvar Cupom
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmDeleteCoupon)}
        onClose={() => setConfirmDeleteCoupon(null)}
        onConfirm={() => {
          if (confirmDeleteCoupon) {
            deleteCoupon(confirmDeleteCoupon.id);
            setConfirmDeleteCoupon(null);
          }
        }}
        title="Excluir Cupom"
        description={
          confirmDeleteCoupon
            ? `Deseja realmente excluir o cupom promocional ${confirmDeleteCoupon.code}?`
            : ''
        }
        confirmLabel="Excluir Cupom"
        danger
      />
    </div>
  );
}
