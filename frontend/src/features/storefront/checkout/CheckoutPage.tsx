import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/authStore';
import { useStorefrontCartStore } from '../cart/storefrontCartStore';
import { calculateOrderTotalsCents } from '../cart/cartCalculations';
import {
    getPublicStoreSettings,
    submitOnlineOrder,
} from '../services/storefrontService';
import { useActiveAutomaticPromotions } from '../catalog/useStorefrontCatalog';
import { formatPublicBs } from '../catalog/ProductCard';
import { toast } from '@/stores/toastStore';

export default function CheckoutPage() {
    const { user } = useAuthStore();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const {
        items,
        deliveryType,
        selectedZone,
        appliedPromotion,
        clearCart,
    } = useStorefrontCartStore();

    const { data: storeSettings, isLoading: loadingSettings } = useQuery({
        queryKey: ['public-store-settings'],
        queryFn: getPublicStoreSettings,
        staleTime: 1000 * 60 * 5,
    });
    const { data: autoPromotions = [] } = useActiveAutomaticPromotions();

    // Datos del cliente
    const [customerName, setCustomerName] = useState(
        () => (user?.user_metadata?.full_name as string) || ''
    );
    const [customerPhone, setCustomerPhone] = useState('');
    const [customerEmail, setCustomerEmail] = useState(() => user?.email || '');

    useEffect(() => {
        if (user?.email && !customerEmail) setCustomerEmail(user.email);
        if (user?.user_metadata?.full_name && !customerName) {
            setCustomerName(user.user_metadata.full_name as string);
        }
    }, [user]);
    const [deliveryAddress, setDeliveryAddress] = useState('');
    const [deliveryNotes, setDeliveryNotes] = useState('');
    const [clientNit, setClientNit] = useState('');
    const [clientBusinessName, setClientBusinessName] = useState('');

    // Comprobante QR y descarga de QR
    const [receiptFile, setReceiptFile] = useState<File | null>(null);
    const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
    const [downloadingQr, setDownloadingQr] = useState(false);

    const handleDownloadQr = async () => {
        const qrUrl = storeSettings?.payment_qr_url;
        if (!qrUrl || downloadingQr) return;

        setDownloadingQr(true);
        try {
            const response = await fetch(qrUrl, { mode: 'cors' });
            if (!response.ok) {
                throw new Error('No se pudo obtener la imagen del QR');
            }
            const blob = await response.blob();
            const mimeExt = blob.type.split('/')[1]?.split('+')[0]?.replace('jpeg', 'jpg') || 'png';
            const storeSlug = (storeSettings?.business_name || 'farmacia')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '');
            const filename = `qr-pago-${storeSlug}.${mimeExt}`;

            const blobUrl = URL.createObjectURL(blob);
            try {
                const link = document.createElement('a');
                link.href = blobUrl;
                link.download = filename;
                link.style.display = 'none';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                toast.success('Código QR guardado en tus descargas.');
            } finally {
                setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
            }
        } catch {
            window.open(qrUrl, '_blank', 'noopener,noreferrer');
            toast.info('Se abrió el QR en una pestaña nueva para guardarlo en tu galería.');
        } finally {
            setDownloadingQr(false);
        }
    };

    // Estado de confirmación exitosa
    const [confirmedOrder, setConfirmedOrder] = useState<{
        orderNumber: string;
        totalCents: number;
        customerName: string;
        deliveryType: 'pickup' | 'delivery';
    } | null>(null);

    const totals = calculateOrderTotalsCents({
        items,
        deliveryType,
        zone: selectedZone,
        promotion: appliedPromotion,
        autoPromotions,
    });

    const submitMutation = useMutation({
        mutationFn: submitOnlineOrder,
        onSuccess: (res) => {
            setConfirmedOrder({
                orderNumber: res.orderNumber,
                totalCents: totals.totalCents,
                customerName: customerName.trim(),
                deliveryType,
            });
            clearCart();
            toast.success(`Pedido ${res.orderNumber} registrado correctamente`);
        },
        onError: (err: any) => {
            toast.error(err.message || 'No se pudo enviar tu pedido. Intenta nuevamente.');
        },
    });

    const handleReceiptChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            toast.error('Adjunta una captura de imagen válida (JPG, PNG, WEBP).');
            return;
        }
        if (file.size > 6 * 1024 * 1024) {
            toast.warning('La imagen supera los 6 MB.');
            return;
        }
        setReceiptFile(file);
        const reader = new FileReader();
        reader.onload = () => setReceiptPreview(reader.result as string);
        reader.readAsDataURL(file);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!customerName.trim()) {
            toast.warning('Ingresa tu nombre completo.');
            return;
        }
        const phoneDigits = customerPhone.replace(/\D/g, '');
        if (phoneDigits.length < 8) {
            toast.warning('Ingresa un número de celular / WhatsApp válido de Bolivia (8 dígitos).');
            return;
        }
        if (deliveryType === 'delivery' && !deliveryAddress.trim()) {
            toast.warning('Ingresa la dirección exacta de entrega en La Paz.');
            return;
        }
        if (!receiptFile) {
            toast.warning('Debes adjuntar la captura del pago realizado por QR.');
            return;
        }

        const fullAddress =
            deliveryType === 'delivery' && selectedZone
                ? `[${selectedZone.name}] ${deliveryAddress.trim()}`
                : deliveryAddress.trim();

        submitMutation.mutate({
            customerId: user?.id,
            customerName,
            customerPhone,
            customerEmail,
            deliveryType,
            deliveryAddress: fullAddress,
            deliveryNotes,
            clientNit,
            clientBusinessName,
            subtotalCents: totals.subtotalCents,
            discountCents: totals.discountCents,
            deliveryFeeCents: totals.deliveryFeeCents,
            totalCents: totals.totalCents,
            items,
            receiptFile,
        });
    };

    // PANTALLA DE CONFIRMACIÓN EXITOSA
    if (confirmedOrder) {
        return (
            <div className="max-w-2xl mx-auto px-3 sm:px-6 py-8 sm:py-12 space-y-5">
                {/* Stepper completado */}
                <nav
                    aria-label="Progreso de compra"
                    className="bg-white rounded-2xl border border-[#DCE5E1] px-4 py-3 flex items-center justify-between gap-2 text-xs overflow-x-auto scrollbar-none"
                >
                    <div className="flex items-center gap-2 shrink-0 text-[#00684A]">
                        <span className="w-6 h-6 rounded-full bg-[#E7F4EF] font-bold flex items-center justify-center">
                            <span className="material-symbols-outlined text-[15px]">check</span>
                        </span>
                        <span className="font-semibold">Carrito</span>
                    </div>
                    <span className="h-px flex-1 min-w-[20px] bg-[#00684A]/40" />
                    <div className="flex items-center gap-2 shrink-0 text-[#00684A]">
                        <span className="w-6 h-6 rounded-full bg-[#E7F4EF] font-bold flex items-center justify-center">
                            <span className="material-symbols-outlined text-[15px]">check</span>
                        </span>
                        <span className="font-semibold">Pago QR</span>
                    </div>
                    <span className="h-px flex-1 min-w-[20px] bg-[#00684A]/40" />
                    <div className="flex items-center gap-2 shrink-0">
                        <span className="w-6 h-6 rounded-full bg-[#00684A] text-white font-bold flex items-center justify-center">
                            <span className="material-symbols-outlined text-[15px]">check</span>
                        </span>
                        <span className="font-semibold text-[#10201B]">Confirmado</span>
                    </div>
                </nav>

                <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#00684A]/25 p-6 sm:p-10 text-center space-y-5 shadow-sm">
                    <div className="w-16 h-16 rounded-2xl bg-[#E7F4EF] text-[#00684A] flex items-center justify-center mx-auto">
                        <span className="material-symbols-outlined text-4xl">check_circle</span>
                    </div>
                    <div className="space-y-1.5">
                        <span className="inline-block px-3 py-1 rounded-full bg-[#E7F4EF] text-[#00523A] text-xs font-semibold">
                            Pedido registrado
                        </span>
                        <h1 className="font-display text-2xl font-bold text-[#10201B]">
                            ¡Gracias, {confirmedOrder.customerName}!
                        </h1>
                        <p className="text-xs sm:text-sm text-[#4B6059] max-w-md mx-auto leading-relaxed">
                            Tu comprobante QR fue enviado y nuestro equipo farmacéutico está verificando el pago para despachar tu orden.
                        </p>
                    </div>

                    <div className="p-4 sm:p-5 rounded-2xl bg-[#F6F9F8] border border-[#DCE5E1] space-y-2.5 text-xs text-left">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[#4B6059]">Número de pedido</span>
                            <span className="font-mono tabular-nums font-bold text-sm sm:text-base text-[#00684A]">
                                {confirmedOrder.orderNumber}
                            </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[#4B6059]">Estado</span>
                            <span className="font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                                Pago en verificación
                            </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[#4B6059]">Modalidad</span>
                            <span className="font-semibold text-[#10201B]">
                                {confirmedOrder.deliveryType === 'delivery'
                                    ? 'Envío a domicilio (La Paz)'
                                    : 'Retiro en farmacia'}
                            </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 border-t border-[#DCE5E1] pt-2.5">
                            <span className="font-semibold text-[#10201B]">Total transferido</span>
                            <span className="font-mono tabular-nums font-bold text-sm text-[#10201B]">
                                {formatPublicBs(confirmedOrder.totalCents)}
                            </span>
                        </div>
                    </div>

                    <p className="text-xs text-[#4B6059] leading-relaxed">
                        Guarda tu código{' '}
                        <strong className="font-mono text-[#10201B]">{confirmedOrder.orderNumber}</strong>.
                        Te contactaremos por WhatsApp en cuanto validemos el comprobante.
                    </p>

                    <div className="pt-2 flex flex-wrap justify-center gap-3">
                        <Link
                            to="/mis-pedidos"
                            className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-xl bg-[#00684A] hover:bg-[#00523A] text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors"
                        >
                            Ver en mis pedidos
                        </Link>
                        <Link
                            to="/"
                            className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-xl border border-[#DCE5E1] hover:bg-[#F6F9F8] text-[#10201B] text-xs sm:text-sm font-semibold transition-colors"
                        >
                            Volver a la tienda
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    if (items.length === 0) {
        return (
            <div className="max-w-xl mx-auto px-4 py-14 text-center space-y-4">
                <p className="text-sm font-semibold text-[#10201B]">
                    No tienes productos en tu carrito para finalizar la compra.
                </p>
                <Link
                    to="/catalogo"
                    className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-[#00684A] hover:bg-[#00523A] text-white text-xs font-semibold"
                >
                    Ir al catálogo
                </Link>
            </div>
        );
    }

    return (
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 sm:space-y-6">
            {/* STEPPER DE COMPRA */}
            <nav
                aria-label="Progreso de compra"
                className="bg-white rounded-2xl border border-[#DCE5E1] px-4 py-3 flex items-center justify-between gap-2 text-xs overflow-x-auto scrollbar-none"
            >
                <Link to="/carrito" className="flex items-center gap-2 shrink-0 text-[#00684A] hover:underline">
                    <span className="w-6 h-6 rounded-full bg-[#E7F4EF] font-bold flex items-center justify-center">
                        <span className="material-symbols-outlined text-[15px]">check</span>
                    </span>
                    <span className="font-semibold">Carrito</span>
                </Link>
                <span className="h-px flex-1 min-w-[20px] bg-[#00684A]/40" />
                <div className="flex items-center gap-2 shrink-0">
                    <span className="w-6 h-6 rounded-full bg-[#00684A] text-white font-bold font-mono tabular-nums flex items-center justify-center text-[11px]">
                        2
                    </span>
                    <span className="font-semibold text-[#10201B]">Datos y pago QR</span>
                </div>
                <span className="h-px flex-1 min-w-[20px] bg-[#DCE5E1]" />
                <div className="flex items-center gap-2 shrink-0 text-[#4B6059]">
                    <span className="w-6 h-6 rounded-full bg-[#F6F9F8] border border-[#DCE5E1] font-bold font-mono tabular-nums flex items-center justify-center text-[11px]">
                        3
                    </span>
                    <span>Confirmación</span>
                </div>
            </nav>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="font-display text-lg sm:text-xl font-bold text-[#10201B] tracking-tight">
                        Finalizar compra por QR Simple
                    </h1>
                    <p className="text-xs text-[#4B6059]">
                        Completa tus datos, descarga o escanea el QR oficial y adjunta la captura de tu transferencia
                    </p>
                </div>
                <Link
                    to="/carrito"
                    className="text-xs font-semibold text-[#00684A] hover:underline underline-offset-2 inline-flex items-center gap-1"
                >
                    <span className="material-symbols-outlined text-sm">arrow_back</span>
                    <span>Volver al carrito</span>
                </Link>
            </div>

            <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
                {/* COLUMNA IZQUIERDA: DATOS DEL CLIENTE Y ENTREGA (7 COLS) */}
                <div className="lg:col-span-7 space-y-4 sm:space-y-5">
                    <div className="bg-white rounded-2xl border border-[#DCE5E1] p-4 sm:p-6 space-y-4 shadow-2xs">
                        <h2 className="font-display text-sm font-bold text-[#10201B] flex items-center gap-2 border-b border-[#DCE5E1]/70 pb-3">
                            <span className="material-symbols-outlined text-[#00684A] text-[20px]">person</span>
                            <span>1. Datos de contacto y entrega</span>
                        </h2>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                            <div className="space-y-1">
                                <label className="font-semibold text-[#10201B] block">
                                    Nombre completo *
                                </label>
                                <input
                                    type="text"
                                    value={customerName}
                                    onChange={(e) => setCustomerName(e.target.value)}
                                    placeholder="Ej. María Mendoza"
                                    autoComplete="name"
                                    className="w-full h-11 px-3.5 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] text-sm sm:text-xs text-[#10201B] focus:bg-white focus:outline-none focus:border-[#00684A]"
                                    required
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="font-semibold text-[#10201B] block">
                                    Celular / WhatsApp *
                                </label>
                                <input
                                    type="tel"
                                    value={customerPhone}
                                    onChange={(e) => setCustomerPhone(e.target.value)}
                                    placeholder="Ej. 71234567"
                                    autoComplete="tel"
                                    className="w-full h-11 px-3.5 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] font-mono text-sm sm:text-xs text-[#10201B] focus:bg-white focus:outline-none focus:border-[#00684A]"
                                    required
                                />
                            </div>
                        </div>

                        <div className="space-y-1 text-xs">
                            <label className="font-semibold text-[#10201B] block">
                                Correo electrónico (opcional)
                            </label>
                            <input
                                type="email"
                                value={customerEmail}
                                onChange={(e) => setCustomerEmail(e.target.value)}
                                placeholder="Ej. maria@correo.com"
                                autoComplete="email"
                                className="w-full h-11 px-3.5 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] text-sm sm:text-xs text-[#10201B] focus:bg-white focus:outline-none focus:border-[#00684A]"
                            />
                        </div>

                        {deliveryType === 'delivery' ? (
                            <div className="space-y-3 pt-2 border-t border-[#DCE5E1]/70 text-xs">
                                <div className="p-3 rounded-xl bg-[#E7F4EF] border border-[#00684A]/20 text-[#00523A] flex items-center justify-between gap-2">
                                    <span className="font-semibold">
                                        Zona elegida: {selectedZone?.name || 'La Paz'}
                                    </span>
                                    <span className="font-mono tabular-nums font-bold">
                                        {totals.deliveryFeeCents === 0
                                            ? 'Envío gratis'
                                            : formatPublicBs(totals.deliveryFeeCents)}
                                    </span>
                                </div>

                                <div className="space-y-1">
                                    <label className="font-semibold text-[#10201B] block">
                                        Dirección exacta en La Paz *
                                    </label>
                                    <input
                                        type="text"
                                        value={deliveryAddress}
                                        onChange={(e) => setDeliveryAddress(e.target.value)}
                                        placeholder="Ej. Calle 21 de Calacoto #450, Edificio Torres del Sur"
                                        autoComplete="street-address"
                                        className="w-full h-11 px-3.5 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] text-sm sm:text-xs text-[#10201B] focus:bg-white focus:outline-none focus:border-[#00684A]"
                                        required
                                    />
                                </div>

                                <div className="space-y-1">
                                    <label className="font-semibold text-[#10201B] block">
                                        Referencias para el repartidor (opcional)
                                    </label>
                                    <textarea
                                        rows={2}
                                        value={deliveryNotes}
                                        onChange={(e) => setDeliveryNotes(e.target.value)}
                                        placeholder="Ej. Portón café, tocar timbre piso 3"
                                        className="w-full p-3 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] text-sm sm:text-xs text-[#10201B] focus:bg-white focus:outline-none focus:border-[#00684A] resize-none"
                                    />
                                </div>
                            </div>
                        ) : (
                            <div className="p-3.5 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] text-xs space-y-1">
                                <span className="font-semibold text-[#10201B] block">
                                    Modalidad: Retiro en sucursal de la farmacia
                                </span>
                                <p className="text-[#4B6059]">
                                    Dirección: {storeSettings?.address || 'Sucursal Central La Paz'}
                                </p>
                            </div>
                        )}
                    </div>

                    {/* DATOS PARA FACTURA */}
                    <div className="bg-white rounded-2xl border border-[#DCE5E1] p-4 sm:p-6 space-y-4 shadow-2xs">
                        <h2 className="font-display text-sm font-bold text-[#10201B] flex items-center gap-2 border-b border-[#DCE5E1]/70 pb-3">
                            <span className="material-symbols-outlined text-[#00684A] text-[20px]">
                                receipt_long
                            </span>
                            <span>2. Datos de facturación (opcional)</span>
                        </h2>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                            <div className="space-y-1">
                                <label className="font-semibold text-[#10201B] block">NIT / CI</label>
                                <input
                                    type="text"
                                    value={clientNit}
                                    onChange={(e) => setClientNit(e.target.value)}
                                    placeholder="Ej. 4589123015"
                                    className="w-full h-11 px-3.5 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] font-mono text-sm sm:text-xs text-[#10201B] focus:bg-white focus:outline-none focus:border-[#00684A]"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="font-semibold text-[#10201B] block">Razón social / Nombre</label>
                                <input
                                    type="text"
                                    value={clientBusinessName}
                                    onChange={(e) => setClientBusinessName(e.target.value)}
                                    placeholder="Ej. Familia Mendoza"
                                    className="w-full h-11 px-3.5 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] text-sm sm:text-xs text-[#10201B] focus:bg-white focus:outline-none focus:border-[#00684A]"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* COLUMNA DERECHA: QR DE PAGO Y COMPROBANTE (5 COLS) */}
                <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-4">
                    <div className="bg-white rounded-2xl border border-[#DCE5E1] p-4 sm:p-6 space-y-5 shadow-2xs">
                        <h2 className="font-display text-sm font-bold text-[#10201B] flex items-center gap-2 border-b border-[#DCE5E1]/70 pb-3">
                            <span className="material-symbols-outlined text-[#00684A] text-[20px]">
                                qr_code_scanner
                            </span>
                            <span>3. Escanea el QR y sube tu comprobante</span>
                        </h2>

                        <div className="p-4 rounded-2xl bg-[#F6F9F8] border border-[#DCE5E1] flex flex-col items-center text-center space-y-3">
                            <div className="text-xs">
                                <span className="text-[#4B6059] block">Monto exacto a transferir</span>
                                <span className="text-2xl font-bold font-mono tabular-nums text-[#00684A]">
                                    {formatPublicBs(totals.totalCents)}
                                </span>
                                {totals.discountCents > 0 && (
                                    <span className="text-[11px] text-[#00684A] font-medium block mt-0.5">
                                        Incluye ahorro de -{formatPublicBs(totals.discountCents)}
                                    </span>
                                )}
                            </div>

                            {loadingSettings ? (
                                <div className="w-48 h-48 flex items-center justify-center">
                                    <span className="material-symbols-outlined text-2xl animate-spin text-[#00684A]">
                                        progress_activity
                                    </span>
                                </div>
                            ) : storeSettings?.payment_qr_url ? (
                                <div className="space-y-3">
                                    <img
                                        src={storeSettings.payment_qr_url}
                                        alt="QR Oficial de Pago"
                                        className="w-52 h-52 object-contain bg-white p-2.5 rounded-2xl border border-[#DCE5E1] shadow-2xs mx-auto"
                                    />
                                    <div className="flex flex-wrap items-center justify-center gap-2">
                                        <button
                                            type="button"
                                            onClick={handleDownloadQr}
                                            disabled={downloadingQr}
                                            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#00684A] hover:bg-[#00523A] text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
                                        >
                                            <span className={`material-symbols-outlined text-sm ${downloadingQr ? 'animate-spin' : ''}`}>
                                                {downloadingQr ? 'progress_activity' : 'download'}
                                            </span>
                                            <span>{downloadingQr ? 'Descargando...' : 'Descargar QR'}</span>
                                        </button>
                                        <a
                                            href={storeSettings.payment_qr_url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#E7F4EF] text-[#00684A] border border-[#DCE5E1] text-xs font-semibold transition-colors"
                                        >
                                            <span className="material-symbols-outlined text-sm">open_in_new</span>
                                            <span>Ver grande</span>
                                        </a>
                                    </div>
                                </div>
                            ) : (
                                <div className="p-5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                                    La farmacia aún no ha cargado su código QR bancario en Configuración.
                                </div>
                            )}
                        </div>

                        {/* SUBIR CAPTURA DE COMPROBANTE */}
                        <div className="space-y-2 text-xs">
                            <label className="font-semibold text-[#10201B] block">
                                Adjuntar captura del comprobante QR *
                            </label>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={handleReceiptChange}
                                className="hidden"
                            />

                            {receiptPreview ? (
                                <div className="p-3 rounded-xl bg-[#E7F4EF] border border-[#00684A]/25 flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <img
                                            src={receiptPreview}
                                            alt="Comprobante adjunto"
                                            className="w-14 h-14 object-cover rounded-lg border border-[#00684A]/20 shrink-0 bg-white"
                                        />
                                        <div className="min-w-0">
                                            <p className="font-semibold text-[#10201B] truncate">
                                                {receiptFile?.name}
                                            </p>
                                            <p className="text-[11px] text-[#00684A]">
                                                Captura lista para verificación
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-[#DCE5E1] text-[#10201B] font-semibold text-xs cursor-pointer shrink-0 hover:bg-[#F6F9F8]"
                                    >
                                        Cambiar
                                    </button>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="w-full p-5 border-2 border-dashed border-[#DCE5E1] hover:border-[#00684A] rounded-2xl flex flex-col items-center justify-center gap-1.5 text-[#4B6059] hover:bg-[#E7F4EF]/40 transition-colors cursor-pointer"
                                >
                                    <span className="material-symbols-outlined text-2xl text-[#00684A]">
                                        upload_file
                                    </span>
                                    <span className="font-semibold text-[#10201B]">
                                        Seleccionar captura del comprobante
                                    </span>
                                    <span className="text-[11px] text-[#4B6059]">
                                        PNG, JPG o WEBP (se optimiza automáticamente)
                                    </span>
                                </button>
                            )}
                        </div>

                        <button
                            type="submit"
                            disabled={submitMutation.isPending}
                            className="w-full min-h-[48px] py-3.5 rounded-xl bg-[#00684A] hover:bg-[#00523A] text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-50 active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2"
                        >
                            {submitMutation.isPending ? (
                                <>
                                    <span className="material-symbols-outlined text-lg animate-spin">
                                        progress_activity
                                    </span>
                                    <span>Enviando pedido y comprobante...</span>
                                </>
                            ) : (
                                <>
                                    <span className="material-symbols-outlined text-lg">check_circle</span>
                                    <span>Confirmar pedido ({formatPublicBs(totals.totalCents)})</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </form>
        </div>
    );
}
