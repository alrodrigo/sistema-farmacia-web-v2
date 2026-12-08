import type { DeliveryZone, Promotion } from '../types/ecommerce.types';
import type { StorefrontCartItem } from './storefrontCartStore';

export type PromotionWithProductIds = Promotion & {
    applied_product_ids?: string[];
};

/**
 * Calcula el costo de envío en centavos:
 * - Retiro en farmacia: 0
 * - Delivery en La Paz: 0 si subtotalCents >= min_free_delivery_cents (cuando min > 0), caso contrario fee_cents.
 */
export function calculateDeliveryFeeCents(
    deliveryType: 'pickup' | 'delivery',
    zone: DeliveryZone | null,
    subtotalCents: number
): number {
    if (deliveryType === 'pickup' || !zone) return 0;
    if (zone.min_free_delivery_cents > 0 && subtotalCents >= zone.min_free_delivery_cents) {
        return 0;
    }
    return zone.fee_cents;
}

/**
 * Calcula el descuento en centavos de una promoción/cupón validado:
 * - percentage: entero 1..100 aplicado sobre el subtotal elegible.
 * - fixed: monto fijo en centavos limitado al subtotal elegible.
 */
export function calculatePromotionDiscountCents(
    promo: PromotionWithProductIds | null,
    items: StorefrontCartItem[],
    subtotalCents: number
): number {
    if (!promo || subtotalCents <= 0) return 0;

    let eligibleSubtotalCents = subtotalCents;
    if (promo.applied_product_ids && promo.applied_product_ids.length > 0) {
        const allowed = new Set(promo.applied_product_ids);
        eligibleSubtotalCents = items.reduce(
            (sum, item) => (allowed.has(item.productId) ? sum + item.priceCents * item.quantity : sum),
            0
        );
    }

    if (eligibleSubtotalCents <= 0) return 0;

    if (promo.discount_type === 'percentage') {
        return Math.round((eligibleSubtotalCents * promo.discount_value) / 100);
    }

    return Math.min(promo.discount_value, eligibleSubtotalCents);
}

/**
 * Obtiene el mejor descuento directo para mostrar en la tarjeta de producto (ProductCard)
 * considerando únicamente promociones automáticas activas sin compra mínima.
 */
export function getBestDirectProductDiscount(
    product: { id: string; price_cents: number },
    autoPromos: PromotionWithProductIds[]
): {
    finalPriceCents: number;
    discountCents: number;
    badgeLabel: string;
    promo: PromotionWithProductIds;
} | null {
    if (!autoPromos.length || product.price_cents <= 0) return null;

    let best: {
        finalPriceCents: number;
        discountCents: number;
        badgeLabel: string;
        promo: PromotionWithProductIds;
    } | null = null;

    for (const promo of autoPromos) {
        if ((promo.min_purchase_cents ?? 0) > 0) continue;
        const appliesToProduct =
            !promo.applied_product_ids ||
            promo.applied_product_ids.length === 0 ||
            promo.applied_product_ids.includes(product.id);

        if (!appliesToProduct) continue;

        const discountCents =
            promo.discount_type === 'percentage'
                ? Math.round((product.price_cents * promo.discount_value) / 100)
                : Math.min(promo.discount_value, product.price_cents);

        if (discountCents <= 0) continue;

        if (!best || discountCents > best.discountCents) {
            const badgeLabel =
                promo.discount_type === 'percentage'
                    ? `-${promo.discount_value}%`
                    : `-Bs ${(promo.discount_value / 100).toFixed(2)}`;
            best = {
                finalPriceCents: Math.max(0, product.price_cents - discountCents),
                discountCents,
                badgeLabel,
                promo,
            };
        }
    }

    return best;
}

/**
 * Selecciona la mejor promoción automática aplicable al carrito completo según subtotal.
 */
export function getBestCartAutoPromotion(
    autoPromos: PromotionWithProductIds[],
    items: StorefrontCartItem[],
    subtotalCents: number
): { promotion: PromotionWithProductIds; discountCents: number } | null {
    if (!autoPromos.length || subtotalCents <= 0) return null;

    let best: { promotion: PromotionWithProductIds; discountCents: number } | null = null;

    for (const promo of autoPromos) {
        if (subtotalCents < (promo.min_purchase_cents ?? 0)) continue;
        const discountCents = calculatePromotionDiscountCents(promo, items, subtotalCents);
        if (discountCents <= 0) continue;

        if (!best || discountCents > best.discountCents) {
            best = { promotion: promo, discountCents };
        }
    }

    return best;
}

/**
 * Calcula todos los totales del pedido web en enteros (_cents).
 */
export function calculateOrderTotalsCents(params: {
    items: StorefrontCartItem[];
    deliveryType: 'pickup' | 'delivery';
    zone: DeliveryZone | null;
    promotion: PromotionWithProductIds | null;
    autoPromotions?: PromotionWithProductIds[];
}) {
    const subtotalCents = params.items.reduce(
        (sum, item) => sum + item.priceCents * item.quantity,
        0
    );

    let discountCents = 0;
    let appliedAutoPromotion: PromotionWithProductIds | null = null;

    if (params.promotion) {
        discountCents = calculatePromotionDiscountCents(
            params.promotion,
            params.items,
            subtotalCents
        );
    } else if (params.autoPromotions && params.autoPromotions.length > 0) {
        const bestAuto = getBestCartAutoPromotion(
            params.autoPromotions,
            params.items,
            subtotalCents
        );
        if (bestAuto) {
            discountCents = bestAuto.discountCents;
            appliedAutoPromotion = bestAuto.promotion;
        }
    }

    const deliveryFeeCents = calculateDeliveryFeeCents(
        params.deliveryType,
        params.zone,
        subtotalCents
    );
    const totalCents = Math.max(0, subtotalCents - discountCents) + deliveryFeeCents;

    return {
        subtotalCents,
        discountCents,
        deliveryFeeCents,
        totalCents,
        appliedAutoPromotion,
    };
}
