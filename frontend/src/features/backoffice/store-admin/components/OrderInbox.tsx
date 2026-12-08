import { useState, useMemo } from 'react';
import { useAuthStore } from '@/stores/authStore';
import { useHasPermission } from '@/features/backoffice/users/hooks/usePermissions';
import { toast } from '@/stores/toastStore';
import { useOnlineOrders, useReceiptSignedUrl, useOrderActions } from '../hooks/useOnlineOrders';
import { StoreAdminError } from '../services/storeAdminService';
import type { OrderStatus } from '@/features/storefront/types/ecommerce.types';

// Helper para formatear centavos a Bolivianos
function formatBs(cents: number | null | undefined): string {
    if (cents === null || cents === undefined) return 'Bs 0.00';
    return `Bs ${(cents / 100).toFixed(2)}`;
}

// Helper para formatear fecha en hora boliviana
function formatDateTime(isoString: string): string {
    try {
        const date = new Date(isoString);
        return date.toLocaleDateString('es-BO', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch {
        return isoString;
    }
}

// Helper para limpiar el número telefónico de Bolivia
function getCleanBoliviaPhone(phone: string): string {
    const digits = (phone || '').replace(/\D/g, '');
    if (digits.startsWith('591')) {
        return digits.slice(3);
    }
    return digits;
}

// Configuración visual de badges de estado
const STATUS_CONFIG: Record<OrderStatus, { label: string; bg: string; text: string; icon: string }> = {
    pending_payment: {
        label: 'Pendiente de Pago',
        bg: 'bg-amber-500/10 border-amber-500/30',
        text: 'text-amber-600',
        icon: 'pending',
    },
    pending_verification: {
        label: 'Pago por Verificar',
        bg: 'bg-amber-500/15 border-amber-500/40 animate-pulse',
        text: 'text-amber-700 font-bold',
        icon: 'fact_check',
    },
    confirmed: {
        label: 'Pago Verificado',
        bg: 'bg-blue-500/10 border-blue-500/30',
        text: 'text-blue-600 font-bold',
        icon: 'verified',
    },
    preparing: {
        label: 'En Preparación',
        bg: 'bg-indigo-500/10 border-indigo-500/30',
        text: 'text-indigo-600',
        icon: 'inventory',
    },
    ready_for_pickup: {
        label: 'Listo para Retiro',
        bg: 'bg-teal-500/10 border-teal-500/30',
        text: 'text-teal-600 font-bold',
        icon: 'storefront',
    },
    out_for_delivery: {
        label: 'En Camino (Delivery)',
        bg: 'bg-purple-500/10 border-purple-500/30',
        text: 'text-purple-600 font-bold',
        icon: 'moped',
    },
    delivered: {
        label: 'Entregado / Despachado',
        bg: 'bg-emerald-500/10 border-emerald-500/30',
        text: 'text-emerald-600 font-bold',
        icon: 'task_alt',
    },
    cancelled: {
        label: 'Cancelado / Rechazado',
        bg: 'bg-rose-500/10 border-rose-500/30',
        text: 'text-rose-600 font-bold',
        icon: 'cancel',
    },
};

export default function OrderInbox() {
    const { user } = useAuthStore();
    const canManageOrders = useHasPermission('ecommerce:manage_orders');

    // Filtros de navegación
    const [selectedStatus, setSelectedStatus] = useState<OrderStatus | 'all'>('pending_verification');
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

    // Modales y estados de acción
    const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
    const [reasonModalMode, setReasonModalMode] = useState<'reject' | 'cancel'>('reject');
    const [rejectionReason, setRejectionReason] = useState('');
    const [isReceiptZoomOpen, setIsReceiptZoomOpen] = useState(false);
    const [stockAlertError, setStockAlertError] = useState<{ message: string; rawMsg?: string } | null>(null);

    // Consulta de pedidos con React Query
    const { data: orders = [], isLoading, isFetching, refetch } = useOnlineOrders({
        status: selectedStatus === 'all' ? undefined : selectedStatus,
        searchTerm,
    });

    // Mutaciones para aprobar / rechazar / entregar / anular
    const { approveMutation, rejectMutation, deliverMutation, cancelMutation } = useOrderActions();

    // Pedido actualmente seleccionado
    const selectedOrder = useMemo(() => {
        if (!selectedOrderId && orders.length > 0) {
            return orders[0];
        }
        return orders.find((o) => o.id === selectedOrderId) || null;
    }, [orders, selectedOrderId]);

    // Carga perezosa (lazy load) de URL firmada del comprobante para el pedido seleccionado
    const {
        data: receiptSignedUrl,
        isLoading: isLoadingReceipt,
        isError: isReceiptError,
    } = useReceiptSignedUrl(selectedOrder?.payment_receipt_url);

    // Conteo por estado para los tabs
    const counts = useMemo(() => {
        const porVerificar = orders.filter((o) => o.status === 'pending_verification').length;
        return { porVerificar, total: orders.length };
    }, [orders]);

    // Handler: Aprobar Pedido
    const handleApprove = () => {
        if (!selectedOrder || !user?.id || !canManageOrders) return;
        setStockAlertError(null);

        approveMutation.mutate(
            {
                orderId: selectedOrder.id,
                userId: user.id,
                cashShiftId: null, // Venta web no requiere turno de caja activo físico
            },
            {
                onSuccess: () => {
                    toast.success(
                        `Pedido #${selectedOrder.order_number} aprobado exitosamente. Stock descontado según FEFO.`,
                        'Pedido Confirmado'
                    );
                },
                onError: (err: any) => {
                    if (err instanceof StoreAdminError && err.code === 'OUT_OF_STOCK') {
                        setStockAlertError({
                            message: err.message,
                            rawMsg: err.rawMessage,
                        });
                        toast.error(
                            'Stock insuficiente en inventario para aprobar este pedido.',
                            'Sin Existencias FEFO'
                        );
                    } else {
                        toast.error(err.message || 'Error al aprobar el pedido', 'Error');
                    }
                },
            }
        );
    };

    // Handler: Rechazar o Anular/Devolver Pedido
    const handleRejectSubmit = () => {
        if (!selectedOrder || !user?.id || !canManageOrders) return;
        const reason = rejectionReason.trim();
        if (!reason || reason.length < 3) {
            toast.warning('Ingresa un motivo claro (mínimo 3 caracteres).');
            return;
        }

        if (reasonModalMode === 'cancel') {
            cancelMutation.mutate(
                {
                    orderId: selectedOrder.id,
                    userId: user.id,
                    reason,
                },
                {
                    onSuccess: () => {
                        toast.success(
                            `Pedido #${selectedOrder.order_number} anulado y stock FEFO revertido al inventario.`,
                            'Pedido Anulado'
                        );
                        setIsRejectModalOpen(false);
                        setRejectionReason('');
                    },
                    onError: (err: any) => {
                        toast.error(err.message || 'Error al anular el pedido.', 'Error');
                    },
                }
            );
            return;
        }

        rejectMutation.mutate(
            {
                orderId: selectedOrder.id,
                userId: user.id,
                reason,
            },
            {
                onSuccess: () => {
                    toast.success(`El pedido #${selectedOrder.order_number} ha sido rechazado.`, 'Pedido Rechazado');
                    setIsRejectModalOpen(false);
                    setRejectionReason('');
                },
                onError: (err: any) => {
                    toast.error(err.message || 'Error al rechazar el pedido.', 'Error');
                },
            }
        );
    };

    // Handler: Marcar como Entregado (confirmed -> delivered)
    const handleMarkDelivered = () => {
        if (!selectedOrder || !canManageOrders) return;
        deliverMutation.mutate(selectedOrder.id, {
            onSuccess: () => {
                toast.success(
                    `Pedido #${selectedOrder.order_number} marcado como entregado.`,
                    'Entrega Completada'
                );
            },
            onError: (err: any) => {
                toast.error(err.message || 'No se pudo marcar como entregado.', 'Error');
            },
        });
    };

    // Generar enlace dinámico de WhatsApp para coordinar devolución por falta de stock
    const whatsappRefundUrl = useMemo(() => {
        if (!selectedOrder) return '';
        const phone = getCleanBoliviaPhone(selectedOrder.customer_phone);
        const text = encodeURIComponent(
            `Hola ${selectedOrder.customer_name}, te saludamos de la Farmacia.\n` +
            `Te escribimos respecto a tu pedido #${selectedOrder.order_number}. Lamentablemente uno de los medicamentos solicitados acaba de agotarse en nuestro inventario.\n` +
            `Por favor facilítanos tus datos bancarios para realizarte la devolución inmediata del monto transferido (${formatBs(selectedOrder.total_cents)}) o coordinar un producto sustituto. ¡Disculpa los inconvenientes!`
        );
        return `https://wa.me/591${phone}?text=${text}`;
    }, [selectedOrder]);

    return (
        <div className="h-[calc(100vh-4rem)] flex flex-col bg-background text-on-surface overflow-hidden">
            {/* BARRA SUPERIOR / HEADER */}
            <div className="border-b border-surface-container bg-surface-container-lowest px-6 py-4 flex flex-wrap items-center justify-between gap-4 shrink-0 shadow-xs">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-xs">
                        <span className="material-symbols-outlined text-[24px]">shopping_cart_checkout</span>
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-base font-black text-on-surface tracking-tight">
                                Bandeja de Pedidos Web
                            </h1>
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary">
                                E-Commerce
                            </span>
                        </div>
                        <p className="text-xs text-secondary">
                            Auditoría de comprobantes QR, verificación de pagos bancarios y despacho FEFO
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={() => refetch()}
                        disabled={isFetching}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-surface-container hover:bg-surface-container-low text-xs font-semibold text-secondary transition-all cursor-pointer"
                        title="Actualizar bandeja de pedidos"
                    >
                        <span className={`material-symbols-outlined text-[16px] ${isFetching ? 'animate-spin' : ''}`}>
                            refresh
                        </span>
                        <span>{isFetching ? 'Actualizando...' : 'Refrescar'}</span>
                    </button>
                </div>
            </div>

            {/* CONTENIDO PRINCIPAL: MAESTRO - DETALLE */}
            <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
                {/* ============================================================== */}
                {/* PANEL MAESTRO (IZQUIERDA): LISTA Y FILTROS                    */}
                {/* ============================================================== */}
                <div className="w-full lg:w-[420px] border-r border-surface-container bg-surface-container-lowest flex flex-col shrink-0 overflow-hidden">
                    {/* Filtros de Pestañas (Tabs) */}
                    <div className="p-3 border-b border-surface-container space-y-2.5">
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                            <button
                                type="button"
                                onClick={() => setSelectedStatus('pending_verification')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                                    selectedStatus === 'pending_verification'
                                        ? 'bg-amber-500 text-white shadow-xs'
                                        : 'bg-surface-container-low text-secondary hover:text-on-surface'
                                }`}
                            >
                                <span className="material-symbols-outlined text-[15px]">fact_check</span>
                                <span>Por Verificar</span>
                                {counts.porVerificar > 0 && (
                                    <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={() => setSelectedStatus('confirmed')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                                    selectedStatus === 'confirmed'
                                        ? 'bg-primary text-white shadow-xs'
                                        : 'bg-surface-container-low text-secondary hover:text-on-surface'
                                }`}
                            >
                                <span className="material-symbols-outlined text-[15px]">verified</span>
                                <span>Confirmados</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setSelectedStatus('delivered')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                                    selectedStatus === 'delivered'
                                        ? 'bg-emerald-600 text-white shadow-xs'
                                        : 'bg-surface-container-low text-secondary hover:text-on-surface'
                                }`}
                            >
                                <span className="material-symbols-outlined text-[15px]">task_alt</span>
                                <span>Entregados</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setSelectedStatus('cancelled')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                                    selectedStatus === 'cancelled'
                                        ? 'bg-rose-600 text-white shadow-xs'
                                        : 'bg-surface-container-low text-secondary hover:text-on-surface'
                                }`}
                            >
                                <span className="material-symbols-outlined text-[15px]">cancel</span>
                                <span>Rechazados</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setSelectedStatus('all')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                                    selectedStatus === 'all'
                                        ? 'bg-on-surface text-surface shadow-xs'
                                        : 'bg-surface-container-low text-secondary hover:text-on-surface'
                                }`}
                            >
                                <span>Todos</span>
                            </button>
                        </div>

                        {/* Buscador de pedidos */}
                        <div className="relative">
                            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-secondary text-[18px]">
                                search
                            </span>
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Buscar por # de pedido, cliente o celular..."
                                className="w-full pl-9 pr-8 py-2 bg-surface-container-low rounded-xl border border-surface-container text-xs text-on-surface placeholder:text-secondary focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary font-medium transition-all"
                            />
                            {searchTerm && (
                                <button
                                    type="button"
                                    onClick={() => setSearchTerm('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-secondary hover:text-on-surface"
                                >
                                    <span className="material-symbols-outlined text-sm">close</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Lista de Órdenes */}
                    <div className="flex-1 overflow-y-auto divide-y divide-surface-container">
                        {isLoading ? (
                            <div className="p-8 text-center text-secondary space-y-2">
                                <span className="material-symbols-outlined text-3xl animate-spin text-primary">
                                    progress_activity
                                </span>
                                <p className="text-xs">Cargando pedidos online...</p>
                            </div>
                        ) : orders.length === 0 ? (
                            <div className="p-8 text-center text-secondary space-y-2">
                                <div className="w-12 h-12 mx-auto rounded-2xl bg-surface-container-low flex items-center justify-center text-secondary">
                                    <span className="material-symbols-outlined text-2xl">inbox</span>
                                </div>
                                <p className="text-xs font-semibold text-on-surface">No se encontraron pedidos</p>
                                <p className="text-[11px]">
                                    {selectedStatus === 'pending_verification'
                                        ? 'No hay pagos pendientes de verificación en este momento.'
                                        : 'No hay pedidos que coincidan con los filtros seleccionados.'}
                                </p>
                            </div>
                        ) : (
                            orders.map((order) => {
                                const isSelected = selectedOrder?.id === order.id;
                                const statusMeta = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending_payment;

                                return (
                                    <button
                                        key={order.id}
                                        type="button"
                                        onClick={() => {
                                            setSelectedOrderId(order.id);
                                            setStockAlertError(null);
                                        }}
                                        className={`w-full p-4 text-left transition-all cursor-pointer flex flex-col gap-2 relative ${
                                            isSelected
                                                ? 'bg-primary/5 border-l-4 border-primary'
                                                : 'hover:bg-surface-container-low'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-mono font-bold text-xs text-on-surface">
                                                #{order.order_number}
                                            </span>
                                            <span className="text-[10px] text-secondary">
                                                {formatDateTime(order.created_at)}
                                            </span>
                                        </div>

                                        <div className="flex items-center justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="text-xs font-bold text-on-surface truncate">
                                                    {order.customer_name}
                                                </p>
                                                <p className="text-[11px] text-secondary flex items-center gap-1">
                                                    <span className="material-symbols-outlined text-[13px]">call</span>
                                                    <span>{order.customer_phone}</span>
                                                </p>
                                            </div>

                                            <div className="text-right shrink-0">
                                                <p className="text-xs font-black text-primary">
                                                    {formatBs(order.total_cents)}
                                                </p>
                                                <span className="text-[10px] text-secondary font-medium">
                                                    {order.items?.length || 0} {order.items?.length === 1 ? 'producto' : 'productos'}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-surface-container/60">
                                            <div className="flex items-center gap-1 text-[10px] text-secondary font-medium">
                                                <span className="material-symbols-outlined text-[14px]">
                                                    {order.delivery_type === 'delivery' ? 'local_shipping' : 'storefront'}
                                                </span>
                                                <span>
                                                    {order.delivery_type === 'delivery' ? 'Delivery a Domicilio' : 'Retiro en Farmacia'}
                                                </span>
                                            </div>

                                            <span
                                                className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border ${statusMeta.bg} ${statusMeta.text}`}
                                            >
                                                <span className="material-symbols-outlined text-[12px]">
                                                    {statusMeta.icon}
                                                </span>
                                                <span>{statusMeta.label}</span>
                                            </span>
                                        </div>
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* ============================================================== */}
                {/* PANEL DETALLE (DERECHA): AUDITORÍA Y ACCIONES                 */}
                {/* ============================================================== */}
                <div className="flex-1 bg-surface-container-low overflow-y-auto p-4 md:p-6">
                    {!selectedOrder ? (
                        <div className="h-full flex flex-col items-center justify-center text-center p-8 text-secondary space-y-3">
                            <div className="w-16 h-16 rounded-3xl bg-surface-container flex items-center justify-center text-secondary">
                                <span className="material-symbols-outlined text-3xl">receipt_long</span>
                            </div>
                            <h3 className="text-sm font-bold text-on-surface">Ningún pedido seleccionado</h3>
                            <p className="text-xs max-w-sm">
                                Selecciona un pedido de la lista izquierda para verificar su comprobante bancario QR, inspeccionar stock y autorizar el despacho.
                            </p>
                        </div>
                    ) : (
                        <div className="max-w-4xl mx-auto space-y-6">
                            {/* ALERTA DE STOCK INSUFICIENTE (FEFO) CON ENLACE DIRECTO A WHATSAPP */}
                            {stockAlertError && (
                                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 shadow-sm animate-shake">
                                    <div className="flex items-start gap-3">
                                        <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                                            <span className="material-symbols-outlined text-[20px]">error</span>
                                        </div>
                                        <div className="flex-1 space-y-1">
                                            <h4 className="text-xs font-black uppercase tracking-wide text-rose-800">
                                                Falta de Stock en Mostrador (Lógica FEFO)
                                            </h4>
                                            <p className="text-xs text-rose-700 leading-relaxed">
                                                No es posible aprobar el pedido porque las existencias reales en inventario cambiaron y no alcanzan para cubrir la cantidad solicitada.
                                            </p>
                                            {stockAlertError.rawMsg && (
                                                <p className="text-[11px] font-mono text-rose-600/80 bg-rose-100/50 p-2 rounded-lg">
                                                    {stockAlertError.rawMsg}
                                                </p>
                                            )}

                                            <div className="pt-2">
                                                <a
                                                    href={whatsappRefundUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
                                                >
                                                    <span className="material-symbols-outlined text-[16px]">chat</span>
                                                    <span>Coordinar Devolución por WhatsApp</span>
                                                </a>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* CABECERA DEL PEDIDO Y ACCIONES PRINCIPALES */}
                            <div className="bg-surface-container-lowest p-6 rounded-3xl border border-surface-container shadow-xs space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-surface-container pb-4">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h2 className="text-lg font-black text-on-surface font-mono">
                                                #{selectedOrder.order_number}
                                            </h2>
                                            <span
                                                className={`inline-flex items-center gap-1 text-[11px] px-3 py-1 rounded-full border ${
                                                    STATUS_CONFIG[selectedOrder.status]?.bg || ''
                                                } ${STATUS_CONFIG[selectedOrder.status]?.text || ''}`}
                                            >
                                                <span className="material-symbols-outlined text-[14px]">
                                                    {STATUS_CONFIG[selectedOrder.status]?.icon}
                                                </span>
                                                <span>{STATUS_CONFIG[selectedOrder.status]?.label}</span>
                                            </span>
                                        </div>
                                        <p className="text-xs text-secondary mt-0.5">
                                            Registrado el {formatDateTime(selectedOrder.created_at)}
                                        </p>
                                    </div>

                                    {/* BOTONES DE ACCIÓN (Aprobar / Rechazar) */}
                                    {selectedOrder.status === 'pending_verification' && (
                                        canManageOrders ? (
                                            <div className="flex items-center gap-2.5">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setReasonModalMode('reject');
                                                        setRejectionReason('');
                                                        setIsRejectModalOpen(true);
                                                    }}
                                                    disabled={approveMutation.isPending || rejectMutation.isPending}
                                                    className="px-4 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
                                                >
                                                    Rechazar Pedido
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={handleApprove}
                                                    disabled={approveMutation.isPending || rejectMutation.isPending}
                                                    className="flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition-all disabled:opacity-50 shadow-md shadow-emerald-600/20 active:scale-95 cursor-pointer"
                                                >
                                                    {approveMutation.isPending ? (
                                                        <>
                                                            <span className="material-symbols-outlined text-[16px] animate-spin">
                                                                progress_activity
                                                            </span>
                                                            <span>Aprobando y Descontando Stock...</span>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <span className="material-symbols-outlined text-[16px]">
                                                                check_circle
                                                            </span>
                                                            <span>Aprobar Pago & Despachar</span>
                                                        </>
                                                    )}
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-container border border-surface-container text-xs text-secondary font-medium">
                                                <span className="material-symbols-outlined text-[16px]">visibility</span>
                                                <span>Modo solo lectura (sin permiso de aprobación)</span>
                                            </div>
                                        )
                                    )}

                                    {/* BOTONES DE CICLO DE VIDA POST-APROBACIÓN (Entregar / Anular-Devolver) */}
                                    {(selectedOrder.status === 'confirmed' || selectedOrder.status === 'delivered') &&
                                        canManageOrders && (
                                            <div className="flex flex-wrap items-center gap-2.5">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setReasonModalMode('cancel');
                                                        setRejectionReason('');
                                                        setIsRejectModalOpen(true);
                                                    }}
                                                    disabled={deliverMutation.isPending || cancelMutation.isPending}
                                                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
                                                >
                                                    <span className="material-symbols-outlined text-[16px]">undo</span>
                                                    <span>Anular / Devolver Pedido</span>
                                                </button>

                                                {selectedOrder.status === 'confirmed' && (
                                                    <button
                                                        type="button"
                                                        onClick={handleMarkDelivered}
                                                        disabled={deliverMutation.isPending || cancelMutation.isPending}
                                                        className="flex items-center gap-2 px-5 py-2 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-black transition-all disabled:opacity-50 shadow-sm active:scale-95 cursor-pointer"
                                                    >
                                                        <span className="material-symbols-outlined text-[16px]">
                                                            {deliverMutation.isPending ? 'progress_activity' : 'task_alt'}
                                                        </span>
                                                        <span>
                                                            {deliverMutation.isPending ? 'Actualizando...' : 'Marcar como Entregado'}
                                                        </span>
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                </div>

                                {/* MOTIVO DE RECHAZO (SI FUE RECHAZADO PREVIAMENTE) */}
                                {selectedOrder.rejection_reason && (
                                    <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1">
                                        <div className="flex items-center gap-1.5 font-bold text-rose-800">
                                            <span className="material-symbols-outlined text-sm">cancel</span>
                                            <span>Pedido Rechazado</span>
                                        </div>
                                        <p className="text-[11px] leading-relaxed">
                                            <strong>Motivo:</strong> {selectedOrder.rejection_reason}
                                        </p>
                                        {selectedOrder.verified_at && (
                                            <p className="text-[10px] text-rose-700/80">
                                                Fecha de rechazo: {formatDateTime(selectedOrder.verified_at)}
                                            </p>
                                        )}
                                    </div>
                                )}

                                {/* GRILLA DE DATOS DEL CLIENTE Y ENTREGA */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                                    {/* Datos del Cliente */}
                                    <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="font-bold text-[11px] text-secondary uppercase tracking-wider">
                                                Datos del Comprador
                                            </span>
                                            <a
                                                href={`https://wa.me/591${getCleanBoliviaPhone(selectedOrder.customer_phone)}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-[11px] text-emerald-600 hover:text-emerald-700 font-bold"
                                            >
                                                <span className="material-symbols-outlined text-[14px]">chat</span>
                                                <span>WhatsApp</span>
                                            </a>
                                        </div>
                                        <p className="font-black text-sm text-on-surface">
                                            {selectedOrder.customer_name}
                                        </p>
                                        <div className="text-[11px] text-secondary space-y-1">
                                            <p className="flex items-center gap-1.5">
                                                <span className="material-symbols-outlined text-[14px]">call</span>
                                                <span className="font-medium">{selectedOrder.customer_phone}</span>
                                            </p>
                                            {selectedOrder.client_nit && (
                                                <p className="flex items-center gap-1.5">
                                                    <span className="material-symbols-outlined text-[14px]">badge</span>
                                                    <span>
                                                        NIT/CI: <strong>{selectedOrder.client_nit}</strong> ({selectedOrder.client_business_name || 'Sin Razón Social'})
                                                    </span>
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    {/* Modalidad de Entrega */}
                                    <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container space-y-2">
                                        <span className="font-bold text-[11px] text-secondary uppercase tracking-wider">
                                            Destino & Logística
                                        </span>
                                        <div className="flex items-center gap-2">
                                            <span className="material-symbols-outlined text-primary text-[20px]">
                                                {selectedOrder.delivery_type === 'delivery' ? 'local_shipping' : 'storefront'}
                                            </span>
                                            <p className="font-black text-sm text-on-surface">
                                                {selectedOrder.delivery_type === 'delivery'
                                                    ? 'Envío a Domicilio'
                                                    : 'Retiro en Sucursal de la Farmacia'}
                                            </p>
                                        </div>
                                        <div className="text-[11px] text-secondary space-y-1">
                                            {selectedOrder.delivery_type === 'delivery' ? (
                                                <>
                                                    <p className="leading-relaxed">
                                                        <strong>Dirección:</strong> {selectedOrder.delivery_address || 'No especificada'}
                                                    </p>
                                                    {selectedOrder.delivery_notes && (
                                                        <p className="italic text-on-surface/80">
                                                            <strong>Instrucciones:</strong> {selectedOrder.delivery_notes}
                                                        </p>
                                                    )}
                                                </>
                                            ) : (
                                                <p className="text-secondary">
                                                    El cliente pasará a retirar los medicamentos directamente por ventanilla.
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* SECCIÓN COMPROBANTE BANCARIO QR (CARGA PEREZOSA / LAZY LOAD) */}
                            <div className="bg-surface-container-lowest p-6 rounded-3xl border border-surface-container shadow-xs space-y-4">
                                <div className="flex items-center justify-between border-b border-surface-container pb-3">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                                            <span className="material-symbols-outlined text-[18px]">receipt</span>
                                        </div>
                                        <div>
                                            <h3 className="text-xs font-black uppercase tracking-wider text-on-surface">
                                                Comprobante de Pago Bancario (QR)
                                            </h3>
                                            <p className="text-[11px] text-secondary">
                                                Verifica la coincidencia del monto transferido antes de aprobar la salida de fármacos
                                            </p>
                                        </div>
                                    </div>

                                    {receiptSignedUrl && (
                                        <button
                                            type="button"
                                            onClick={() => setIsReceiptZoomOpen(true)}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-surface-container hover:bg-surface-container-low text-xs font-bold text-primary transition-all cursor-pointer"
                                        >
                                            <span className="material-symbols-outlined text-[15px]">zoom_in</span>
                                            <span>Ampliar Comprobante</span>
                                        </button>
                                    )}
                                </div>

                                {selectedOrder.payment_receipt_url ? (
                                    isLoadingReceipt ? (
                                        <div className="p-8 text-center text-secondary space-y-2">
                                            <span className="material-symbols-outlined text-2xl animate-spin text-primary">
                                                progress_activity
                                            </span>
                                            <p className="text-xs">Generando acceso seguro al comprobante bancario...</p>
                                        </div>
                                    ) : isReceiptError || !receiptSignedUrl ? (
                                        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                                            No se pudo cargar la imagen del comprobante o el enlace expiró. Intenta refrescar la vista.
                                        </div>
                                    ) : (
                                        <div className="flex flex-col md:flex-row items-center gap-4 p-3 bg-surface-container-low rounded-2xl border border-surface-container">
                                            <div
                                                onClick={() => setIsReceiptZoomOpen(true)}
                                                className="w-full md:w-48 h-48 rounded-xl overflow-hidden bg-black/5 border border-surface-container shrink-0 flex items-center justify-center cursor-pointer group relative shadow-inner"
                                            >
                                                <img
                                                    src={receiptSignedUrl}
                                                    alt="Comprobante de pago"
                                                    className="w-full h-full object-contain transition-transform group-hover:scale-105"
                                                />
                                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity font-bold text-xs gap-1">
                                                    <span className="material-symbols-outlined text-sm">fullscreen</span>
                                                    <span>Ver Grande</span>
                                                </div>
                                            </div>

                                            <div className="space-y-2 text-xs flex-1">
                                                <div className="flex items-center gap-2">
                                                    <span className="material-symbols-outlined text-emerald-600 text-[18px]">
                                                        check_circle
                                                    </span>
                                                    <span className="font-bold text-on-surface">
                                                        Comprobante de transferencia adjunto
                                                    </span>
                                                </div>
                                                <p className="text-[11px] text-secondary leading-relaxed">
                                                    Verifica en tu banca móvil (Banco Unión, BCP, BNB, BancoSol, etc.) que la transferencia por <strong>{formatBs(selectedOrder.total_cents)}</strong> figure como acreditada antes de liberar el pedido.
                                                </p>
                                                <div className="pt-1">
                                                    <a
                                                        href={receiptSignedUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline font-bold"
                                                    >
                                                        <span>Abrir archivo en pestaña nueva</span>
                                                        <span className="material-symbols-outlined text-[13px]">open_in_new</span>
                                                    </a>
                                                </div>
                                            </div>
                                        </div>
                                    )
                                ) : (
                                    <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container text-xs text-secondary text-center">
                                        El cliente aún no ha subido el comprobante de transferencia bancaria para este pedido.
                                    </div>
                                )}
                            </div>

                            {/* TABLA DE PRODUCTOS SOLICITADOS */}
                            <div className="bg-surface-container-lowest p-6 rounded-3xl border border-surface-container shadow-xs space-y-4">
                                <div className="flex items-center justify-between border-b border-surface-container pb-3">
                                    <h3 className="text-xs font-black uppercase tracking-wider text-on-surface">
                                        Medicamentos Solicitados
                                    </h3>
                                    <span className="text-xs text-secondary font-medium">
                                        {selectedOrder.items?.length || 0} ítems en orden
                                    </span>
                                </div>

                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs">
                                        <thead>
                                            <tr className="border-b border-surface-container text-secondary text-[11px]">
                                                <th className="pb-2 font-bold">Medicamento</th>
                                                <th className="pb-2 font-bold text-center">Cant. Pedida</th>
                                                <th className="pb-2 font-bold text-center">Stock Actual</th>
                                                <th className="pb-2 font-bold text-right">Precio Unit.</th>
                                                <th className="pb-2 font-bold text-right">Subtotal</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-surface-container/60">
                                            {(selectedOrder.items || []).map((item) => {
                                                const hasStockAlert =
                                                    item.current_stock !== undefined && item.current_stock < item.quantity;

                                                return (
                                                    <tr key={item.id} className="hover:bg-surface-container-low/50">
                                                        <td className="py-3">
                                                            <p className="font-bold text-on-surface">
                                                                {item.product_name || 'Medicamento'}
                                                            </p>
                                                            {item.sku && (
                                                                <span className="text-[10px] text-secondary font-mono">
                                                                    SKU: {item.sku}
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="py-3 text-center font-bold text-on-surface">
                                                            {item.quantity}
                                                        </td>
                                                        <td className="py-3 text-center">
                                                            {item.current_stock !== undefined ? (
                                                                <span
                                                                    className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                                        hasStockAlert
                                                                            ? 'bg-rose-100 text-rose-700 font-black animate-pulse'
                                                                            : 'bg-surface-container-high text-secondary'
                                                                    }`}
                                                                >
                                                                    {item.current_stock} disp.
                                                                </span>
                                                            ) : (
                                                                <span className="text-secondary">-</span>
                                                            )}
                                                        </td>
                                                        <td className="py-3 text-right text-secondary">
                                                            {formatBs(item.unit_price_cents)}
                                                        </td>
                                                        <td className="py-3 text-right font-black text-on-surface">
                                                            {formatBs(item.subtotal_cents)}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>

                                {/* DESGLOSE ECONÓMICO FINAL */}
                                <div className="border-t border-surface-container pt-4 flex justify-end">
                                    <div className="w-full md:w-72 space-y-2 text-xs">
                                        <div className="flex justify-between text-secondary">
                                            <span>Subtotal Medicamentos:</span>
                                            <span className="font-semibold text-on-surface">
                                                {formatBs(selectedOrder.subtotal_cents)}
                                            </span>
                                        </div>
                                        <div className="flex justify-between text-secondary">
                                            <span>Costo de Envío:</span>
                                            <span className="font-semibold text-on-surface">
                                                {formatBs(selectedOrder.delivery_fee_cents)}
                                            </span>
                                        </div>
                                        {selectedOrder.discount_cents > 0 && (
                                            <div className="flex justify-between text-emerald-600 font-semibold">
                                                <span>Descuento / Cupón:</span>
                                                <span>-{formatBs(selectedOrder.discount_cents)}</span>
                                            </div>
                                        )}
                                        <div className="border-t border-surface-container pt-2 flex justify-between items-baseline font-black">
                                            <span className="text-sm text-on-surface">Total Cobrado:</span>
                                            <span className="text-base text-primary">
                                                {formatBs(selectedOrder.total_cents)}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* MODAL DE RECHAZO DE PEDIDO */}
            {isRejectModalOpen && selectedOrder && canManageOrders && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-modal-backdrop">
                    <div className="bg-surface-container-lowest max-w-md w-full rounded-3xl p-6 border border-surface-container shadow-2xl space-y-4">
                        <div className="flex items-center gap-3 border-b border-surface-container pb-3">
                            <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
                                <span className="material-symbols-outlined text-[20px]">cancel</span>
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-on-surface">
                                    {reasonModalMode === 'cancel'
                                        ? `Anular / Devolver Pedido #${selectedOrder.order_number}`
                                        : `Rechazar Pedido #${selectedOrder.order_number}`}
                                </h3>
                                <p className="text-[11px] text-secondary">
                                    {reasonModalMode === 'cancel'
                                        ? 'Se revertirá automáticamente el stock FEFO al inventario y se registrará en Kardex.'
                                        : 'Indica la razón formal del rechazo para registro del cliente'}
                                </p>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-bold text-on-surface">
                                Motivo obligatorio del rechazo *
                            </label>
                            <textarea
                                value={rejectionReason}
                                onChange={(e) => setRejectionReason(e.target.value)}
                                rows={3}
                                placeholder="Ej: El monto del comprobante no coincide con el total, o la cuenta bancaria de origen no pertenece al cliente..."
                                className="w-full p-3 bg-surface-container-low rounded-xl border border-surface-container text-xs text-on-surface placeholder:text-secondary focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 font-medium"
                            />

                            {/* Opciones rápidas de motivo */}
                            <div className="space-y-1 pt-1">
                                <span className="text-[10px] text-secondary font-bold">Motivos rápidos:</span>
                                <div className="flex flex-wrap gap-1.5">
                                    {[
                                        'Comprobante ilegible o adulterado',
                                        'Monto transferido no coincide con el total',
                                        'Fondos no acreditados en la cuenta',
                                        'Sin stock disponible',
                                    ].map((preset) => (
                                        <button
                                            key={preset}
                                            type="button"
                                            onClick={() => setRejectionReason(preset)}
                                            className="text-[10px] px-2.5 py-1 rounded-lg bg-surface-container-high hover:bg-surface-container text-secondary hover:text-on-surface transition-all cursor-pointer font-medium"
                                        >
                                            {preset}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-3 border-t border-surface-container">
                            <button
                                type="button"
                                onClick={() => setIsRejectModalOpen(false)}
                                disabled={rejectMutation.isPending}
                                className="px-4 py-2 rounded-xl border border-surface-container text-xs font-semibold text-secondary hover:bg-surface-container-low transition-all cursor-pointer"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={handleRejectSubmit}
                                disabled={
                                    rejectMutation.isPending ||
                                    cancelMutation.isPending ||
                                    rejectionReason.trim().length < 3
                                }
                                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all disabled:opacity-50 shadow-sm cursor-pointer"
                            >
                                {rejectMutation.isPending || cancelMutation.isPending ? (
                                    <>
                                        <span className="material-symbols-outlined text-sm animate-spin">
                                            progress_activity
                                        </span>
                                        <span>{reasonModalMode === 'cancel' ? 'Anulando y revirtiendo...' : 'Rechazando...'}</span>
                                    </>
                                ) : (
                                    <>
                                        <span className="material-symbols-outlined text-sm">
                                            {reasonModalMode === 'cancel' ? 'undo' : 'block'}
                                        </span>
                                        <span>
                                            {reasonModalMode === 'cancel'
                                                ? 'Confirmar Anulación y Devolución'
                                                : 'Confirmar Rechazo'}
                                        </span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL DE ZOOM DE COMPROBANTE */}
            {isReceiptZoomOpen && receiptSignedUrl && (
                <div
                    onClick={() => setIsReceiptZoomOpen(false)}
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-modal-backdrop"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="bg-surface-container-lowest max-w-2xl w-full rounded-3xl p-4 border border-surface-container shadow-2xl space-y-3 relative"
                    >
                        <div className="flex items-center justify-between border-b border-surface-container pb-2">
                            <div className="flex items-center gap-2">
                                <span className="material-symbols-outlined text-primary text-[20px]">receipt</span>
                                <h4 className="text-xs font-bold text-on-surface">
                                    Comprobante QR - Pedido #{selectedOrder?.order_number}
                                </h4>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsReceiptZoomOpen(false)}
                                className="w-8 h-8 rounded-full bg-surface-container-low hover:bg-surface-container flex items-center justify-center text-secondary hover:text-on-surface"
                            >
                                <span className="material-symbols-outlined text-sm">close</span>
                            </button>
                        </div>

                        <div className="max-h-[75vh] overflow-auto flex items-center justify-center bg-black/5 rounded-2xl p-2">
                            <img
                                src={receiptSignedUrl}
                                alt="Comprobante en detalle"
                                className="max-w-full max-h-[70vh] object-contain rounded-xl shadow-md"
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
