import { useQuery } from '@tanstack/react-query';
import {
    getPublicBanners,
    getPublicCategories,
    getPublicProducts,
    searchPredictiveProducts,
    getActiveAutomaticPromotions,
    type CatalogFilters,
} from '../services/storefrontService';

export function usePublicBanners() {
    return useQuery({
        queryKey: ['public-banners'],
        queryFn: getPublicBanners,
        staleTime: 1000 * 60 * 5,
    });
}

export function usePublicCategories() {
    return useQuery({
        queryKey: ['public-categories'],
        queryFn: getPublicCategories,
        staleTime: 1000 * 60 * 10,
    });
}

export function usePublicProducts(filters: CatalogFilters = {}) {
    return useQuery({
        queryKey: ['public-products', filters],
        queryFn: () => getPublicProducts(filters),
        staleTime: 1000 * 60 * 2,
    });
}

export function usePredictiveSearch(term: string) {
    const clean = term.trim();
    return useQuery({
        queryKey: ['predictive-products', clean],
        queryFn: () => searchPredictiveProducts(clean, 6),
        enabled: clean.length >= 2,
        staleTime: 1000 * 60,
    });
}

export function useActiveAutomaticPromotions() {
    return useQuery({
        queryKey: ['public-auto-promotions'],
        queryFn: getActiveAutomaticPromotions,
        staleTime: 1000 * 60 * 2,
    });
}
