import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    getBanners,
    createBanner,
    updateBanner,
    deleteBanner,
    uploadBannerImage,
    getPromotions,
    createPromotion,
    updatePromotion,
    deletePromotion,
    getDeliveryZones,
    createDeliveryZone,
    updateDeliveryZone,
    deleteDeliveryZone,
} from '../services/storeAdminService';
import type { StoreBanner, Promotion, DeliveryZone } from '@/features/storefront/types/ecommerce.types';
import { toast } from '@/stores/toastStore';

// ==============================================================================
// HELPERS PUROS DE CONVERSIÓN MONETARIA Y DESCUENTOS
// ==============================================================================

export function bsToCents(val: string | number): number {
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0) return 0;
    return Math.round(num * 100);
}

export function centsToBsInput(cents: number | null | undefined): string {
    if (cents === null || cents === undefined) return '0.00';
    return (cents / 100).toFixed(2);
}

export function formatBs(cents: number | null | undefined): string {
    if (cents === null || cents === undefined) return 'Bs 0.00';
    return `Bs ${(cents / 100).toFixed(2)}`;
}

/**
 * Valida y transforma el valor de descuento según el tipo seleccionado:
 * - percentage: entero entre 1 y 100 (NO se multiplica por 100).
 * - fixed: mayor a 0, convertido a centavos con Math.round(Number(val) * 100).
 */
export function parseDiscountValue(
    discountType: 'percentage' | 'fixed',
    rawValue: string | number
): { valid: true; value: number } | { valid: false; error: string } {
    const num = Number(rawValue);
    if (!Number.isFinite(num)) {
        return { valid: false, error: 'Ingresa un valor numérico válido para el descuento.' };
    }

    if (discountType === 'percentage') {
        if (!Number.isInteger(num) || num < 1 || num > 100) {
            return {
                valid: false,
                error: 'Para descuento en porcentaje, ingresa un número entero entre 1 y 100.',
            };
        }
        return { valid: true, value: num };
    }

    // fixed (monto fijo en Bs -> centavos)
    if (num <= 0) {
        return {
            valid: false,
            error: 'Para descuento de monto fijo, el valor debe ser mayor a Bs 0.00.',
        };
    }
    return { valid: true, value: Math.round(num * 100) };
}

// ==============================================================================
// 1. BANNERS PUBLICITARIOS
// ==============================================================================

export function useBanners() {
    const queryClient = useQueryClient();

    const query = useQuery({
        queryKey: ['store-banners'],
        queryFn: () => getBanners(true),
        staleTime: 1000 * 60 * 2,
    });

    const createMut = useMutation({
        mutationFn: (banner: Omit<StoreBanner, 'id' | 'created_at'>) => createBanner(banner),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['store-banners'] });
            toast.success('Banner creado exitosamente');
        },
        onError: (err: any) => toast.error(err.message || 'Error al crear banner'),
    });

    const updateMut = useMutation({
        mutationFn: ({
            id,
            updates,
        }: {
            id: string;
            updates: Partial<Omit<StoreBanner, 'id' | 'created_at'>>;
        }) => updateBanner(id, updates),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['store-banners'] });
            toast.success('Banner actualizado');
        },
        onError: (err: any) => toast.error(err.message || 'Error al actualizar banner'),
    });

    const deleteMut = useMutation({
        mutationFn: ({ id, imageUrl }: { id: string; imageUrl?: string }) =>
            deleteBanner(id, imageUrl),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['store-banners'] });
            toast.info('Banner eliminado');
        },
        onError: (err: any) => toast.error(err.message || 'Error al eliminar banner'),
    });

    const uploadImageMut = useMutation({
        mutationFn: (file: File) => uploadBannerImage(file),
        onError: (err: any) => toast.error(err.message || 'Error al subir imagen del banner'),
    });

    return {
        banners: query.data || [],
        isLoading: query.isLoading,
        refetch: query.refetch,
        createMut,
        updateMut,
        deleteMut,
        uploadImageMut,
    };
}

// ==============================================================================
// 2. PROMOCIONES Y CUPONES
// ==============================================================================

export function usePromotions() {
    const queryClient = useQueryClient();

    const query = useQuery({
        queryKey: ['store-promotions'],
        queryFn: () => getPromotions(true),
        staleTime: 1000 * 60 * 2,
    });

    const createMut = useMutation({
        mutationFn: ({
            promo,
            productIds,
        }: {
            promo: Omit<Promotion, 'id' | 'created_at'>;
            productIds?: string[];
        }) => createPromotion(promo, productIds),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['store-promotions'] });
            queryClient.invalidateQueries({ queryKey: ['public-auto-promotions'] });
            toast.success('Promoción / cupón creado exitosamente');
        },
        onError: (err: any) => toast.error(err.message || 'Error al crear promoción'),
    });

    const updateMut = useMutation({
        mutationFn: ({
            id,
            updates,
            productIds,
        }: {
            id: string;
            updates: Partial<Omit<Promotion, 'id' | 'created_at'>>;
            productIds?: string[];
        }) => updatePromotion(id, updates, productIds),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['store-promotions'] });
            queryClient.invalidateQueries({ queryKey: ['public-auto-promotions'] });
            toast.success('Promoción actualizada');
        },
        onError: (err: any) => toast.error(err.message || 'Error al actualizar promoción'),
    });

    const deleteMut = useMutation({
        mutationFn: (id: string) => deletePromotion(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['store-promotions'] });
            queryClient.invalidateQueries({ queryKey: ['public-auto-promotions'] });
            toast.info('Promoción eliminada');
        },
        onError: (err: any) => toast.error(err.message || 'Error al eliminar promoción'),
    });

    return {
        promotions: query.data || [],
        isLoading: query.isLoading,
        refetch: query.refetch,
        createMut,
        updateMut,
        deleteMut,
    };
}

// ==============================================================================
// 3. ZONAS DE DELIVERY (LA PAZ)
// ==============================================================================

export function useDeliveryZones() {
    const queryClient = useQueryClient();

    const query = useQuery({
        queryKey: ['delivery-zones'],
        queryFn: () => getDeliveryZones(true),
        staleTime: 1000 * 60 * 2,
    });

    const createMut = useMutation({
        mutationFn: (zone: Omit<DeliveryZone, 'id' | 'created_at'>) => createDeliveryZone(zone),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['delivery-zones'] });
            toast.success('Zona de delivery creada');
        },
        onError: (err: any) => toast.error(err.message || 'Error al crear zona'),
    });

    const updateMut = useMutation({
        mutationFn: ({
            id,
            updates,
        }: {
            id: string;
            updates: Partial<Omit<DeliveryZone, 'id' | 'created_at'>>;
        }) => updateDeliveryZone(id, updates),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['delivery-zones'] });
            toast.success('Zona de delivery actualizada');
        },
        onError: (err: any) => toast.error(err.message || 'Error al actualizar zona'),
    });

    const deleteMut = useMutation({
        mutationFn: (id: string) => deleteDeliveryZone(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['delivery-zones'] });
            toast.info('Zona de delivery eliminada');
        },
        onError: (err: any) => toast.error(err.message || 'Error al eliminar zona'),
    });

    return {
        zones: query.data || [],
        isLoading: query.isLoading,
        refetch: query.refetch,
        createMut,
        updateMut,
        deleteMut,
    };
}
