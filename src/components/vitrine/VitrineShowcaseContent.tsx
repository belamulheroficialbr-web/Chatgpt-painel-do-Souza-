import React, { useMemo, useState } from 'react';
import { Check, Eye, Search, ShoppingBag, Store } from 'lucide-react';
import { BELA_MULHER_ASSETS, BELA_MULHER_BRAND } from '../../config/belaMulher';
import type { Banner, Category, Product, VitrineConfig } from '../../types/panel';
import { formatCurrency } from '../../utils/formatters';
import { EmptyState } from '../ui/EmptyState';
import { ResilientImage } from '../ui/ResilientImage';
import { VitrineHeroBannerCarousel } from './VitrineHeroBannerCarousel';
import { VitrineProductCarousel } from './VitrineProductCarousel';
import { VitrineProductDetailModal } from './VitrineProductDetailModal';

interface VitrineShowcaseContentProps {
  vitrine?: VitrineConfig | null;
  banners: Banner[];
  categories: Category[];
  products: Product[];
  loading?: boolean;
  addedProductId?: string | null;
  onAddToBag?: (product: Product) => void;
  onNavigateTarget?: (targetUrl: string) => void;
  headerRightSlot?: React.ReactNode;
  compactPreview?: boolean;
  onEmptyAction?: () => void;
  emptyActionLabel?: string;
}

