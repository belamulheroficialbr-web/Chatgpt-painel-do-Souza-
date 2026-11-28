import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Minus,
  Plus,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../store/useAuth';
import { useRouter } from '../../store/useRouter';
import type { PaymentMethod } from '../../types/panel';
import { apiRequest } from '../../utils/apiClient';
import { formatCurrency } from '../../utils/formatters';
import { ResilientImage } from '../ui/ResilientImage';

interface ChatBagPanelProps {
  onBackToChat: () => void;
  onCloseChat?: () => void;
  onOrderCompletedNotice?: (orderCode: string) => void;
}

export function ChatBagPanel({
  onBackToChat,
  onCloseChat,
  onOrderCompletedNotice,
}: ChatBagPanelProps) {
  const { user } = useAuth();
  const {
    navigate,
    guestBag,
    updateGuestBagQty,
    removeFromGuestBag,
    clearGuestBag,
    bagDraft,
    setBagDraft,
    clearBagDraft,
    requestVitrineBagOpen,
  } = useRouter();

  const [couponFeedback, setCouponFeedback] = useState<{
    valid: boolean;
    discount: number;
    message: string;
  }>({ valid: false, discount: 0, message: '' });

  const [confirmingOrder, setConfirmingOrder] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [completedOrderCode, setCompletedOrderCode] = useState<string | null>(null);

  const totalCount = guestBag.reduce((acc, item) => acc + item.quantity, 0);
  const subtotal = guestBag.reduce((acc, item) => {
    const unit =
      item.product.promoPrice && item.product.promoPrice > 0
        ? item.product.promoPrice
        : item.product.price;
    return acc + unit * item.quantity;
  }, 0);

  useEffect(() => {
    const trimmed = bagDraft.couponCode.trim().toUpperCase();
    if (!trimmed || guestBag.length === 0) {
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
  }, [bagDraft.couponCode, subtotal, guestBag.length]);

  const discount = couponFeedback.valid ? couponFeedback.discount : 0;
  const finalTotal = Math.max(0, subtotal - discount);

  const handleOpenVitrineCheckout = () => {
    requestVitrineBagOpen();
    onCloseChat?.();
    navigate('/vitrine');
  };

  const handleFinalizeOrder = async () => {
    if (guestBag.length === 0 || submittingOrder) return;
    setCheckoutError('');

    if (user?.role !== 'cliente') {
      handleOpenVitrineCheckout();
      return;
    }

    if (!confirmingOrder) {
      setConfirmingOrder(true);
      return;
    }

    setSubmittingOrder(true);
    const res = await apiRequest<{ order: { code: string } }>(
      '/api/client/orders',
      {
        method: 'POST',
        body: JSON.stringify({
          items: guestBag.map((i) => ({
            productId: i.product.id,
            quantity: i.quantity,
          })),
          couponCode: bagDraft.couponCode,
          paymentMethod: bagDraft.paymentMethod,
          notes: bagDraft.notes,
        }),
      }
    );
    setSubmittingOrder(false);
    setConfirmingOrder(false);

    if (!res.ok || !res.data?.order?.code) {
      setCheckoutError(
        res.error || 'Não foi possível concluir o pedido agora.'
      );
      return;
    }

    const code = res.data.order.code;
    clearGuestBag();
    clearBagDraft();
    setCompletedOrderCode(code);
    onOrderCompletedNotice?.(code);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#090B10]/92">
      {/* Sub-header inside chat */}
      <div className="px-3.5 py-2.5 border-b ps-hairline bg-[#11100C]/95 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <ShoppingBag className="w-4 h-4 text-[#E6C567] shrink-0" />
          <span className="text-xs font-semibold text-[#F8E49D] truncate">
            Minha Sacola ({totalCount} {totalCount === 1 ? 'item' : 'itens'})
          </span>
        </div>
        <button
          type="button"
          onClick={onBackToChat}
          className="min-h-[30px] px-2.5 rounded-lg ps-outline-button text-[11px] font-medium inline-flex items-center gap-1 shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Voltar ao chat</span>
        </button>
      </div>

      {/* Scrollable Bag Content */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-3">
        {checkoutError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/35 bg-rose-950/45 px-3 py-2 text-xs text-rose-200"
          >
            {checkoutError}
          </div>
        )}

        {completedOrderCode && guestBag.length === 0 ? (
          <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/25 p-4 text-center space-y-2.5">
            <CheckCircle2 className="w-7 h-7 text-emerald-300 mx-auto" />
            <div className="text-xs font-semibold text-emerald-200">
              Pedido {completedOrderCode} registrado com sucesso!
            </div>
            <p className="text-[11px] text-[#D5CFC4]">
              Acompanhe seu pedido na Área do Cliente.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onCloseChat?.();
                  navigate('/cliente');
                }}
                className="ps-gold-button min-h-[34px] px-3.5 rounded-xl text-xs font-semibold"
              >
                Meus Pedidos
              </button>
              <button
                type="button"
                onClick={onBackToChat}
                className="ps-outline-button min-h-[34px] px-3.5 rounded-xl text-xs font-medium"
              >
                Continuar no chat
              </button>
            </div>
          </div>
        ) : guestBag.length === 0 ? (
          <div className="py-8 px-3 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/12 border border-[#D4AF37]/30 flex items-center justify-center mx-auto">
              <ShoppingBag className="w-5 h-5 text-[#E6C567]" />
            </div>
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[#FAF5EB]">
                Sua sacola está vazia
              </div>
              <p className="text-[11px] text-[#A8A296] leading-relaxed">
                Peça produtos à assistente no chat (ex.: &ldquo;Adicione o Sérum Vitamina C na sacola&rdquo;) ou adicione pelos cartões e pela Vitrine.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={onBackToChat}
                className="ps-gold-button min-h-[34px] px-3.5 rounded-xl text-xs font-semibold"
              >
                Explorar no chat
              </button>
              <button
                type="button"
                onClick={() => {
                  onCloseChat?.();
                  navigate('/vitrine');
                }}
                className="ps-outline-button min-h-[34px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Store className="w-3.5 h-3.5 text-[#E6C567]" />
                <span>Abrir Vitrine</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-2.5">
              {guestBag.map(({ product, quantity }) => {
                const unitPrice =
                  product.promoPrice && product.promoPrice > 0
                    ? product.promoPrice
                    : product.price;
                const hasPromo =
                  product.promoPrice !== null &&
                  product.promoPrice > 0 &&
                  product.promoPrice < product.price;
                const atStockLimit = quantity >= product.stock;

                return (
                  <div
                    key={product.id}
                    className="rounded-xl border border-[#D4AF37]/24 bg-[#10131C]/95 p-2.5 flex items-start gap-2.5"
                  >
                    <div className="w-14 h-14 rounded-lg overflow-hidden border border-[#D4AF37]/25 bg-[#08090C] shrink-0">
                      <ResilientImage
                        src={product.imageUrl?.trim() || ''}
                        alt={product.name}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-xs font-semibold text-[#FAF5EB] leading-snug line-clamp-2">
                        {product.name}
                      </div>

                      <div className="flex flex-wrap items-baseline gap-x-2 text-[11px] font-mono tabular-nums">
                        <span className="text-[#F3D578] font-semibold">
                          {formatCurrency(unitPrice)} un.
                        </span>
                        {hasPromo && (
                          <span className="text-[#7D7567] line-through text-[10px]">
                            {formatCurrency(product.price)}
                          </span>
                        )}
                        <span className="text-[10px] text-[#9B9180]">
                          Disp.: {product.stock} un.
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="inline-flex items-center rounded-lg border border-[#D4AF37]/25 bg-[#090B0F]">
                          <button
                            type="button"
                            disabled={submittingOrder}
                            onClick={() => updateGuestBagQty(product.id, -1)}
                            aria-label={`Diminuir quantidade de ${product.name}`}
                            className="w-7 h-7 inline-flex items-center justify-center text-[#C5B9A0] hover:text-[#F4EFE6]"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2 font-mono text-xs tabular-nums text-[#FAF5EB]">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            disabled={submittingOrder || atStockLimit}
                            onClick={() => updateGuestBagQty(product.id, 1)}
                            aria-label={`Aumentar quantidade de ${product.name}`}
                            title={
                              atStockLimit
                                ? 'Limite máximo do estoque atingido'
                                : 'Aumentar quantidade'
                            }
                            className="w-7 h-7 inline-flex items-center justify-center text-[#C5B9A0] hover:text-[#F4EFE6] disabled:opacity-35"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#F3D578] tabular-nums">
                            {formatCurrency(unitPrice * quantity)}
                          </span>
                          <button
                            type="button"
                            disabled={submittingOrder}
                            onClick={() => removeFromGuestBag(product.id)}
                            aria-label={`Remover ${product.name} da sacola`}
                            title="Remover item"
                            className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-rose-300 hover:bg-rose-500/15"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Coupon, Payment & Notes — Synced with Vitrine */}
            <div className="rounded-xl border border-white/10 bg-[#0D1018]/90 p-2.5 space-y-2">
              <div className="space-y-1">
                <input
                  type="text"
                  disabled={submittingOrder}
                  value={bagDraft.couponCode}
                  onChange={(e) =>
                    setBagDraft((prev) => ({
                      ...prev,
                      couponCode: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="Cupom promocional (opcional)"
                  aria-label="Cupom promocional"
                  className="w-full ps-input rounded-xl px-3 py-2 text-xs font-mono uppercase min-h-[38px]"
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
                disabled={submittingOrder}
                value={bagDraft.paymentMethod}
                onChange={(e) =>
                  setBagDraft((prev) => ({
                    ...prev,
                    paymentMethod: e.target.value as PaymentMethod,
                  }))
                }
                aria-label="Forma de pagamento"
                className="w-full ps-input rounded-xl px-3 py-2 text-xs min-h-[38px]"
              >
                <option value="PIX">PIX</option>
                <option value="Cartao de Credito">Cartão de Crédito</option>
                <option value="Cartao de Debito">Cartão de Débito</option>
                <option value="Dinheiro">Dinheiro</option>
              </select>

              <input
                type="text"
                disabled={submittingOrder}
                value={bagDraft.notes}
                onChange={(e) =>
                  setBagDraft((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Observação do pedido (opcional)"
                aria-label="Observação do pedido"
                className="w-full ps-input rounded-xl px-3 py-2 text-xs min-h-[38px]"
              />
            </div>
          </>
        )}
      </div>

      {/* Fixed Bag Footer Totals & Finalizar Pedido */}
      {guestBag.length > 0 && (
        <div className="p-3 border-t ps-hairline bg-[#0B0D13] space-y-2.5 shrink-0">
          <div className="space-y-1 font-mono text-xs tabular-nums">
            <div className="flex justify-between text-[#A8A296]">
              <span>Subtotal ({totalCount} un.)</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-300">
                <span>Desconto</span>
                <span>-{formatCurrency(discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-bold text-[#F3D578]">
              <span>Total</span>
              <span>{formatCurrency(finalTotal)}</span>
            </div>
          </div>

          {confirmingOrder && user?.role === 'cliente' ? (
            <div className="rounded-xl border border-[#D4AF37]/35 bg-[#17130C] p-2.5 space-y-2">
              <p className="text-[11px] text-[#FAF5EB]">
                Confirmar pedido de {formatCurrency(finalTotal)} via{' '}
                <strong>{bagDraft.paymentMethod}</strong>?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={submittingOrder}
                  onClick={() => setConfirmingOrder(false)}
                  className="flex-1 ps-outline-button min-h-[36px] rounded-xl text-xs font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={submittingOrder}
                  onClick={() => void handleFinalizeOrder()}
                  className="flex-1 ps-gold-button min-h-[36px] rounded-xl text-xs font-semibold"
                >
                  {submittingOrder ? 'Enviando...' : 'Confirmar Pedido'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleOpenVitrineCheckout}
                title="Abrir sacola na Vitrine"
                className="ps-outline-button min-h-[40px] px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <Store className="w-3.5 h-3.5 text-[#E6C567]" />
                <span>Vitrine</span>
              </button>
              <button
                type="button"
                disabled={submittingOrder}
                onClick={() => void handleFinalizeOrder()}
                className="flex-1 ps-gold-button min-h-[40px] px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Finalizar Pedido</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
