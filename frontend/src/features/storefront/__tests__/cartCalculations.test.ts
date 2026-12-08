import { describe, it, expect } from 'vitest';
import {
    calculateDeliveryFeeCents,
    calculatePromotionDiscountCents,
    calculateOrderTotalsCents,
    getBestDirectProductDiscount,
    getBestCartAutoPromotion,
    type PromotionWithProductIds,
} from '../cart/cartCalculations';
import type { DeliveryZone } from '../types/ecommerce.types';
import type { StorefrontCartItem } from '../cart/storefrontCartStore';

const mockZone: DeliveryZone = {
    id: 'z1',
    name: 'Zona Sur',
    fee_cents: 1500, // Bs 15.00
    min_free_delivery_cents: 15000, // Bs 150.00
    estimated_minutes: 45,
    is_active: true,
    sort_order: 1,
    created_at: '',
};

const mockItems: StorefrontCartItem[] = [
    {
        productId: 'p1',
        name: 'Paracetamol',
        priceCents: 2000, // Bs 20.00
        quantity: 3, // Bs 60.00
        maxStock: 10,
    },
    {
        productId: 'p2',
        name: 'Vitamina C',
        priceCents: 5000, // Bs 50.00
        quantity: 2, // Bs 100.00
        maxStock: 5,
    },
];

describe('storefront cartCalculations (integer _cents)', () => {
    it('retorna envío 0 en pickup y aplica envío gratis en delivery al superar min_free_delivery_cents', () => {
        expect(calculateDeliveryFeeCents('pickup', mockZone, 5000)).toBe(0);
        expect(calculateDeliveryFeeCents('delivery', mockZone, 14999)).toBe(1500);
        expect(calculateDeliveryFeeCents('delivery', mockZone, 15000)).toBe(0);
        expect(calculateDeliveryFeeCents('delivery', mockZone, 20000)).toBe(0);
    });

    it('calcula descuento porcentual y fijo en centavos sobre todo el carrito o productos específicos', () => {
        const pctPromo: PromotionWithProductIds = {
            id: 'pr1',
            title: '15% OFF',
            coupon_code: 'SALUD15',
            min_purchase_cents: 0,
            discount_type: 'percentage',
            discount_value: 15,
            is_active: true,
            starts_at: '',
            created_at: '',
        };
        // 15% de 16000 (Bs 160) = 2400 (Bs 24)
        expect(calculatePromotionDiscountCents(pctPromo, mockItems, 16000)).toBe(2400);

        const fixedSpecificPromo: PromotionWithProductIds = {
            id: 'pr2',
            title: 'Bs 25 OFF en Paracetamol',
            coupon_code: 'PARA25',
            min_purchase_cents: 0,
            discount_type: 'fixed',
            discount_value: 2500,
            is_active: true,
            starts_at: '',
            created_at: '',
            applied_product_ids: ['p1'],
        };
        expect(calculatePromotionDiscountCents(fixedSpecificPromo, mockItems, 16000)).toBe(2500);
    });

    it('calcula totales completos en enteros', () => {
        const totals = calculateOrderTotalsCents({
            items: [mockItems[0]], // 6000 (Bs 60.00)
            deliveryType: 'delivery',
            zone: mockZone, // 1500 (Bs 15.00), gratis >= 15000
            promotion: {
                id: 'pr3',
                title: '10% OFF',
                min_purchase_cents: 0,
                discount_type: 'percentage',
                discount_value: 10,
                is_active: true,
                starts_at: '',
                created_at: '',
            },
        });

        expect(totals).toEqual({
            subtotalCents: 6000,
            discountCents: 600,
            deliveryFeeCents: 1500,
            totalCents: 6900,
            appliedAutoPromotion: null,
        });
    });

    it('calcula descuento directo en tarjeta de producto y elige la mejor promo automática sin cupón', () => {
        const autoDirect: PromotionWithProductIds = {
            id: 'auto1',
            title: 'Semana del Paracetamol',
            min_purchase_cents: 0,
            discount_type: 'percentage',
            discount_value: 20,
            is_active: true,
            starts_at: '',
            created_at: '',
            applied_product_ids: ['p1'],
        };

        const bestCard = getBestDirectProductDiscount(
            { id: 'p1', price_cents: 2000 },
            [autoDirect]
        );
        expect(bestCard).not.toBeNull();
        expect(bestCard?.finalPriceCents).toBe(1600);
        expect(bestCard?.discountCents).toBe(400);
        expect(bestCard?.badgeLabel).toBe('-20%');

        const autoCart = getBestCartAutoPromotion([autoDirect], mockItems, 16000);
        expect(autoCart?.discountCents).toBe(1200); // 20% de 3 * 2000 (6000)

        const totalsAuto = calculateOrderTotalsCents({
            items: mockItems,
            deliveryType: 'pickup',
            zone: null,
            promotion: null,
            autoPromotions: [autoDirect],
        });
        expect(totalsAuto.discountCents).toBe(1200);
        expect(totalsAuto.appliedAutoPromotion?.id).toBe('auto1');
        expect(totalsAuto.totalCents).toBe(14800);
    });
});
