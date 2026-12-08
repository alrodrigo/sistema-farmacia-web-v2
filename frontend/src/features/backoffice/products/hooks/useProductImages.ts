import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    getProductImages,
    uploadProductImage,
    setPrimaryProductImage,
    deleteProductImage,
} from '@/features/backoffice/store-admin/services/storeAdminService';
import { toast } from '@/stores/toastStore';

export function useProductImages(productId: string | null) {
    const queryClient = useQueryClient();

    const queryKey = ['product-images', productId];

    const imagesQuery = useQuery({
        queryKey,
        queryFn: () => (productId ? getProductImages(productId) : Promise.resolve([])),
        enabled: Boolean(productId),
        staleTime: 1000 * 60 * 5, // 5 min
    });

    const uploadMutation = useMutation({
        mutationFn: async ({ file, isPrimary }: { file: File; isPrimary?: boolean }) => {
            if (!productId) throw new Error('ID de producto no disponible');
            return uploadProductImage(productId, file, isPrimary);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey });
            queryClient.invalidateQueries({ queryKey: ['products'] });
            toast.success('Fotografía subida a la galería del producto');
        },
        onError: (err: any) => {
            toast.error(err.message || 'Error al subir la fotografía');
        },
    });

    const setPrimaryMutation = useMutation({
        mutationFn: async (imageId: string) => {
            if (!productId) throw new Error('ID de producto no disponible');
            return setPrimaryProductImage(productId, imageId);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey });
            queryClient.invalidateQueries({ queryKey: ['products'] });
            toast.success('Foto establecida como imagen principal del producto');
        },
        onError: (err: any) => {
            toast.error(err.message || 'Error al cambiar foto principal');
        },
    });

    const deleteMutation = useMutation({
        mutationFn: async ({ imageId, imageUrl }: { imageId: string; imageUrl: string }) => {
            if (!productId) throw new Error('ID de producto no disponible');
            return deleteProductImage(productId, imageId, imageUrl);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey });
            queryClient.invalidateQueries({ queryKey: ['products'] });
            toast.info('Fotografía eliminada de la galería');
        },
        onError: (err: any) => {
            toast.error(err.message || 'Error al eliminar la fotografía');
        },
    });

    return {
        images: imagesQuery.data || [],
        isLoading: imagesQuery.isLoading,
        isError: imagesQuery.isError,
        refetch: imagesQuery.refetch,
        uploadMutation,
        setPrimaryMutation,
        deleteMutation,
    };
}