export function VitrineShowcaseContent({
  vitrine,
  banners,
  categories,
  products,
  loading = false,
  addedProductId = null,
  onAddToBag,
  onNavigateTarget,
  headerRightSlot,
  compactPreview = false,
  onEmptyAction,
  emptyActionLabel = 'Consultar Assistente',
}: VitrineShowcaseContentProps) {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);

  const brandName = useMemo(() => {
    const raw = vitrine?.storeName?.trim();
    if (!raw) return BELA_MULHER_BRAND.displayTitle;
    return raw;
  }, [vitrine?.storeName]);

  const brandSlogan = useMemo(() => {
    return (
      vitrine?.tagline?.trim() ||
      BELA_MULHER_BRAND.slogan
    );
  }, [vitrine?.tagline]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const catMatch =
        selectedCategory === 'all' || p.categoryId === selectedCategory;
      const qMatch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [products, selectedCategory, search]);

  const groupedSections = useMemo(() => {
    if (selectedCategory !== 'all') {
      const cat = categories.find((c) => c.id === selectedCategory);
      return [
        {
          id: selectedCategory,
          title: cat?.name || 'Categoria Selecionada',
          description: cat?.description || '',
          items: filteredProducts,
        },
      ].filter((g) => g.items.length > 0);
    }

    const sortedCategories = [...categories].sort(
      (a, b) => a.displayOrder - b.displayOrder
    );
    const groups: Array<{
      id: string;
      title: string;
      description: string;
      items: Product[];
    }> = [];

    const assignedIds = new Set<string>();
    for (const cat of sortedCategories) {
      const items = filteredProducts.filter((p) => p.categoryId === cat.id);
      if (items.length > 0) {
        items.forEach((p) => assignedIds.add(p.id));
        groups.push({
          id: cat.id,
          title: cat.name,
          description: cat.description || '',
          items,
        });
      }
    }

    const uncategorized = filteredProducts.filter((p) => !assignedIds.has(p.id));
    if (uncategorized.length > 0) {
      groups.push({
        id: 'geral',
        title: groups.length > 0 ? 'Outras Seleções' : 'Catálogo Completo',
        description: '',
        items: uncategorized,
      });
    }

    return groups;
  }, [categories, filteredProducts, selectedCategory]);

  const handleBagAdd = (product: Product) => {
    if (onAddToBag) {
      onAddToBag(product);
    }
  };

  return (
    <div className={compactPreview ? 'space-y-6' : 'space-y-8 sm:space-y-10'}>
      {/* Optional Announcement Strip */}
      {vitrine?.announcementActive && vitrine.announcementText?.trim() && (
        <div className="rounded-xl bg-gradient-to-r from-[#9A7422] via-[#D4AF37] to-[#9A7422] text-[#08090C] text-xs font-semibold text-center py-2 px-4">
          {vitrine.announcementText}
        </div>
      )}

      {/* 1. IDENTIDADE DA MARCA: Bela Mulher acima, seguido do slogan */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b ps-hairline">
        <div className="min-w-0 space-y-1">
          <h1
            className={`font-display font-bold tracking-tight ps-gold-text ${
              compactPreview
                ? 'text-xl sm:text-2xl'
                : 'text-2xl sm:text-3xl lg:text-4xl'
            }`}
          >
            {brandName}
          </h1>
          <p className="text-sm sm:text-base text-[#D5CFC4] leading-snug">
            {brandSlogan}
          </p>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-[#8D877D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar produto..."
              className="ps-input w-full rounded-xl pl-10 pr-3.5 py-2 text-sm min-h-[42px]"
            />
          </div>
          {headerRightSlot}
        </div>
      </header>

      {/* 2. BANNER PRINCIPAL GRANDE (logo abaixo da marca, com carrossel automático) */}
      <VitrineHeroBannerCarousel
        banners={banners}
        vitrine={vitrine}
        onNavigateTarget={onNavigateTarget}
        compact={compactPreview}
      />

      {/* 3. CARROSSEL DE PRODUTOS (seção própria independente do banner) */}
      {!loading && (
        <VitrineProductCarousel
          products={products}
          categories={categories}
          vitrine={vitrine}
          addedProductId={addedProductId}
          onAddToBag={handleBagAdd}
          onViewDetails={(product) => setDetailProduct(product)}
          compact={compactPreview}
        />
      )}

      {/* 4. DEMAIS CATEGORIAS (organizadas abaixo, sem sobreposição entre seções) */}
      <section
        id="catalogo"
        aria-label="Categorias e Catálogo"
        className="space-y-6 pt-2 border-t ps-hairline"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-[#E6C567]">
              Catálogo Completo
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F4EFE6]">
              Categorias da Vitrine
            </h2>
          </div>

          {categories.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 max-w-full">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  selectedCategory === 'all'
                    ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                    : 'ps-outline-button'
                }`}
              >
                Todos
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    selectedCategory === cat.id
                      ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                      : 'ps-outline-button'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="ps-surface rounded-2xl h-80 animate-pulse bg-[#0E1117]"
              />
            ))}
          </div>
        ) : groupedSections.length === 0 ? (
          <EmptyState
            icon={Store}
            title="Vitrine em atualização"
            description="Nenhum produto publicado corresponde ao filtro atual."
            actionLabel={onEmptyAction ? emptyActionLabel : undefined}
            onAction={onEmptyAction}
          />
        ) : (
          <div className="space-y-10">
            {groupedSections.map((group) => (
              <div key={group.id} className="space-y-4">
                <div className="flex items-baseline justify-between gap-3 border-b border-white/[0.06] pb-2">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#F4EFE6]">
                      {group.title}
                    </h3>
                    {group.description && (
                      <p className="text-xs text-[#8D877D] mt-0.5">
                        {group.description}
                      </p>
                    )}
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[#8D877D] shrink-0">
                    {group.items.length} {group.items.length === 1 ? 'item' : 'itens'}
                  </span>
                </div>

                <div
                  className={`grid gap-5 ${
                    compactPreview
                      ? 'grid-cols-1'
                      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                  }`}
                >
                  {group.items.map((product) => {
                    const finalPrice =
                      product.promoPrice && product.promoPrice > 0
                        ? product.promoPrice
                        : product.price;
                    const hasPromo =
                      product.promoPrice !== null &&
                      product.promoPrice > 0 &&
                      product.promoPrice < product.price;
                    const outOfStock = product.stock <= 0;
                    const justAdded = addedProductId === product.id;

                    return (
                      <article
                        key={product.id}
                        className="ps-surface-interactive rounded-2xl overflow-hidden flex flex-col"
                      >
                        <button
                          type="button"
                          onClick={() => setDetailProduct(product)}
                          className="aspect-[4/3] bg-[#0A0C10] overflow-hidden text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
                        >
                          <ResilientImage
                            src={product.imageUrl || BELA_MULHER_ASSETS.promoSerum}
                            alt={product.name}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            fallbackLabel={product.name}
                          />
                        </button>

                        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                          <div className="space-y-1.5">
                            <div className="text-xs text-[#8D877D]">
                              {categories.find((c) => c.id === product.categoryId)
                                ?.name || 'Curadoria'}
                              {' · '}
                              {outOfStock
                                ? 'Sob consulta'
                                : `${product.stock} em estoque`}
                            </div>
                            <h4 className="font-display text-base font-semibold text-[#F4EFE6]">
                              {product.name}
                            </h4>
                            {product.description && (
                              <p className="text-xs text-[#A8A296] line-clamp-2">
                                {product.description}
                              </p>
                            )}
                          </div>

                          <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                            <div className="flex items-baseline gap-2 font-mono tabular-nums">
                              <span className="text-base font-bold text-[#F3D578]">
                                {formatCurrency(finalPrice)}
                              </span>
                              {hasPromo && (
                                <span className="text-xs text-[#6E6A63] line-through">
                                  {formatCurrency(product.price)}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setDetailProduct(product)}
                                className="flex-1 min-h-[40px] px-3 py-2 rounded-xl ps-outline-button text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#E6C567]" />
                                <span>Detalhes</span>
                              </button>

                              {onAddToBag && (
                                <button
                                  type="button"
                                  disabled={outOfStock}
                                  onClick={() => handleBagAdd(product)}
                                  className="flex-1 min-h-[40px] px-3 py-2 rounded-xl ps-gold-button text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                                >
                                  {justAdded ? (
                                    <>
                                      <Check className="w-4 h-4" />
                                      <span>Adicionado</span>
                                    </>
                                  ) : (
                                    <>
                                      <ShoppingBag className="w-4 h-4" />
                                      <span>Adicionar</span>
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <VitrineProductDetailModal
        product={detailProduct}
        categories={categories}
        justAdded={Boolean(detailProduct && addedProductId === detailProduct.id)}
        onClose={() => setDetailProduct(null)}
        onAddToBag={handleBagAdd}
      />
    </div>
  );
}
