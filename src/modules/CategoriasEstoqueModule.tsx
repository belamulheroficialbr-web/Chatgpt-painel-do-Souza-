import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  Edit2,
  FolderPlus,
  Layers,
  Trash2,
} from 'lucide-react';
import { usePanelStore } from '../store/usePanelStore';
import { Category, Product, StockMovementType } from '../types/panel';
import { formatDateTime, formatNumber } from '../utils/formatters';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';

export function CategoriasEstoqueModule() {
  const {
    state,
    addCategory,
    updateCategory,
    deleteCategory,
    adjustStock,
    setActiveModule,
  } = usePanelStore();

  const [confirmDeleteCat, setConfirmDeleteCat] = useState<Category | null>(null);
  const [tab, setTab] = useState<'estoque' | 'categorias' | 'historico'>('estoque');

  // Category Modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catForm, setCatForm] = useState({
    name: '',
    description: '',
    displayOrder: 1,
    active: true,
  });

  // Stock Adjustment Modal
  const [stockModalOpen, setStockModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [stockForm, setStockForm] = useState({
    type: 'entrada' as StockMovementType,
    quantity: 1,
    reason: '',
  });

  const productCountByCategory = useMemo(() => {
    const map = new Map<string, number>();
    state.products.forEach((p) => {
      if (p.categoryId) {
        map.set(p.categoryId, (map.get(p.categoryId) ?? 0) + 1);
      }
    });
    return map;
  }, [state.products]);

  const openNewCat = () => {
    setEditingCat(null);
    setCatForm({
      name: '',
      description: '',
      displayOrder: state.categories.length + 1,
      active: true,
    });
    setCatModalOpen(true);
  };

  const openEditCat = (cat: Category) => {
    setEditingCat(cat);
    setCatForm({
      name: cat.name,
      description: cat.description,
      displayOrder: cat.displayOrder,
      active: cat.active,
    });
    setCatModalOpen(true);
  };

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catForm.name.trim()) return;
    if (editingCat) {
      updateCategory(editingCat.id, catForm);
    } else {
      addCategory(catForm);
    }
    setCatModalOpen(false);
  };

  const openStockModal = (product: Product) => {
    setSelectedProduct(product);
    setStockForm({
      type: 'entrada',
      quantity: 1,
      reason: '',
    });
    setStockModalOpen(true);
  };

  const handleSaveStock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    adjustStock(
      selectedProduct.id,
      stockForm.type,
      Math.max(0, Number(stockForm.quantity) || 0),
      stockForm.reason
    );
    setStockModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header Tabs & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center p-1 rounded-xl bg-[#0B0D12] border border-[#D4AF37]/16 self-start overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setTab('estoque')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'estoque'
                ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                : 'text-[#A8A296] hover:text-[#F4EFE6]'
            }`}
          >
            Posição de Estoque
          </button>
          <button
            type="button"
            onClick={() => setTab('categorias')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'categorias'
                ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                : 'text-[#A8A296] hover:text-[#F4EFE6]'
            }`}
          >
            Categorias ({state.categories.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('historico')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'historico'
                ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                : 'text-[#A8A296] hover:text-[#F4EFE6]'
            }`}
          >
            Movimentações ({state.stockMovements.length})
          </button>
        </div>

        <button
          type="button"
          onClick={openNewCat}
          className="ps-gold-button inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <FolderPlus className="w-4 h-4" />
          <span>Nova Categoria</span>
        </button>
      </div>

      {/* Tab 1: Stock Overview */}
      {tab === 'estoque' && (
        <>
          {state.products.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="Nenhum produto para controlar estoque"
              description="Cadastre produtos no módulo Produtos para gerenciar saldos, alertas mínimos e movimentações."
              actionLabel="Ir para Produtos"
              onAction={() => setActiveModule('produtos')}
            />
          ) : (
            <div className="ps-surface rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b ps-hairline text-xs font-medium text-[#8D877D]">
                      <th className="py-3.5 px-5">Produto</th>
                      <th className="py-3.5 px-4">SKU</th>
                      <th className="py-3.5 px-4 text-right">Saldo Atual</th>
                      <th className="py-3.5 px-4 text-right">Mínimo</th>
                      <th className="py-3.5 px-4">Situação</th>
                      <th className="py-3.5 px-5 text-right">Movimentar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04] text-sm">
                    {state.products.map((prod) => {
                      const isZero = prod.stock === 0;
                      const isLow = prod.stock > 0 && prod.stock <= prod.minStock;
                      return (
                        <tr key={prod.id} className="hover:bg-white/[0.02]">
                          <td className="py-3.5 px-5 font-medium text-[#F4EFE6]">
                            {prod.name}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs text-[#A8A296]">
                            {prod.sku}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#F4EFE6] tabular-nums">
                            {formatNumber(prod.stock)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-xs text-[#8D877D] tabular-nums">
                            {formatNumber(prod.minStock)}
                          </td>
                          <td className="py-3.5 px-4 text-xs">
                            {isZero ? (
                              <span className="inline-flex items-center gap-1.5 text-rose-400">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Esgotado
                              </span>
                            ) : isLow ? (
                              <span className="inline-flex items-center gap-1.5 text-amber-400">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Estoque baixo
                              </span>
                            ) : (
                              <span className="text-emerald-400">Normal</span>
                            )}
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <button
                              type="button"
                              onClick={() => openStockModal(prod)}
                              className="ps-outline-button inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium"
                            >
                              <ArrowDownUp className="w-3.5 h-3.5 text-[#E6C567]" />
                              <span>Ajustar</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Tab 2: Categories */}
      {tab === 'categorias' && (
        <>
          {state.categories.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="Nenhuma categoria criada"
              description="Organize os itens da sua vitrine digital em categorias claras para facilitar a navegação."
              actionLabel="Criar primeira categoria"
              onAction={openNewCat}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {[...state.categories]
                .sort((a, b) => a.displayOrder - b.displayOrder)
                .map((cat) => (
                  <div
                    key={cat.id}
                    className="ps-surface rounded-2xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display text-base font-semibold text-[#F4EFE6]">
                            {cat.name}
                          </h3>
                          <p className="font-mono text-xs text-[#8D877D] mt-0.5">
                            /{cat.slug} · Ordem {cat.displayOrder}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateCategory(cat.id, { active: !cat.active })
                          }
                          className={`text-xs px-2.5 py-1 rounded-lg ${
                            cat.active
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                              : 'bg-white/5 text-[#8D877D] border border-white/10'
                          }`}
                        >
                          {cat.active ? 'Ativa' : 'Inativa'}
                        </button>
                      </div>
                      {cat.description && (
                        <p className="text-xs text-[#A8A296] mt-3 leading-relaxed">
                          {cat.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t ps-hairline">
                      <span className="font-mono text-xs text-[#D4AF37] tabular-nums">
                        {productCountByCategory.get(cat.id) ?? 0} produto(s)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditCat(cat)}
                          aria-label={`Editar categoria ${cat.name}`}
                          className="p-2 rounded-lg ps-outline-button"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCat(cat)}
                          aria-label={`Excluir categoria ${cat.name}`}
                          className="p-2 rounded-lg border border-rose-500/25 text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </>
      )}

      {/* Tab 3: Stock Movements History */}
      {tab === 'historico' && (
        <>
          {state.stockMovements.length === 0 ? (
            <EmptyState
              icon={ArrowDownUp}
              title="Nenhuma movimentação de estoque registrada"
              description="Entradas, saídas por pedidos e ajustes manuais aparecem aqui com data e saldo atualizado."
            />
          ) : (
            <div className="ps-surface rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b ps-hairline text-xs font-medium text-[#8D877D]">
                      <th className="py-3.5 px-5">Data e Hora</th>
                      <th className="py-3.5 px-4">Produto</th>
                      <th className="py-3.5 px-4">Tipo</th>
                      <th className="py-3.5 px-4 text-right">Qtd.</th>
                      <th className="py-3.5 px-4 text-right">Saldo</th>
                      <th className="py-3.5 px-5">Motivo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04] text-sm">
                    {state.stockMovements.map((mov) => (
                      <tr key={mov.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 px-5 font-mono text-xs text-[#8D877D] tabular-nums whitespace-nowrap">
                          {formatDateTime(mov.createdAt)}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#F4EFE6]">
                          {mov.productName}
                        </td>
                        <td className="py-3 px-4 text-xs capitalize">
                          <span
                            className={
                              mov.type === 'entrada'
                                ? 'text-emerald-400'
                                : mov.type === 'saida'
                                ? 'text-rose-400'
                                : 'text-[#E6C567]'
                            }
                          >
                            {mov.type === 'saida' ? 'Saída' : mov.type === 'entrada' ? 'Entrada' : 'Ajuste'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                          {mov.quantity}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-[#D5CFC4] tabular-nums">
                          {mov.previousStock} → {mov.newStock}
                        </td>
                        <td className="py-3 px-5 text-xs text-[#A8A296]">
                          {mov.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal: Category */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCat ? 'Editar Categoria' : 'Nova Categoria'}
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Nome da Categoria</span>
            <input
              type="text"
              required
              value={catForm.name}
              onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              placeholder="Ex: Relógios & Acessórios"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Descrição</span>
            <textarea
              rows={2}
              value={catForm.description}
              onChange={(e) =>
                setCatForm({ ...catForm, description: e.target.value })
              }
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>

          <div className="grid grid-cols-2 gap-4 items-center">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Ordem</span>
              <input
                type="number"
                min={1}
                value={catForm.displayOrder}
                onChange={(e) =>
                  setCatForm({
                    ...catForm,
                    displayOrder: Number(e.target.value) || 1,
                  })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer pt-5">
              <input
                type="checkbox"
                checked={catForm.active}
                onChange={(e) =>
                  setCatForm({ ...catForm, active: e.target.checked })
                }
                className="w-4 h-4 accent-[#D4AF37]"
              />
              <span className="text-sm text-[#D5CFC4]">Categoria ativa</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t ps-hairline">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="ps-outline-button px-4 py-2 rounded-xl text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="ps-gold-button px-5 py-2 rounded-xl text-sm font-semibold"
            >
              {editingCat ? 'Salvar' : 'Criar Categoria'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Stock Adjustment */}
      <Modal
        open={stockModalOpen}
        onClose={() => setStockModalOpen(false)}
        title="Ajustar Estoque"
        subtitle={
          selectedProduct
            ? `${selectedProduct.name} · Saldo atual: ${selectedProduct.stock} un.`
            : undefined
        }
      >
        <form onSubmit={handleSaveStock} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Tipo de Operação</span>
              <select
                value={stockForm.type}
                onChange={(e) =>
                  setStockForm({
                    ...stockForm,
                    type: e.target.value as StockMovementType,
                  })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              >
                <option value="entrada">Entrada (Somar)</option>
                <option value="saida">Saída (Subtrair)</option>
                <option value="ajuste">Ajuste Direto (Definir saldo)</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">
                {stockForm.type === 'ajuste' ? 'Novo Saldo Total' : 'Quantidade'}
              </span>
              <input
                type="number"
                min={0}
                required
                value={stockForm.quantity}
                onChange={(e) =>
                  setStockForm({ ...stockForm, quantity: Number(e.target.value) })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Motivo / Observação</span>
            <input
              type="text"
              value={stockForm.reason}
              onChange={(e) =>
                setStockForm({ ...stockForm, reason: e.target.value })
              }
              placeholder="Ex: Reposição de fornecedor, inventário físico..."
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>

          <div className="flex items-center justify-end gap-3 pt-4 border-t ps-hairline">
            <button
              type="button"
              onClick={() => setStockModalOpen(false)}
              className="ps-outline-button px-4 py-2 rounded-xl text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="ps-gold-button px-5 py-2 rounded-xl text-sm font-semibold"
            >
              Confirmar Movimentação
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmDeleteCat)}
        onClose={() => setConfirmDeleteCat(null)}
        onConfirm={() => {
          if (confirmDeleteCat) {
            deleteCategory(confirmDeleteCat.id);
            setConfirmDeleteCat(null);
          }
        }}
        title="Excluir Categoria"
        description={
          confirmDeleteCat
            ? `Deseja realmente excluir a categoria "${confirmDeleteCat.name}"? Os produtos vinculados ficarão sem categoria.`
            : ''
        }
        confirmLabel="Excluir Categoria"
        danger
      />
    </div>
  );
}
