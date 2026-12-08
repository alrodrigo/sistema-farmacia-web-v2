import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { DeliveryZone, DeliveryType, PublicProduct } from '../types/ecommerce.types';
import type { PromotionWithProductIds } from './cartCalculations';

export interface StorefrontCartItem {
    productId: string;
    name: string;
    activeSubstance?: string | null;
    pharmaceuticalForm?: string | null;
    priceCents: number;
    quantity: number;
    maxStock: number;
    imageUrl?: string | null;
    requiresPrescription?: boolean;
}

interface StorefrontCartState {
    items: StorefrontCartItem[];
    deliveryType: DeliveryType;
    selectedZone: DeliveryZone | null;
    appliedPromotion: PromotionWithProductIds | null;
    addItem: (product: PublicProduct, qty?: number) => void;
    removeItem: (productId: string) => void;
    updateQuantity: (productId: string, qty: number) => void;
    setDeliveryType: (type: DeliveryType) => void;
    setSelectedZone: (zone: DeliveryZone | null) => void;
    setAppliedPromotion: (promo: PromotionWithProductIds | null) => void;
    clearCart: () => void;
    getTotalItems: () => number;
    getSubtotalCents: () => number;
}

export const useStorefrontCartStore = create<StorefrontCartState>()(
    persist(
        (set, get) => ({
            items: [],
            deliveryType: 'pickup',
            selectedZone: null,
            appliedPromotion: null,

            addItem: (product, qty = 1) => {
                if (product.stock <= 0) return;
                const primaryImage =
                    product.images?.find((img) => img.is_primary)?.image_url ||
                    product.images?.[0]?.image_url ||
                    null;

                set((state) => {
                    const existing = state.items.find((i) => i.productId === product.id);
                    if (existing) {
                        const nextQty = Math.min(existing.quantity + qty, product.stock);
                        return {
                            items: state.items.map((i) =>
                                i.productId === product.id
                                    ? { ...i, quantity: nextQty, maxStock: product.stock }
                                    : i
                            ),
                        };
                    }
                    return {
                        items: [
                            ...state.items,
                            {
                                productId: product.id,
                                name: product.name,
                                activeSubstance: product.active_substance,
                                pharmaceuticalForm: product.pharmaceutical_form,
                                priceCents: product.price_cents,
                                quantity: Math.min(qty, product.stock),
                                maxStock: product.stock,
                                imageUrl: primaryImage,
                                requiresPrescription: Boolean(product.requires_prescription),
                            },
                        ],
                    };
                });
            },

            removeItem: (productId) => {
                set((state) => ({
                    items: state.items.filter((i) => i.productId !== productId),
                }));
            },

            updateQuantity: (productId, qty) => {
                if (qty <= 0) {
                    get().removeItem(productId);
                    return;
                }
                set((state) => ({
                    items: state.items.map((i) =>
                        i.productId === productId
                            ? { ...i, quantity: Math.min(qty, i.maxStock) }
                            : i
                    ),
                }));
            },

            setDeliveryType: (deliveryType) => set({ deliveryType }),
            setSelectedZone: (selectedZone) => set({ selectedZone }),
            setAppliedPromotion: (appliedPromotion) => set({ appliedPromotion }),

            clearCart: () =>
                set({
                    items: [],
                    deliveryType: 'pickup',
                    selectedZone: null,
                    appliedPromotion: null,
                }),

            getTotalItems: () =>
                get().items.reduce((sum, item) => sum + item.quantity, 0),

            getSubtotalCents: () =>
                get().items.reduce(
                    (sum, item) => sum + item.priceCents * item.quantity,
                    0
                ),
        }),
        {
            name: 'pharmacore-storefront-cart',
        }
    )
);
