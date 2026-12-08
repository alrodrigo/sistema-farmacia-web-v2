import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    getOnlineOrders,
    getReceiptSignedUrl,
    approveOnlineOrder,
    rejectOnlineOrder,
    markOnlineOrderDelivered,
    cancelOnlineOrder,
    type OnlineOrdersFilter,
} from '../services/storeAdminService';

/**
 * Hook para consultar pedidos web de la farmacia con filtros y polling reactivo.
 */
export function useOnlineOrders(filters?: OnlineOrdersFilter) {
    return useQuery({
        queryKey: ['online-orders', filters],
        queryFn: () => getOnlineOrders(filters),
        staleTime: 1000 * 15, // 15 segundos
        refetchInterval: 30000, // Revalida cada 30 segundos automáticamente
        refetchOnWindowFocus: true,
    });
}

/**
 * Hook para obtener la URL firmada temporal de un comprobante en bucket privado (order-attachments).
 */
export function useReceiptSignedUrl(receiptUrl?: string | null) {
    return useQuery({
        queryKey: ['receipt-signed-url', receiptUrl],
        queryFn: () => getReceiptSignedUrl(receiptUrl!),
        enabled: Boolean(receiptUrl),
        staleTime: 1000 * 60 * 30, // 30 minutos
    });
}

/**
 * Hook de mutaciones para aprobar o rechazar pedidos web.
 */
export function useOrderActions() {
    const queryClient = useQueryClient();

    const approveMutation = useMutation({
        mutationFn: ({
            orderId,
            userId,
            cashShiftId,
        }: {
            orderId: string;
            userId: string;
            cashShiftId?: string | null;
        }) => approveOnlineOrder(orderId, userId, cashShiftId),
        onSuccess: () => {
            // Invalidar caché de pedidos online
            queryClient.invalidateQueries({ queryKey: ['online-orders'] });
            // Invalidar productos y lotes de inventario debido a la deducción FEFO
            queryClient.invalidateQueries({ queryKey: ['products'] });
            queryClient.invalidateQueries({ queryKey: ['product-batches'] });
            queryClient.invalidateQueries({ queryKey: ['products-catalog'] });
            // Invalidar métricas de ventas y dashboard
            queryClient.invalidateQueries({ queryKey: ['sales'] });
            queryClient.invalidateQueries({ queryKey: ['recent-sales'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
        },
    });

    const rejectMutation = useMutation({
        mutationFn: ({
            orderId,
            userId,
            reason,
        }: {
            orderId: string;
            userId: string;
            reason: string;
        }) => rejectOnlineOrder(orderId, userId, reason),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['online-orders'] });
        },
    });

    const deliverMutation = useMutation({
        mutationFn: (orderId: string) => markOnlineOrderDelivered(orderId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['online-orders'] });
        },
    });

    const cancelMutation = useMutation({
        mutationFn: ({
            orderId,
            userId,
            reason,
        }: {
            orderId: string;
            userId: string;
            reason: string;
        }) => cancelOnlineOrder(orderId, userId, reason),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['online-orders'] });
            queryClient.invalidateQueries({ queryKey: ['products'] });
            queryClient.invalidateQueries({ queryKey: ['product-batches'] });
            queryClient.invalidateQueries({ queryKey: ['products-catalog'] });
            queryClient.invalidateQueries({ queryKey: ['sales'] });
            queryClient.invalidateQueries({ queryKey: ['recent-sales'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
            queryClient.invalidateQueries({ queryKey: ['kardex'] });
        },
    });

    return {
        approveMutation,
        rejectMutation,
        deliverMutation,
        cancelMutation,
    };
}
