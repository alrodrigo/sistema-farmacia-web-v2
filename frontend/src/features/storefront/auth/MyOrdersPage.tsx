import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/authStore';
import { getMyOnlineOrders } from '../services/storefrontService';
import { formatPublicBs } from '../catalog/ProductCard';
import type { OrderStatus } from '../types/ecommerce.types';

const CUSTOMER_STATUS_META: Record<
    OrderStatus,
    { label: string; badgeClass: string; icon: string; desc: string; step: number }
> = {
    pending_payment: {
        label: 'Pendiente de Pago',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        icon: 'pending',
        desc: 'Esperando tu comprobante de transferencia.',
        step: 1,
    },
    pending_verification: {
        label: 'Verificando Pago QR',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        icon: 'fact_check',
        desc: 'Nuestro equipo está confirmando tu transferencia bancaria.',
        step: 1,
    },
    confirmed: {
        label: 'Confirmado / En Despacho',
        badgeClass: 'bg-sky-50 text-[#0D6E8A] border-sky-200',
        icon: 'verified',
        desc: 'Pago verificado. Tu pedido está siendo preparado.',
        step: 2,
    },
    preparing: {
        label: 'En Preparación',
        badgeClass: 'bg-sky-50 text-[#0D6E8A] border-sky-200',
        icon: 'inventory',
        desc: 'Estamos empacando tus medicamentos.',
        step: 2,
    },
    ready_for_pickup: {
        label: 'Listo para Retiro',
        badgeClass: 'bg-[#E7F4EF] text-[#00523A] border-[#00684A]/25',
        icon: 'storefront',
        desc: 'Ya puedes pasar por farmacia a recoger tu pedido.',
        step: 3,
    },
    out_for_delivery: {
        label: 'En Camino',
        badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
        icon: 'moped',
        desc: 'El repartidor está en ruta hacia tu dirección.',
        step: 3,
    },
    delivered: {
        label: 'Entregado',
        badgeClass: 'bg-[#E7F4EF] text-[#00523A] border-[#00684A]/30',
        icon: 'task_alt',
        desc: 'Pedido entregado satisfactoriamente.',
        step: 4,
    },
    cancelled: {
        label: 'Cancelado / Anulado',
        badgeClass: 'bg-rose-50 text-[#D9383A] border-rose-200',
        icon: 'cancel',
        desc: 'Pedido rechazado o anulado.',
        step: 0,
    },
};

