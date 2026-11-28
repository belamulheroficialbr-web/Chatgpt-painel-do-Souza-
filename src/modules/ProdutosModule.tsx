import React, { useMemo, useState } from 'react';
import {
  Copy,
  Edit2,
  Package,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { STUDIO_ASSETS, usePanelStore } from '../store/usePanelStore';
import { Product } from '../types/panel';
import { formatCurrency, formatNumber } from '../utils/formatters';
import {
  deleteSalonMedia,
  extractSalonMediaPath,
  uploadToStorage,
} from '../utils/storageUpload';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { ResilientImage } from '../components/ui/ResilientImage';
import {
  INITIAL_UPLOAD_STATUS,
  UploadStatusBanner,
  UploadStatusState,
} from '../components/ui/UploadStatusBanner';

export function ProdutosModule() {
  const { state, addProduct, updateProduct, deleteProduct } = usePanelStore();
  const [confirmDeleteProd, setConfirmDeleteProd] = useState<Product | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [imageUpload, setImageUpload] = useState<UploadStatusState>(
    INITIAL_UPLOAD_STATUS
  );
  const [form, setForm] = useState({
    name: '',
    sku: '',
    categoryId: '',
    price: 0,
    promoPrice: '' as string,
    costPrice: 0,
    stock: 0,
    minStock: 3,
    description: '',
    imageUrl: STUDIO_ASSETS.productWatch,
    active: true,
    featured: false,
  });

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.products.filter((p) => {
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q);
      const matchesCategory =
        categoryFilter === 'all' || p.categoryId === categoryFilter;
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && p.active) ||
        (statusFilter === 'inactive' && !p.active);
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [state.products, search, categoryFilter, statusFilter]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    state.categories.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [state.categories]);

  const openCreate = () => {
    setEditing(null);
    setImageUpload(INITIAL_UPLOAD_STATUS);
    setForm({
      name: '',
      sku: `SKU-${String(state.products.length + 1).padStart(3, '0')}`,
      categoryId: state.categories[0]?.id ?? '',
      price: 0,
      promoPrice: '',
      costPrice: 0,
      stock: 0,
      minStock: 3,
      description: '',
      imageUrl: STUDIO_ASSETS.productWatch,
      active: true,
      featured: false,
    });
    setModalOpen(true);
  };

  const openEdit = (product: Product) => {
    setEditing(product);
    setImageUpload(INITIAL_UPLOAD_STATUS);
    setForm({
      name: product.name,
      sku: product.sku,
      categoryId: product.categoryId,
      price: product.price,
      promoPrice: product.promoPrice ? String(product.promoPrice) : '',
      costPrice: product.costPrice,
      stock: product.stock,
      minStock: product.minStock,
      description: product.description,
      imageUrl: product.imageUrl,
      active: product.active,
      featured: product.featured,
    });
    setModalOpen(true);
  };

  const handleDuplicate = (product: Product) => {
    addProduct({
      name: `${product.name} (Cópia)`,
      sku: `${product.sku}-CP`,
      categoryId: product.categoryId,
      price: product.price,
      promoPrice: product.promoPrice,
      costPrice: product.costPrice,
      stock: 0,
      minStock: product.minStock,
      description: product.description,
      imageUrl: product.imageUrl,
      active: false,
      featured: false,
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const existingPath = extractSalonMediaPath(form.imageUrl) || undefined;
    setImageUpload({
      status: 'uploading',
      progress: 5,
      message: `Enviando "${file.name}" para salon-media...`,
    });

    const res = await uploadToStorage({
      bucket: 'salon-media',
      file,
      folder: 'products',
      replacePath: existingPath,
      allowVideo: false,
      onProgress: (progress) =>
        setImageUpload((prev) => ({
          ...prev,
          progress,
        })),
    });

    if (!res.ok || !res.url) {
      setImageUpload({
        status: 'error',
        progress: 0,
        message: res.error || 'Falha ao enviar a imagem do produto.',
      });
      return;
    }

    setForm((prev) => ({ ...prev, imageUrl: res.url! }));
    setImageUpload({
      status: 'success',
      progress: 100,
      message: existingPath
        ? 'Foto do produto substituída no bucket salon-media.'
        : 'Foto do produto enviada para o bucket salon-media.',
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (imageUpload.status === 'uploading' || !form.name.trim()) return;

    const payload = {
      name: form.name.trim(),
      sku: form.sku.trim() || `SKU-${Date.now().toString().slice(-4)}`,
      categoryId: form.categoryId,
      price: Math.max(0, Number(form.price) || 0),
      promoPrice:
        form.promoPrice && Number(form.promoPrice) > 0
          ? Number(form.promoPrice)
          : null,
      costPrice: Math.max(0, Number(form.costPrice) || 0),
      stock: Math.max(0, Math.floor(Number(form.stock) || 0)),
      minStock: Math.max(0, Math.floor(Number(form.minStock) || 0)),
      description: form.description.trim(),
      imageUrl: form.imageUrl.trim(),
      active: form.active,
      featured: form.featured,
    };

    if (editing) {
      updateProduct(editing.id, payload);
    } else {
      addProduct(payload);
    }
    setModalOpen(false);
  };

  const calculatedMargin = useMemo(() => {
    const selling =
      form.promoPrice && Number(form.promoPrice) > 0
        ? Number(form.promoPrice)
        : Number(form.price);
    if (selling <= 0) return 0;
    return ((selling - Number(form.costPrice || 0)) / selling) * 100;
  }, [form.price, form.promoPrice, form.costPrice]);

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
              placeholder="Buscar por nome ou SKU..."
              className="w-full ps-input rounded-xl pl-10 pr-3.5 py-2 text-sm"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filtrar por categoria"
            className="ps-input rounded-xl px-3.5 py-2 text-sm"
          >
            <option value="all">Todas as categorias</option>
            {state.categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center p-1 rounded-xl bg-[#090B0F] border border-[#D4AF37]/16 self-start sm:self-auto">
            {(['all', 'active', 'inactive'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                    : 'text-[#A8A296] hover:text-[#F4EFE6]'
                }`}
              >
                {status === 'all' ? 'Todos' : status === 'active' ? 'Ativos' : 'Inativos'}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="ps-gold-button inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Novo Produto</span>
        </button>
      </div>

      {/* Product List */}
      {state.products.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Nenhum produto cadastrado no catálogo"
          description="Adicione os produtos da sua vitrine digital com preço, custo, margem e estoque inicial."
          actionLabel="Cadastrar primeiro produto"
          onAction={openCreate}
        />
      ) : filteredProducts.length === 0 ? (
        <div className="ps-surface rounded-2xl p-10 text-center text-sm text-[#A8A296]">
          Nenhum produto encontrado com os filtros aplicados.
        </div>
      ) : (
        <div className="ps-surface rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b ps-hairline text-xs font-medium text-[#8D877D]">
                  <th className="py-3.5 px-5">Produto</th>
                  <th className="py-3.5 px-4">SKU</th>
                  <th className="py-3.5 px-4">Categoria</th>
                  <th className="py-3.5 px-4 text-right">Preço</th>
                  <th className="py-3.5 px-4 text-right">Estoque</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04] text-sm">
                {filteredProducts.map((product) => {
                  const effectivePrice =
                    product.promoPrice && product.promoPrice > 0
                      ? product.promoPrice
                      : product.price;
                  const lowStock = product.stock <= product.minStock;
                  return (
                    <tr key={product.id} className="hover:bg-white/[0.02]">
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <div className="w-11 h-11 rounded-xl overflow-hidden border border-[#D4AF37]/20 shrink-0">
                            <ResilientImage
                              src={product.imageUrl}
                              alt={product.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-[#F4EFE6] truncate max-w-[220px]">
                              {product.name}
                            </div>
                            {product.featured && (
                              <span className="text-[11px] text-[#E6C567] inline-flex items-center gap-1">
                                <Star className="w-3 h-3 fill-[#E6C567]" />
                                Destaque na vitrine
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#A8A296] tabular-nums whitespace-nowrap">
                        {product.sku}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#D5CFC4] whitespace-nowrap">
                        {categoryNameMap.get(product.categoryId) || 'Sem categoria'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="text-sm font-semibold text-[#F4EFE6]">
                          {formatCurrency(effectivePrice)}
                        </div>
                        {product.promoPrice && product.promoPrice > 0 && (
                          <div className="text-[11px] text-[#6E6A63] line-through">
                            {formatCurrency(product.price)}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span className={lowStock ? 'text-amber-400 font-semibold' : 'text-[#D5CFC4]'}>
                          {formatNumber(product.stock)} un.
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            updateProduct(product.id, { active: !product.active })
                          }
                          className={`text-xs font-medium px-2.5 py-1 rounded-lg transition-colors ${
                            product.active
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                              : 'bg-white/5 text-[#8D877D] border border-white/10'
                          }`}
                        >
                          {product.active ? 'Ativo' : 'Oculto'}
                        </button>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateProduct(product.id, { featured: !product.featured })
                            }
                            title="Alternar destaque"
                            aria-label="Alternar destaque"
                            className={`p-2 rounded-lg border transition-colors ${
                              product.featured
                                ? 'border-[#D4AF37]/40 text-[#E6C567] bg-[#D4AF37]/10'
                                : 'border-white/10 text-[#8D877D] hover:text-[#F4EFE6]'
                            }`}
                          >
                            <Star className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(product)}
                            title="Editar produto"
                            aria-label="Editar produto"
                            className="p-2 rounded-lg ps-outline-button"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(product)}
                            title="Duplicar produto"
                            aria-label="Duplicar produto"
                            className="p-2 rounded-lg ps-outline-button"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProd(product)}
                            title="Excluir produto"
                            aria-label="Excluir produto"
                            className="p-2 rounded-lg border border-rose-500/25 text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Create / Edit Product */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar Produto' : 'Cadastrar Novo Produto'}
        subtitle="Informe os dados comerciais, estoque e imagem do produto"
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-xs font-medium text-[#D5CFC4]">Nome do Produto</span>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
                placeholder="Ex: Cronógrafo Obsidian Gold"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Código SKU</span>
              <input
                type="text"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Categoria</span>
              <select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              >
                <option value="">Sem categoria</option>
                {state.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-end pb-1">
              <div className="text-xs text-[#A8A296] font-mono tabular-nums">
                Margem estimada:{' '}
                <span className="text-[#E6C567] font-semibold">
                  {calculatedMargin.toFixed(1)}%
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Preço de Venda (R$)</span>
              <input
                type="number"
                step="0.01"
                min={0}
                required
                value={form.price}
                onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Preço Promocional (R$)</span>
              <input
                type="number"
                step="0.01"
                min={0}
                value={form.promoPrice}
                onChange={(e) => setForm({ ...form, promoPrice: e.target.value })}
                placeholder="Opcional"
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Preço de Custo (R$)</span>
              <input
                type="number"
                step="0.01"
                min={0}
                value={form.costPrice}
                onChange={(e) => setForm({ ...form, costPrice: Number(e.target.value) })}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Estoque Atual</span>
              <input
                type="number"
                min={0}
                value={form.stock}
                onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })}
                disabled={Boolean(editing)}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono disabled:opacity-60"
              />
              {editing && (
                <span className="text-[11px] text-[#8D877D]">
                  Para alterar quantidades existentes, use o módulo Categorias & Estoque.
                </span>
              )}
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Estoque Mínimo (Alerta)</span>
              <input
                type="number"
                min={0}
                value={form.minStock}
                onChange={(e) => setForm({ ...form, minStock: Number(e.target.value) })}
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Descrição</span>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
              placeholder="Detalhes técnicos, diferenciais e especificações do produto..."
            />
          </label>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-[#D5CFC4]">Imagem do Produto</span>
            <div className="flex flex-wrap items-center gap-3">
              <label className="ps-outline-button inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {imageUpload.status === 'uploading'
                    ? 'Enviando...'
                    : extractSalonMediaPath(form.imageUrl)
                    ? 'Substituir foto'
                    : 'Enviar foto'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  disabled={imageUpload.status === 'uploading'}
                  onChange={(e) => void handleImageUpload(e)}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setImageUpload(INITIAL_UPLOAD_STATUS);
                  setForm({ ...form, imageUrl: STUDIO_ASSETS.productWatch });
                }}
                className="ps-outline-button px-3.5 py-2 rounded-xl text-xs font-medium"
              >
                Usar imagem de estúdio
              </button>
            </div>
            <UploadStatusBanner state={imageUpload} />
            <input
              type="text"
              value={form.imageUrl}
              onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
              placeholder="Ou cole a URL da imagem"
              className="w-full ps-input rounded-xl px-3.5 py-2 text-xs font-mono"
            />
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
                className="w-4 h-4 accent-[#D4AF37]"
              />
              <span className="text-sm text-[#D5CFC4]">Ativo na vitrine</span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.featured}
                onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                className="w-4 h-4 accent-[#D4AF37]"
              />
              <span className="text-sm text-[#D5CFC4]">Produto em destaque</span>
            </label>
          </div>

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
              disabled={imageUpload.status === 'uploading'}
              className="ps-gold-button px-5 py-2 rounded-xl text-sm font-semibold disabled:opacity-50"
            >
              {editing ? 'Salvar Produto' : 'Cadastrar Produto'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmDeleteProd)}
        onClose={() => setConfirmDeleteProd(null)}
        onConfirm={() => {
          if (confirmDeleteProd) {
            if (extractSalonMediaPath(confirmDeleteProd.imageUrl)) {
              void deleteSalonMedia({ url: confirmDeleteProd.imageUrl });
            }
            deleteProduct(confirmDeleteProd.id);
            setConfirmDeleteProd(null);
          }
        }}
        title="Excluir Produto"
        description={
          confirmDeleteProd
            ? `Deseja realmente excluir "${confirmDeleteProd.name}" do catálogo?`
            : ''
        }
        confirmLabel="Excluir Produto"
        danger
      />
    </div>
  );
}
