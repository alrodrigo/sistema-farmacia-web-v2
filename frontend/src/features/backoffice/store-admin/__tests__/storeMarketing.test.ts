import { describe, it, expect } from 'vitest';
import { bsToCents, parseDiscountValue } from '../hooks/useStoreMarketing';

describe('storeMarketing money & discount conversions', () => {
    it('convierte Bolivianos a centavos enteros con Math.round', () => {
        expect(bsToCents('15.00')).toBe(1500);
        expect(bsToCents('20.50')).toBe(2050);
        expect(bsToCents('150')).toBe(15000);
        expect(bsToCents(19.99)).toBe(1999);
        expect(bsToCents('0')).toBe(0);
    });

    it('mantiene discount_value sin multiplicar por 100 cuando discount_type es percentage', () => {
        expect(parseDiscountValue('percentage', '15')).toEqual({ valid: true, value: 15 });
        expect(parseDiscountValue('percentage', 1)).toEqual({ valid: true, value: 1 });
        expect(parseDiscountValue('percentage', 100)).toEqual({ valid: true, value: 100 });
    });

    it('rechaza porcentajes fuera de 1-100 o decimales', () => {
        expect(parseDiscountValue('percentage', '0').valid).toBe(false);
        expect(parseDiscountValue('percentage', '101').valid).toBe(false);
        expect(parseDiscountValue('percentage', '15.5').valid).toBe(false);
        expect(parseDiscountValue('percentage', '-5').valid).toBe(false);
    });

    it('convierte a centavos cuando discount_type es fixed y rechaza <= 0', () => {
        expect(parseDiscountValue('fixed', '20.50')).toEqual({ valid: true, value: 2050 });
        expect(parseDiscountValue('fixed', '5')).toEqual({ valid: true, value: 500 });
        expect(parseDiscountValue('fixed', '0').valid).toBe(false);
        expect(parseDiscountValue('fixed', '-10').valid).toBe(false);
    });
});