export default function MyOrdersPage() {
    const { user } = useAuthStore();

    const { data: orders = [], isLoading, refetch, isFetching } = useQuery({
        queryKey: ['my-online-orders', user?.id],
        queryFn: () => (user?.id ? getMyOnlineOrders(user.id) : Promise.resolve([])),
        enabled: Boolean(user?.id),
        refetchInterval: 30000,
    });

    return (
        <div className="max-w-5xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="font-display text-lg sm:text-xl font-bold text-[#10201B]">
                        Mis pedidos
                    </h1>
                    <p className="text-xs text-[#4B6059]">
                        Seguimiento en tiempo real de tus compras en la tienda
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => refetch()}
                        disabled={isFetching}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-[#DCE5E1] bg-white hover:bg-[#F6F9F8] text-xs font-semibold text-[#10201B] cursor-pointer transition-colors"
                    >
                        <span className={`material-symbols-outlined text-sm ${isFetching ? 'animate-spin' : ''}`}>
                            refresh
                        </span>
                        <span>Actualizar</span>
                    </button>
                    <Link
                        to="/catalogo"
                        className="inline-flex items-center min-h-[40px] px-4 py-2 rounded-xl bg-[#00684A] hover:bg-[#00523A] text-white text-xs font-semibold transition-colors"
                    >
                        Nueva compra
                    </Link>
                </div>
            </div>

            {isLoading ? (
                <div className="p-12 text-center bg-white rounded-2xl border border-[#DCE5E1] text-[#4B6059]">
                    <span className="material-symbols-outlined text-3xl animate-spin text-[#00684A]">
                        progress_activity
                    </span>
                    <p className="text-xs mt-2">Cargando historial de pedidos...</p>
                </div>
            ) : orders.length === 0 ? (
                <div className="p-8 sm:p-12 text-center bg-white rounded-2xl border border-[#DCE5E1] space-y-3">
                    <span className="material-symbols-outlined text-5xl text-[#4B6059]/35">
                        shopping_bag
                    </span>
                    <h2 className="font-display text-sm sm:text-base font-bold text-[#10201B]">
                        Aún no realizaste ningún pedido
                    </h2>
                    <p className="text-xs text-[#4B6059] max-w-md mx-auto leading-relaxed">
                        Cuando completes una compra por Pago Simple QR, podrás ver aquí si tu pago fue verificado y cuándo sale tu entrega.
                    </p>
                    <Link
                        to="/catalogo"
                        className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-[#00684A] hover:bg-[#00523A] text-white text-xs font-semibold"
                    >
                        Explorar catálogo
                    </Link>
                </div>
            ) : (
                <div className="space-y-4">
                    {orders.map((order) => {
                        const meta =
                            CUSTOMER_STATUS_META[order.status] ||
                            CUSTOMER_STATUS_META.pending_verification;
                        const milestones = [
                            { step: 1, label: 'Pago recibido' },
                            { step: 2, label: 'Confirmado' },
                            {
                                step: 3,
                                label:
                                    order.delivery_type === 'delivery'
                                        ? 'En camino'
                                        : 'Listo retiro',
                            },
                            { step: 4, label: 'Entregado' },
                        ];

                        return (
                            <article
                                key={order.id}
                                className="bg-white rounded-2xl border border-[#DCE5E1] p-4 sm:p-6 shadow-2xs space-y-4"
                            >
                                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DCE5E1]/70 pb-3">
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-sm font-bold font-mono tabular-nums text-[#10201B]">
                                                #{order.order_number}
                                            </span>
                                            <span
                                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${meta.badgeClass}`}
                                            >
                                                <span className="material-symbols-outlined text-[13px]">
                                                    {meta.icon}
                                                </span>
                                                <span>{meta.label}</span>
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-[#4B6059] mt-1">
                                            {new Date(order.created_at).toLocaleString('es-BO')} ·{' '}
                                            {order.delivery_type === 'delivery'
                                                ? `Delivery: ${order.delivery_address || 'La Paz'}`
                                                : 'Retiro en farmacia'}
                                        </p>
                                    </div>

                                    <div className="text-right">
                                        <span className="text-[11px] text-[#4B6059] block">
                                            Total pagado
                                        </span>
                                        <span className="text-base font-bold font-mono tabular-nums text-[#00684A]">
                                            {formatPublicBs(order.total_cents)}
                                        </span>
                                    </div>
                                </div>

                                <p className="text-xs text-[#4B6059]">{meta.desc}</p>

                                {/* PROGRESO VISUAL PARA ÓRDENES ACTIVAS */}
                                {meta.step > 0 && (
                                    <div className="grid grid-cols-4 gap-1.5 pt-1">
                                        {milestones.map((m) => {
                                            const active = meta.step >= m.step;
                                            return (
                                                <div key={m.step} className="space-y-1">
                                                    <div
                                                        className={`h-1.5 rounded-full ${
                                                            active ? 'bg-[#00684A]' : 'bg-[#DCE5E1]'
                                                        }`}
                                                    />
                                                    <span
                                                        className={`text-[10px] block truncate ${
                                                            active
                                                                ? 'font-semibold text-[#10201B]'
                                                                : 'text-[#4B6059]/75'
                                                        }`}
                                                    >
                                                        {m.label}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                {order.rejection_reason && (
                                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900">
                                        <strong>Motivo:</strong> {order.rejection_reason}
                                    </div>
                                )}

                                {order.items && order.items.length > 0 && (
                                    <div className="bg-[#F6F9F8] border border-[#DCE5E1]/70 rounded-xl p-3 space-y-1.5 text-xs">
                                        {order.items.map((item) => (
                                            <div key={item.id} className="flex justify-between gap-2">
                                                <span className="text-[#10201B]">
                                                    <strong className="font-mono">{item.quantity}x</strong>{' '}
                                                    {item.product_name}
                                                </span>
                                                <span className="font-mono tabular-nums font-semibold text-[#10201B] shrink-0">
                                                    {formatPublicBs(item.subtotal_cents)}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </article>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
