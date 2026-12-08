import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    getQuoteRequests,
    updateQuoteRequestStatus,
} from '../services/storeAdminService';
import { toast } from '@/stores/toastStore';

export function useQuoteRequests(status?: string) {
    return useQuery({
        queryKey: ['quote-requests', status || 'all'],
        queryFn: () => getQuoteRequests(status),
        refetchInterval: 30000, // Polling suave cada 30s
        staleTime: 1000 * 30,
    });
}

export function useUpdateQuoteMutation() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({
            id,
            updates,
        }: {
            id: string;
            updates: {
                status: 'pending' | 'quoted' | 'contacted' | 'dismissed';
                quoted_total_cents?: number;
                admin_notes?: string;
                attended_by?: string;
            };
        }) => updateQuoteRequestStatus(id, updates),
        onSuccess: (updated) => {
            queryClient.invalidateQueries({ queryKey: ['quote-requests'] });
            if (updated.status === 'quoted') {
                toast.success('Cotización guardada. Ya puedes enviarla por WhatsApp.');
            } else if (updated.status === 'contacted') {
                toast.success('Solicitud marcada como contactada.');
            } else if (updated.status === 'dismissed') {
                toast.info('Solicitud descartada.');
            }
        },
        onError: (err: any) => {
            toast.error(err.message || 'Error al actualizar la solicitud de cotización.');
        },
    });
}
