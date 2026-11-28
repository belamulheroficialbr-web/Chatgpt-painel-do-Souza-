import React from 'react';
import { Check, Eye, Package, ShoppingBag } from 'lucide-react';
import type { Product } from '../../types/panel';
import { formatCurrency } from '../../utils/formatters';
import { ResilientImage } from '../ui/ResilientImage';

interface ChatProductCardsProps {
  products: Product[];
  addedProductId?: string | null;
  onViewDetails: (product: Product) => void;
  onAddToBag?: (product: Product) => void;
  onOpenBag?: () => void;
}

export function ChatProductCards({
  products,
  addedProductId = null,
  onViewDetails,
  onAddToBag,
  onOpenBag,
}: ChatProductCardsProps) {
  if (!products || products.length === 0) return null;

  return (
    <div className="space-y-2 pt-1">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#D8C496] flex items-center gap-1.5">
        <Package className="w-3 h-3 text-[#E6C567]" />
        <span>Produtos consultados na vitrine</span>
      </div>

      <div className="grid grid-cols-1 gap-2">
        {products.map((product) => {
          const finalPrice =
            product.promoPrice && product.promoPrice > 0
              ? product.promoPrice
              : product.price;
          const hasPromo =
            product.promoPrice !== null &&
            product.promoPrice > 0 &&
            product.promoPrice < product.price;
          const outOfStock = product.stock <= 0;
          const isAdded = addedProductId === product.id;
          const photoSrc = product.imageUrl?.trim() || '';

          return (
            <div
              key={product.id}
              className="rounded-xl border border-[#D4AF37]/28 bg-[#0C0E15]/95 p-2 flex items-center gap-2.5 shadow-[0_8px_20px_-14px_rgba(0,0,0,0.85)]"
            >
              <button
                type="button"
                onClick={() => onViewDetails(product)}
                aria-label={`Ver foto e detalhes de ${product.name}`}
                className="w-16 h-16 sm:w-[68px] sm:h-[68px] rounded-lg overflow-hidden border border-[#D4AF37]/25 bg-[#08090C] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
              >
                <ResilientImage
                  src={photoSrc}
                  alt={product.name}
                  className="w-full h-full object-cover"
                />
              </button>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-xs font-semibold text-[#FAF5EB] leading-snug line-clamp-2">
                  {product.name}
                </div>

                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-mono text-xs font-bold text-[#F3D578] tabular-nums">
                    {formatCurrency(finalPrice)}
                  </span>
                  {hasPromo && (
                    <span className="font-mono text-[10px] text-[#7D7567] line-through tabular-nums">
                      {formatCurrency(product.price)}
                    </span>
                  )}
                  <span
                    className={`text-[10px] font-medium ${
                      outOfStock ? 'text-rose-300' : 'text-emerald-300'
                    }`}
                  >
                    {outOfStock
                      ? 'Esgotado'
                      : `${product.stock} ${product.stock === 1 ? 'un.' : 'un.'}`}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onViewDetails(product)}
                    className="min-h-[28px] px-2.5 rounded-lg ps-outline-button text-[11px] font-medium inline-flex items-center gap-1"
                  >
                    <Eye className="w-3 h-3 text-[#E6C567]" />
                    <span>Detalhes</span>
                  </button>

                  {onAddToBag && (
                    <button
                      type="button"
                      disabled={outOfStock}
                      onClick={() => {
                        if (isAdded && onOpenBag) {
                          onOpenBag();
                        } else {
                          onAddToBag(product);
                        }
                      }}
                      title={isAdded ? 'Abrir sacola de compras' : 'Adicionar à sacola'}
                      className="min-h-[28px] px-2.5 rounded-lg ps-gold-button text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-45"
                    >
                      {isAdded ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Ver Sacola</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="w-3 h-3" />
                          <span>{outOfStock ? 'Indisponível' : 'Sacola'}</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
