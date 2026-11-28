import React from 'react';
import { Check, ShoppingBag } from 'lucide-react';
import { BELA_MULHER_ASSETS } from '../../config/belaMulher';
import type { Category, Product } from '../../types/panel';
import { formatCurrency } from '../../utils/formatters';
import { Modal } from '../ui/Modal';
import { ResilientImage } from '../ui/ResilientImage';

interface VitrineProductDetailModalProps {
  product: Product | null;
  categories: Category[];
  justAdded?: boolean;
  onClose: () => void;
  onAddToBag: (product: Product) => void;
}

export function VitrineProductDetailModal({
  product,
  categories,
  justAdded = false,
  onClose,
  onAddToBag,
}: VitrineProductDetailModalProps) {
  if (!product) return null;

  const categoryName =
    categories.find((c) => c.id === product.categoryId)?.name || 'Curadoria';
  const finalPrice =
    product.promoPrice && product.promoPrice > 0
      ? product.promoPrice
      : product.price;
  const hasPromo =
    product.promoPrice !== null &&
    product.promoPrice > 0 &&
    product.promoPrice < product.price;
  const outOfStock = product.stock <= 0;

  return (
    <Modal
      open={Boolean(product)}
      onClose={onClose}
      title={product.name}
      subtitle={`${categoryName}${product.sku ? ` · SKU ${product.sku}` : ''}`}
      size="lg"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        <div className="aspect-[4/3] md:aspect-auto md:min-h-[260px] rounded-xl overflow-hidden bg-[#0A0C10] border border-[#D4AF37]/20">
          <ResilientImage
            src={product.imageUrl || BELA_MULHER_ASSETS.promoSerum}
            alt={product.name}
            className="w-full h-full object-cover"
            fallbackLabel={product.name}
          />
        </div>

        <div className="flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="text-xs text-[#E6C567] font-medium">
              {categoryName} ·{' '}
              {outOfStock ? 'Sob consulta' : `${product.stock} em estoque`}
            </div>
            <p className="text-sm text-[#D6CFC2] leading-relaxed">
              {product.description ||
                'Produto selecionado com acabamento exclusivo da vitrine Bela Mulher.'}
            </p>
          </div>

          <div className="space-y-4 pt-4 border-t ps-hairline">
            <div>
              {hasPromo && (
                <div className="text-xs font-mono tabular-nums text-[#6E6A63] line-through">
                  {formatCurrency(product.price)}
                </div>
              )}
              <div className="text-2xl font-mono tabular-nums font-bold text-[#F3D578]">
                {formatCurrency(finalPrice)}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="ps-outline-button min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-medium"
              >
                Fechar
              </button>
              <button
                type="button"
                disabled={outOfStock}
                onClick={() => onAddToBag(product)}
                className="flex-1 ps-gold-button min-h-[44px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {justAdded ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Adicionado à Sacola</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4" />
                    <span>
                      {outOfStock ? 'Indisponível' : 'Adicionar à Sacola'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
