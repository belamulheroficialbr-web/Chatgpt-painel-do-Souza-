import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { useOverlayDismiss } from '../../hooks/useOverlayDismiss';
import { PaymentMethod, Product } from '../../types/panel';
import { apiRequest } from '../../utils/apiClient';
import { formatCurrency } from '../../utils/formatters';
import { ConfirmModal } from '../ui/ConfirmModal';
import { ResilientImage } from '../ui/ResilientImage';

export interface BagItem {
  product: Product;
  quantity: number;
}

export interface CompactBagDraft {
  couponCode: string;
  paymentMethod: PaymentMethod;
  notes: string;
}

interface CompactBagProps {
  open: boolean;
  onClose: () => void;
  items: BagItem[];
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  onCheckout: (payload: {
    couponCode: string;
    paymentMethod: PaymentMethod;
    notes: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  placement?: 'anchored' | 'floating';
  draft?: CompactBagDraft;
  onDraftChange?: (next: CompactBagDraft) => void;
}

export function CompactBag({
  open,
  onClose,
  items,
  onUpdateQty,
  onRemoveItem,
  onCheckout,
  placement = 'anchored',
  draft,
  onDraftChange,
}: CompactBagProps) {
  const [localCoupon, setLocalCoupon] = useState('');
  const [localPayment, setLocalPayment] = useState<PaymentMethod>('PIX');
  const [localNotes, setLocalNotes] = useState('');
  const [error, setError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [couponFeedback, setCouponFeedback] = useState<{
    valid: boolean;
    discount: number;
    message: string;
  }>({ valid: false, discount: 0, message: '' });

  const containerRef = useRef<HTMLDivElement | null>(null);

  const couponCode = draft ? draft.couponCode : localCoupon;
  const paymentMethod = draft ? draft.paymentMethod : localPayment;
  const notes = draft ? draft.notes : localNotes;

  const updateDraft = (patch: Partial<CompactBagDraft>) => {
    const next: CompactBagDraft = {
      couponCode,
      paymentMethod,
      notes,
      ...patch,
    };
    if (onDraftChange) {
      onDraftChange(next);
    } else {
      if (patch.couponCode !== undefined) setLocalCoupon(patch.couponCode);
      if (patch.paymentMethod !== undefined) setLocalPayment(patch.paymentMethod);
      if (patch.notes !== undefined) setLocalNotes(patch.notes);
    }
  };

  useOverlayDismiss({
    open,
    onDismiss: onClose,
    containerRef,
    disabled: busy || confirmOpen,
  });

  const subtotal = items.reduce((acc, item) => {
    const unit =
      item.product.promoPrice && item.product.promoPrice > 0
        ? item.product.promoPrice
        : item.product.price;
    return acc + unit * item.quantity;
  }, 0);

  useEffect(() => {
    const trimmed = couponCode.trim().toUpperCase();
    if (!open || !trimmed || items.length === 0) {
      setCouponFeedback({ valid: false, discount: 0, message: '' });
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void apiRequest<{
        valid: boolean;
        discount: number;
        message?: string;
      }>('/api/storefront/coupon-preview', {
        method: 'POST',
        body: JSON.stringify({ couponCode: trimmed, subtotal }),
      }).then((res) => {
        if (cancelled || !res.ok || !res.data) return;
        setCouponFeedback({
          valid: Boolean(res.data.valid),
          discount: Number(res.data.discount) || 0,
          message: res.data.message || '',
        });
      });
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, couponCode, subtotal, items.length]);

  if (!open) return null;

  const discount = couponFeedback.valid ? couponFeedback.discount : 0;
  const finalTotal = Math.max(0, subtotal - discount);

  const handleConfirmCheckout = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    const res = await onCheckout({ couponCode, paymentMethod, notes });
    setBusy(false);
    setConfirmOpen(false);
    if (!res.ok) {
      setError(res.error || 'Não foi possível finalizar o pedido.');
      return;
    }
    updateDraft({ couponCode: '', notes: '' });
    onClose();
  };

  const positionClass =
    placement === 'floating'
      ? 'fixed bottom-4 right-4 z-40 w-[calc(100vw-2rem)] max-w-[360px] max-h-[82vh]'
      : 'absolute right-0 top-full mt-2 z-30 w-[min(360px,calc(100vw-2rem))] max-h-[75vh]';

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => e.stopPropagation()}
      className={`${positionClass} ps-surface rounded-2xl overflow-hidden shadow-2xl border border-[#D4AF37]/30 flex flex-col`}
      role="dialog"
      aria-label="Sacola compacta"
    >
      {/* Compact Header */}
      <div className="px-4 py-3 border-b ps-hairline flex items-center justify-between bg-[#090B0F]">
        <div className="flex items-center gap-2 min-w-0">
          <ShoppingBag className="w-4 h-4 text-[#E6C567] shrink-0" />
          <span className="font-display text-sm font-semibold text-[#F4EFE6] truncate">
            Minha Sacola ({items.reduce((acc, i) => acc + i.quantity, 0)})
          </span>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          aria-label="Fechar sacola"
          className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl text-[#A8A296] hover:text-[#F4EFE6] hover:bg-white/5 transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Items List */}
      <div className="p-4 overflow-y-auto space-y-3 flex-1">
        {error && (
          <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
            {error}
          </div>
        )}

        {items.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#8D877D]">
            Sua sacola está vazia. Adicione produtos diretamente da vitrine ou pelo chat.
          </div>
        ) : (
          items.map(({ product, quantity }) => {
            const unitPrice =
              product.promoPrice && product.promoPrice > 0
                ? product.promoPrice
                : product.price;
            const atStockLimit = quantity >= product.stock;

            return (
              <div
                key={product.id}
                className="flex items-center gap-3 pb-3 border-b last:border-b-0 ps-hairline"
              >
                <div className="w-12 h-12 rounded-xl overflow-hidden border border-[#D4AF37]/20 shrink-0">
                  <ResilientImage
                    src={product.imageUrl?.trim() || ''}
                    alt={product.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-[#F4EFE6] truncate">
                    {product.name}
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                    <span className="text-[#E6C567]">
                      {formatCurrency(unitPrice)} un.
                    </span>
                    <span className="text-[#8D877D]">
                      · Estoque: {product.stock}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1.5">
                    <div className="inline-flex items-center rounded-lg border border-[#D4AF37]/20 bg-[#090B0F]">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateQty(product.id, -1)}
                        aria-label="Diminuir quantidade"
                        className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center text-[#A8A296] hover:text-[#F4EFE6]"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-2 font-mono text-xs tabular-nums">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        disabled={busy || atStockLimit}
                        onClick={() => onUpdateQty(product.id, 1)}
                        aria-label="Aumentar quantidade"
                        title={
                          atStockLimit
                            ? 'Quantidade máxima em estoque atingida'
                            : 'Aumentar quantidade'
                        }
                        className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center text-[#A8A296] hover:text-[#F4EFE6] disabled:opacity-35"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRemoveItem(product.id)}
                      aria-label="Remover item"
                      className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-rose-400 hover:text-rose-300 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="font-mono text-xs font-semibold text-[#F4EFE6] tabular-nums shrink-0">
                  {formatCurrency(unitPrice * quantity)}
                </div>
              </div>
            );
          })
        )}

        {items.length > 0 && (
          <div className="space-y-2.5 pt-2">
            <div className="space-y-1">
              <input
                type="text"
                disabled={busy}
                value={couponCode}
                onChange={(e) =>
                  updateDraft({ couponCode: e.target.value.toUpperCase() })
                }
                placeholder="Cupom promocional (opcional)"
                className="w-full ps-input rounded-xl px-3 py-2 text-xs font-mono uppercase min-h-[40px]"
              />
              {couponFeedback.message && (
                <div
                  className={`text-[11px] flex items-center gap-1 px-1 ${
                    couponFeedback.valid ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  <Tag className="w-3 h-3 shrink-0" />
                  <span>{couponFeedback.message}</span>
                </div>
              )}
            </div>
            <select
              disabled={busy}
              value={paymentMethod}
              onChange={(e) =>
                updateDraft({ paymentMethod: e.target.value as PaymentMethod })
              }
              className="w-full ps-input rounded-xl px-3 py-2 text-xs min-h-[40px]"
            >
              <option value="PIX">PIX</option>
              <option value="Cartao de Credito">Cartão de Crédito</option>
              <option value="Cartao de Debito">Cartão de Débito</option>
              <option value="Dinheiro">Dinheiro</option>
            </select>
            <input
              type="text"
              disabled={busy}
              value={notes}
              onChange={(e) => updateDraft({ notes: e.target.value })}
              placeholder="Observação do pedido (opcional)"
              className="w-full ps-input rounded-xl px-3 py-2 text-xs min-h-[40px]"
            />
          </div>
        )}
      </div>

      {/* Footer Totals */}
      {items.length > 0 && (
        <div className="p-4 border-t ps-hairline bg-[#090B0F] space-y-3">
          <div className="space-y-1 font-mono text-xs tabular-nums">
            <div className="flex justify-between text-[#A8A296]">
              <span>Subtotal</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-300">
                <span>Desconto</span>
                <span>-{formatCurrency(discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-bold text-[#E6C567]">
              <span>Total</span>
              <span>{formatCurrency(finalTotal)}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmOpen(true)}
            className="w-full ps-gold-button min-h-[44px] py-2.5 rounded-xl text-xs font-semibold"
          >
            Finalizar Pedido na Vitrine
          </button>
        </div>
      )}

      <ConfirmModal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirmCheckout}
        busy={busy}
        title="Confirmar Finalização do Pedido"
        description={`Confirmar envio do pedido no valor de ${formatCurrency(finalTotal)} via ${paymentMethod}?`}
        confirmLabel="Enviar Pedido"
      />
    </div>
  );
}
