import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { usePanelStore } from '../store/usePanelStore';
import { Order, OrderItem, OrderStatus, PaymentMethod } from '../types/panel';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';

const ORDER_STATUSES: OrderStatus[] = [
  'Pendente',
  'Confirmado',
  'Em separacao',
  'Enviado',
  'Entregue',
  'Cancelado',
];

const PAYMENT_METHODS: PaymentMethod[] = [
  'PIX',
  'Cartao de Credito',
  'Cartao de Debito',
  'Boleto',
  'Dinheiro',
  'Transferencia',
];

interface PedidosModuleProps {
  externalOpenNewOrder?: boolean;
  onConsumeExternalNewOrder?: () => void;
}

export function PedidosModule({
  externalOpenNewOrder,
  onConsumeExternalNewOrder,
}: PedidosModuleProps) {
  const { state, createOrder, updateOrderStatus, deleteOrder, setActiveModule } =
    usePanelStore();

  const [confirmDeleteOrder, setConfirmDeleteOrder] = useState<Order | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);

  // New Order Form State
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [professionalId, setProfessionalId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('PIX');
  const [paymentConfirmed, setPaymentConfirmed] = useState(true);
  const [status, setStatus] = useState<OrderStatus>('Confirmado');
  const [couponCode, setCouponCode] = useState('');
  const [shippingCost, setShippingCost] = useState(0);
  const [notes, setNotes] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [itemQty, setItemQty] = useState(1);
  const [customItemName, setCustomItemName] = useState('');
  const [customItemPrice, setCustomItemPrice] = useState(0);
  const [items, setItems] = useState<OrderItem[]>([]);

  useEffect(() => {
    if (externalOpenNewOrder) {
      resetOrderForm();
      setNewOrderOpen(true);
      onConsumeExternalNewOrder?.();
    }
  }, [externalOpenNewOrder, onConsumeExternalNewOrder]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.orders.filter((o) => {
      const matchesSearch =
        !q ||
        o.code.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' || o.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [state.orders, search, statusFilter]);

  const handleSelectCustomer = (id: string) => {
    setCustomerId(id);
    const found = state.customers.find((c) => c.id === id);
    if (found) {
      setCustomerName(found.name);
      setCustomerPhone(found.phone);
    }
  };

  const handleAddCatalogItem = () => {
    const prod = state.products.find((p) => p.id === selectedProductId);
    if (!prod || itemQty <= 0) return;
    const unitPrice =
      prod.promoPrice && prod.promoPrice > 0 ? prod.promoPrice : prod.price;
    setItems((prev) => {
      const existing = prev.find((i) => i.productId === prod.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === prod.id
            ? {
                ...i,
                quantity: i.quantity + itemQty,
                total: (i.quantity + itemQty) * unitPrice,
              }
            : i
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          quantity: itemQty,
          unitPrice,
          total: itemQty * unitPrice,
        },
      ];
    });
    setItemQty(1);
  };

  const handleAddCustomItem = () => {
    if (!customItemName.trim() || customItemPrice <= 0) return;
    setItems((prev) => [
      ...prev,
      {
        productId: `custom_${Date.now()}`,
        productName: customItemName.trim(),
        sku: 'AVULSO',
        quantity: 1,
        unitPrice: customItemPrice,
        total: customItemPrice,
      },
    ]);
    setCustomItemName('');
    setCustomItemPrice(0);
  };

  const subtotal = useMemo(
    () => items.reduce((acc, item) => acc + item.total, 0),
    [items]
  );

  const matchedCoupon = useMemo(() => {
    if (!couponCode.trim()) return null;
    const now = new Date();
    return (
      state.coupons.find((c) => {
        if (!c.active) return false;
        if (c.code.toUpperCase() !== couponCode.trim().toUpperCase()) return false;
        if (
          c.expiresAt &&
          new Date(`${c.expiresAt.slice(0, 10)}T23:59:59`) < now
        )
          return false;
        if (c.maxUses !== null && c.usedCount >= c.maxUses) return false;
        if (subtotal < c.minOrderValue) return false;
        return true;
      }) ?? null
    );
  }, [couponCode, state.coupons, subtotal]);

  const discount = useMemo(() => {
    if (!matchedCoupon) return 0;
    if (matchedCoupon.discountType === 'percentage') {
      return Math.min(subtotal, (subtotal * matchedCoupon.discountValue) / 100);
    }
    return Math.min(subtotal, matchedCoupon.discountValue);
  }, [matchedCoupon, subtotal]);

  const finalTotal = Math.max(0, subtotal - discount + (Number(shippingCost) || 0));

  const resetOrderForm = () => {
    setCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setProfessionalId('');
    setPaymentMethod('PIX');
    setPaymentConfirmed(true);
    setStatus('Confirmado');
    setCouponCode('');
    setShippingCost(0);
    setNotes('');
    setSelectedProductId(state.products[0]?.id ?? '');
    setItems([]);
  };

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || items.length === 0) return;
    createOrder({
      customerId: customerId || null,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      professionalId: professionalId || null,
      items,
      subtotal,
      discount,
      couponCode: matchedCoupon ? matchedCoupon.code : null,
      shippingCost: Math.max(0, Number(shippingCost) || 0),
      total: finalTotal,
      paymentMethod,
      paymentConfirmed,
      status,
      notes: notes.trim(),
    });
    resetOrderForm();
    setNewOrderOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="ps-surface rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#8D877D] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por código ou cliente..."
              className="w-full ps-input rounded-xl pl-10 pr-3.5 py-2 text-sm"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | OrderStatus)
            }
            aria-label="Filtrar por status do pedido"
            className="ps-input rounded-xl px-3.5 py-2 text-sm"
          >
            <option value="all">Todos os status</option>
            {ORDER_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st === 'Em separacao' ? 'Em separação' : st}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            resetOrderForm();
            setNewOrderOpen(true);
          }}
          className="ps-gold-button inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Registrar Pedido</span>
        </button>
      </div>

      {/* Orders List */}
      {state.orders.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="Nenhum pedido registrado"
          description="Nenhuma venda fictícia é exibida. Registre pedidos reais realizados na sua vitrine ou atendimento direto para atualizar caixa e estoque automaticamente."
          actionLabel="Registrar primeiro pedido"
          onAction={() => {
            resetOrderForm();
            setNewOrderOpen(true);
          }}
          secondaryLabel="Cadastrar produtos"
          onSecondaryAction={() => setActiveModule('produtos')}
        />
      ) : filteredOrders.length === 0 ? (
        <div className="ps-surface rounded-2xl p-10 text-center text-sm text-[#A8A296]">
          Nenhum pedido encontrado com os filtros aplicados.
        </div>
      ) : (
        <div className="ps-surface rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b ps-hairline text-xs font-medium text-[#8D877D]">
                  <th className="py-3.5 px-5">Pedido</th>
                  <th className="py-3.5 px-4">Cliente</th>
                  <th className="py-3.5 px-4">Pagamento</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Total</th>
                  <th className="py-3.5 px-5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04] text-sm">
                {filteredOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 px-5 whitespace-nowrap">
                      <div className="font-mono text-xs font-semibold text-[#E6C567] tabular-nums">
                        {order.code}
                      </div>
                      <div className="font-mono text-[11px] text-[#8D877D] tabular-nums">
                        {formatDateTime(order.createdAt)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[#F4EFE6]">
                        {order.customerName}
                      </div>
                      <div className="text-xs text-[#8D877D]">
                        {order.items.length} item(ns)
                        {order.couponCode ? ` · Cupom ${order.couponCode}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <div className="text-[#D5CFC4]">
                        {order.paymentMethod === 'Cartao de Credito'
                          ? 'Cartão de Crédito'
                          : order.paymentMethod === 'Cartao de Debito'
                          ? 'Cartão de Débito'
                          : order.paymentMethod === 'Transferencia'
                          ? 'Transferência'
                          : order.paymentMethod}
                      </div>
                      <div
                        className={
                          order.paymentConfirmed
                            ? 'text-emerald-400 text-[11px]'
                            : 'text-amber-400 text-[11px]'
                        }
                      >
                        {order.paymentConfirmed ? 'Pago' : 'Aguardando pagamento'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <select
                        value={order.status}
                        onChange={(e) =>
                          updateOrderStatus(
                            order.id,
                            e.target.value as OrderStatus
                          )
                        }
                        aria-label={`Alterar status do pedido ${order.code}`}
                        className="ps-input rounded-lg px-2.5 py-1.5 text-xs"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st === 'Em separacao' ? 'Em separação' : st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#F4EFE6] tabular-nums whitespace-nowrap">
                      {formatCurrency(order.total)}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {!order.paymentConfirmed && order.status !== 'Cancelado' && (
                          <button
                            type="button"
                            onClick={() =>
                              updateOrderStatus(order.id, order.status, true)
                            }
                            title="Confirmar pagamento no caixa"
                            className="p-2 rounded-lg border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setViewingOrder(order)}
                          title="Ver detalhes"
                          className="p-2 rounded-lg ps-outline-button"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOrder(order)}
                          title="Excluir registro"
                          className="p-2 rounded-lg border border-rose-500/25 text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: New Order */}
      <Modal
        open={newOrderOpen}
        onClose={() => setNewOrderOpen(false)}
        title="Registrar Pedido Real"
        subtitle="Baixa automática de estoque e lançamento opcional no fluxo de caixa"
        size="xl"
      >
        <form onSubmit={handleCreateOrder} className="space-y-5">
          {/* Customer Selection */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">
                Cliente Cadastrado (Opcional)
              </span>
              <select
                value={customerId}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              >
                <option value="">Informar manualmente</option>
                {state.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Nome do Cliente</span>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Nome completo"
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Telefone / WhatsApp</span>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="DDD + número"
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>
          </div>

          {/* Add Items from Catalog or Custom */}
          <div className="ps-surface-subtle rounded-xl p-4 space-y-4">
            <div className="text-xs font-medium text-[#E6C567]">Itens do Pedido</div>

            {state.products.length > 0 && (
              <div className="flex flex-col sm:flex-row gap-3">
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="flex-1 ps-input rounded-xl px-3.5 py-2 text-sm"
                >
                  <option value="">Selecionar produto do catálogo...</option>
                  {state.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ·{' '}
                      {formatCurrency(
                        p.promoPrice && p.promoPrice > 0 ? p.promoPrice : p.price
                      )}{' '}
                      (Estoque: {p.stock})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={itemQty}
                  onChange={(e) => setItemQty(Number(e.target.value) || 1)}
                  className="w-24 ps-input rounded-xl px-3 py-2 text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={handleAddCatalogItem}
                  className="ps-outline-button px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap"
                >
                  Adicionar do Catálogo
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={customItemName}
                onChange={(e) => setCustomItemName(e.target.value)}
                placeholder="Ou adicione item/serviço avulso..."
                className="flex-1 ps-input rounded-xl px-3.5 py-2 text-sm"
              />
              <input
                type="number"
                step="0.01"
                min={0}
                value={customItemPrice || ''}
                onChange={(e) => setCustomItemPrice(Number(e.target.value))}
                placeholder="Valor R$"
                className="w-32 ps-input rounded-xl px-3 py-2 text-sm font-mono"
              />
              <button
                type="button"
                onClick={handleAddCustomItem}
                className="ps-outline-button px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap"
              >
                Adicionar Avulso
              </button>
            </div>

            {items.length > 0 && (
              <div className="divide-y divide-white/[0.06] border-t ps-hairline pt-2">
                {items.map((item, idx) => (
                  <div
                    key={item.productId + idx}
                    className="py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="text-[#F4EFE6] font-medium">
                        {item.quantity}x {item.productName}
                      </span>
                      <span className="text-[#8D877D] font-mono ml-2">
                        ({formatCurrency(item.unitPrice)}/un)
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="inline-flex items-center border border-[#D4AF37]/20 rounded-lg bg-[#090B0F]">
                        <button
                          type="button"
                          onClick={() =>
                            setItems((prev) =>
                              prev
                                .map((it, i) =>
                                  i === idx
                                    ? {
                                        ...it,
                                        quantity: it.quantity - 1,
                                        total: (it.quantity - 1) * it.unitPrice,
                                      }
                                    : it
                                )
                                .filter((it) => it.quantity > 0)
                            )
                          }
                          aria-label="Diminuir quantidade"
                          className="px-2 py-0.5 text-[#A8A296] hover:text-[#F4EFE6]"
                        >
                          -
                        </button>
                        <span className="px-2 font-mono tabular-nums text-[#F4EFE6]">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setItems((prev) =>
                              prev.map((it, i) =>
                                i === idx
                                  ? {
                                      ...it,
                                      quantity: it.quantity + 1,
                                      total: (it.quantity + 1) * it.unitPrice,
                                    }
                                  : it
                              )
                            )
                          }
                          aria-label="Aumentar quantidade"
                          className="px-2 py-0.5 text-[#A8A296] hover:text-[#F4EFE6]"
                        >
                          +
                        </button>
                      </div>
                      <span className="font-mono font-semibold text-[#E6C567] tabular-nums">
                        {formatCurrency(item.total)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-rose-400 hover:text-rose-300"
                      >
                        Remover
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Payment, Coupon, Shipping & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Forma de Pagamento</span>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm === 'Cartao de Credito'
                      ? 'Cartão de Crédito'
                      : pm === 'Cartao de Debito'
                      ? 'Cartão de Débito'
                      : pm === 'Transferencia'
                      ? 'Transferência'
                      : pm}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Status Inicial</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as OrderStatus)}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              >
                {ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st === 'Em separacao' ? 'Em separação' : st}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Cupom (Opcional)</span>
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Ex: VIP10"
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono uppercase"
              />
              {couponCode.trim() && (
                <span
                  className={`text-[11px] ${
                    matchedCoupon ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {matchedCoupon
                    ? `Cupom aplicado (-${formatCurrency(discount)})`
                    : 'Cupom inativo, expirado ou valor mínimo não atingido'}
                </span>
              )}
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Frete / Taxa (R$)</span>
              <input
                type="number"
                step="0.01"
                min={0}
                value={shippingCost}
                onChange={(e) => setShippingCost(Number(e.target.value))}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">
                Profissional Responsável (Opcional)
              </span>
              <select
                value={professionalId}
                onChange={(e) => setProfessionalId(e.target.value)}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              >
                <option value="">Sem profissional vinculado</option>
                {state.professionals
                  .filter((p) => p.active)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.role})
                    </option>
                  ))}
              </select>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer sm:pt-6">
              <input
                type="checkbox"
                checked={paymentConfirmed}
                onChange={(e) => setPaymentConfirmed(e.target.checked)}
                className="w-4 h-4 accent-[#D4AF37]"
              />
              <span className="text-sm text-[#D5CFC4]">
                Pagamento já recebido (lançar entrada no Financeiro)
              </span>
            </label>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t ps-hairline">
            <div className="font-mono text-sm tabular-nums space-y-0.5">
              <div className="text-xs text-[#8D877D]">
                Subtotal: {formatCurrency(subtotal)} · Desconto:{' '}
                {formatCurrency(discount)}
              </div>
              <div className="text-lg font-bold text-[#E6C567]">
                Total do Pedido: {formatCurrency(finalTotal)}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setNewOrderOpen(false)}
                className="ps-outline-button px-4 py-2 rounded-xl text-sm"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={items.length === 0 || !customerName.trim()}
                className="ps-gold-button px-5 py-2 rounded-xl text-sm font-semibold"
              >
                Finalizar Pedido
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal: Order Details */}
      <Modal
        open={Boolean(viewingOrder)}
        onClose={() => setViewingOrder(null)}
        title={viewingOrder ? `Pedido ${viewingOrder.code}` : ''}
        subtitle={
          viewingOrder ? formatDateTime(viewingOrder.createdAt) : undefined
        }
      >
        {viewingOrder && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 ps-surface-subtle rounded-xl p-4">
              <div>
                <div className="text-xs text-[#8D877D]">Cliente</div>
                <div className="font-medium text-[#F4EFE6]">
                  {viewingOrder.customerName}
                </div>
                {viewingOrder.customerPhone && (
                  <div className="font-mono text-xs text-[#A8A296]">
                    {viewingOrder.customerPhone}
                  </div>
                )}
              </div>
              <div>
                <div className="text-xs text-[#8D877D]">Pagamento</div>
                <div className="font-medium text-[#F4EFE6]">
                  {viewingOrder.paymentMethod}
                </div>
                <div className="text-xs text-[#E6C567]">
                  {viewingOrder.paymentConfirmed ? 'Confirmado' : 'Pendente'}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-[#8D877D]">Itens</div>
              <div className="divide-y divide-white/[0.06] border rounded-xl ps-hairline px-4">
                {viewingOrder.items.map((item, i) => (
                  <div key={i} className="py-2.5 flex justify-between text-xs">
                    <span className="text-[#F4EFE6]">
                      {item.quantity}x {item.productName}
                    </span>
                    <span className="font-mono text-[#D5CFC4] tabular-nums">
                      {formatCurrency(item.total)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t ps-hairline space-y-1 font-mono text-xs tabular-nums">
              <div className="flex justify-between text-[#A8A296]">
                <span>Subtotal</span>
                <span>{formatCurrency(viewingOrder.subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#A8A296]">
                <span>Desconto</span>
                <span>-{formatCurrency(viewingOrder.discount)}</span>
              </div>
              <div className="flex justify-between text-[#A8A296]">
                <span>Frete</span>
                <span>{formatCurrency(viewingOrder.shippingCost)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-[#E6C567] pt-1">
                <span>Total</span>
                <span>{formatCurrency(viewingOrder.total)}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(confirmDeleteOrder)}
        onClose={() => setConfirmDeleteOrder(null)}
        onConfirm={() => {
          if (confirmDeleteOrder) {
            deleteOrder(confirmDeleteOrder.id);
            setConfirmDeleteOrder(null);
          }
        }}
        title="Excluir Pedido"
        description={
          confirmDeleteOrder
            ? `Deseja realmente excluir o registro do pedido ${confirmDeleteOrder.code} (${confirmDeleteOrder.customerName})?`
            : ''
        }
        confirmLabel="Excluir Pedido"
        danger
      />
    </div>
  );
}
