import React, { useEffect, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { useAuth } from '../../store/useAuth';
import { useRouter } from '../../store/useRouter';
import {
  Banner,
  Category,
  PaymentMethod,
  Product,
  VitrineConfig,
} from '../../types/panel';
import { apiRequest } from '../../utils/apiClient';
import { CompactBag } from '../storefront/CompactBag';
import { VitrineShowcaseContent } from '../vitrine/VitrineShowcaseContent';

interface StorefrontResp {
  vitrine: VitrineConfig;
  banners: Banner[];
  categories: Category[];
  products: Product[];
}

export function PublicVitrineView() {
  const { user } = useAuth();
  const {
    navigate,
    guestBag,
    addToGuestBag,
    updateGuestBagQty,
    removeFromGuestBag,
    clearGuestBag,
    syncBagProducts,
    bagDraft,
    setBagDraft,
    clearBagDraft,
    vitrineBagOpenRequest,
    consumeVitrineBagOpen,
  } = useRouter();

  const [loading, setLoading] = useState(true);
  const [vitrine, setVitrine] = useState<VitrineConfig | null>(null);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [bagOpen, setBagOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    apiRequest<StorefrontResp>('/api/storefront').then((res) => {
      if (!mounted) return;
      if (res.ok && res.data) {
        setVitrine(res.data.vitrine);
        setBanners(res.data.banners || []);
        setCategories(res.data.categories || []);
        const latestProducts = res.data.products || [];
        setProducts(latestProducts);
        syncBagProducts(latestProducts);
      }
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [syncBagProducts]);

  useEffect(() => {
    if (vitrineBagOpenRequest) {
      setBagOpen(true);
      consumeVitrineBagOpen();
    }
  }, [vitrineBagOpenRequest, consumeVitrineBagOpen]);

  const handleAdd = (product: Product) => {
    const result = addToGuestBag(product);
    if (result.ok) {
      setAddedId(product.id);
      window.setTimeout(() => setAddedId(null), 1200);
    }
  };

  const handleNavigateTarget = (targetUrl: string) => {
    if (targetUrl.startsWith('#') && typeof document !== 'undefined') {
      document.querySelector(targetUrl)?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (targetUrl === '/chatbot') return navigate('/chatbot');
    if (targetUrl === '/entrar/cliente') return navigate('/entrar/cliente');
    if (targetUrl === '/vitrine') {
      document.querySelector('#catalogo')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    document.querySelector('#catalogo')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleCheckout = async (payload: {
    couponCode: string;
    paymentMethod: PaymentMethod;
    notes: string;
  }) => {
    if (user?.role === 'cliente') {
      const res = await apiRequest<{ order: { code: string } }>(
        '/api/client/orders',
        {
          method: 'POST',
          body: JSON.stringify({
            items: guestBag.map((i) => ({
              productId: i.product.id,
              quantity: i.quantity,
            })),
            couponCode: payload.couponCode,
            paymentMethod: payload.paymentMethod,
            notes: payload.notes,
          }),
        }
      );
      if (!res.ok || !res.data) {
        return { ok: false, error: res.error || 'Erro ao finalizar pedido.' };
      }
      clearGuestBag();
      clearBagDraft();
      return {
        ok: true,
        message: `Pedido ${res.data.order.code} confirmado com sucesso!`,
      };
    }

    setBagOpen(false);
    navigate('/entrar/cliente');
    return {
      ok: false,
      error: 'Entre na Área do Cliente para concluir seu pedido.',
    };
  };

  const totalBagCount = guestBag.reduce((a, b) => a + b.quantity, 0);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
      <VitrineShowcaseContent
        vitrine={vitrine}
        banners={banners}
        categories={categories}
        products={products}
        loading={loading}
        addedProductId={addedId}
        onAddToBag={handleAdd}
        onNavigateTarget={handleNavigateTarget}
        onEmptyAction={() => navigate('/chatbot')}
        emptyActionLabel="Consultar Assistente"
        headerRightSlot={
          <div className="relative shrink-0">
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setBagOpen((o) => !o)}
              aria-expanded={bagOpen}
              aria-label={`Abrir sacola (${totalBagCount} itens)`}
              className="ps-gold-button min-h-[42px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="font-mono tabular-nums">{totalBagCount}</span>
            </button>

            <CompactBag
              open={bagOpen}
              onClose={() => setBagOpen(false)}
              items={guestBag}
              onUpdateQty={updateGuestBagQty}
              onRemoveItem={removeFromGuestBag}
              onCheckout={handleCheckout}
              placement="anchored"
              draft={bagDraft}
              onDraftChange={setBagDraft}
            />
          </div>
        }
      />
    </div>
  );
}
