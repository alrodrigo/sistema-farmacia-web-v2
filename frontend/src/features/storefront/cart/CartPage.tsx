import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useStorefrontCartStore } from './storefrontCartStore';
import { calculateOrderTotalsCents } from './cartCalculations';
import {
    getPublicDeliveryZones,
    validatePromoCoupon,
} from '../services/storefrontService';
import { useActiveAutomaticPromotions } from '../catalog/useStorefrontCatalog';
import { formatPublicBs } from '../catalog/ProductCard';
import { toast } from '@/stores/toastStore';

export default function CartPage() {
    const navigate = useNavigate();
    const {
        items,
        deliveryType,
        selectedZone,
        appliedPromotion,
        updateQuantity,
        removeItem,
        setDeliveryType,
        setSelectedZone,
        setAppliedPromotion,
    } = useStorefrontCartStore();

    const [couponInput, setCouponInput] = useState(appliedPromotion?.coupon_code || '');
    const [couponError, setCouponError] = useState('');
    const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);

    const { data: zones = [], isLoading: loadingZones } = useQuery({
        queryKey: ['public-delivery-zones'],
        queryFn: getPublicDeliveryZones,
        staleTime: 1000 * 60 * 5,
    });

    const { data: autoPromotions = [] } = useActiveAutomaticPromotions();

    // Seleccionar primera zona automáticamente al elegir delivery si no hay ninguna seleccionada
    useEffect(() => {
        if (deliveryType === 'delivery' && !selectedZone && zones.length > 0) {
            setSelectedZone(zones[0]);
        }
    }, [deliveryType, selectedZone, zones, setSelectedZone]);

    const totals = calculateOrderTotalsCents({
        items,
        deliveryType,
        zone: selectedZone,
        promotion: appliedPromotion,
        autoPromotions,
    });

    // Revalidar compra mínima si el usuario reduce cantidades y ya no cumple el cupón
    useEffect(() => {
        if (
            appliedPromotion &&
            totals.subtotalCents < appliedPromotion.min_purchase_cents
        ) {
            setAppliedPromotion(null);
            toast.warning(
                `Cupón retirado: requiere compra mínima de ${formatPublicBs(appliedPromotion.min_purchase_cents)}.`
            );
        }
    }, [totals.subtotalCents, appliedPromotion, setAppliedPromotion]);

    const handleApplyCoupon = async (e: React.FormEvent) => {
        e.preventDefault();
        setCouponError('');
        if (!couponInput.trim()) {
            setCouponError('Ingresa un código de cupón.');
            return;
        }

        setIsValidatingCoupon(true);
        try {
            const res = await validatePromoCoupon(
                couponInput,
                totals.subtotalCents,
                items.map((i) => i.productId)
            );
            if (!res.valid) {
                setCouponError(res.error);
                return;
            }
            setAppliedPromotion(res.promotion);
            toast.success(`Cupón ${res.promotion.coupon_code} aplicado`);
        } finally {
            setIsValidatingCoupon(false);
        }
    };

    const handleRemoveCoupon = () => {
        setAppliedPromotion(null);
        setCouponInput('');
        setCouponError('');
    };

    const handleProceedCheckout = () => {
        if (deliveryType === 'delivery' && !selectedZone) {
            toast.warning('Selecciona una zona de entrega en La Paz para continuar.');
            return;
        }
        navigate('/checkout');
    };

    if (items.length === 0) {
        return (
            <div className="max-w-2xl mx-auto px-3 sm:px-6 py-12 sm:py-16">
                <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#DCE5E1] p-8 sm:p-10 text-center space-y-4 shadow-xs">
                    <div className="w-14 h-14 rounded-2xl bg-[#E7F4EF] text-[#00684A] flex items-center justify-center mx-auto">
                        <span className="material-symbols-outlined text-3xl">shopping_cart</span>
                    </div>
                    <h1 className="font-display text-xl font-bold text-[#10201B]">
                        Tu carrito está vacío
                    </h1>
                    <p className="text-xs sm:text-sm text-[#4B6059] max-w-md mx-auto leading-relaxed">
                        Explora nuestro catálogo farmacéutico y agrega los medicamentos o productos de cuidado personal que necesites.
                    </p>
                    <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                        <Link
                            to="/catalogo"
                            className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-xl bg-[#00684A] hover:bg-[#00523A] text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors"
                        >
                            Ir al catálogo
                        </Link>
                        <Link
                            to="/receta"
                            className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-xl border border-[#DCE5E1] hover:bg-[#F6F9F8] text-[#10201B] text-xs sm:text-sm font-semibold transition-colors"
                        >
                            Cotizar receta médica
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    const freeThresholdCents =
        deliveryType === 'delivery' && selectedZone
            ? selectedZone.min_free_delivery_cents
            : 0;
    const missingForFreeCents =
        freeThresholdCents > 0 ? Math.max(0, freeThresholdCents - totals.subtotalCents) : 0;

    return (
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 lg:pb-8 space-y-5 sm:space-y-6">
            {/* STEPPER DE COMPRA */}
            <nav
                aria-label="Progreso de compra"
                className="bg-white rounded-2xl border border-[#DCE5E1] px-4 py-3 flex items-center justify-between gap-2 text-xs overflow-x-auto scrollbar-none"
            >
                <div className="flex items-center gap-2 shrink-0">
                    <span className="w-6 h-6 rounded-full bg-[#00684A] text-white font-bold font-mono tabular-nums flex items-center justify-center text-[11px]">
                        1
                    </span>
                    <span className="font-semibold text-[#10201B]">Carrito y entrega</span>
                </div>
                <span className="h-px flex-1 min-w-[20px] bg-[#DCE5E1]" />
                <div className="flex items-center gap-2 shrink-0 text-[#4B6059]">
                    <span className="w-6 h-6 rounded-full bg-[#F6F9F8] border border-[#DCE5E1] font-bold font-mono tabular-nums flex items-center justify-center text-[11px]">
                        2
                    </span>
                    <span>Datos y pago QR</span>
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
                        Tu carrito de compras
                    </h1>
                    <p className="text-xs text-[#4B6059]">
                        Revisa cantidades, elige entrega en La Paz o retiro en farmacia y aplica cupones
                    </p>
                </div>
                <Link
                    to="/catalogo"
                    className="text-xs font-semibold text-[#00684A] hover:underline underline-offset-2 inline-flex items-center gap-1"
                >
                    <span className="material-symbols-outlined text-sm">arrow_back</span>
                    <span>Seguir comprando</span>
                </Link>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
                {/* COLUMNA IZQUIERDA: ÍTEMS DEL CARRITO (7 COLS) */}
                <div className="lg:col-span-7 space-y-3">
                    {items.map((item) => (
                        <div
                            key={item.productId}
                            className="bg-white rounded-2xl border border-[#DCE5E1] p-3.5 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 shadow-2xs"
                        >
                            <div className="flex items-center gap-3.5 min-w-0 w-full sm:w-auto">
                                <div className="w-16 h-16 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1]/70 flex items-center justify-center overflow-hidden shrink-0">
                                    {item.imageUrl ? (
                                        <img
                                            src={item.imageUrl}
                                            alt={item.name}
                                            className="w-full h-full object-contain p-1"
                                        />
                                    ) : (
                                        <span className="material-symbols-outlined text-[#4B6059]/45 text-2xl">
                                            medication
                                        </span>
                                    )}
                                </div>
                                <div className="min-w-0 space-y-0.5 flex-1">
                                    <h3 className="font-display text-sm font-bold text-[#10201B] line-clamp-2 leading-snug">
                                        {item.name}
                                    </h3>
                                    {item.activeSubstance && (
                                        <p className="text-[11px] text-[#4B6059] truncate">
                                            {item.activeSubstance}
                                            {item.pharmaceuticalForm ? ` · ${item.pharmaceuticalForm}` : ''}
                                        </p>
                                    )}
                                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                        <p className="text-xs font-semibold font-mono tabular-nums text-[#00684A]">
                                            {formatPublicBs(item.priceCents)} c/u
                                        </p>
                                        {item.requiresPrescription && (
                                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                                                <span className="material-symbols-outlined text-[11px]">
                                                    prescriptions
                                                </span>
                                                Receta
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4 w-full sm:w-auto pt-2.5 sm:pt-0 border-t sm:border-t-0 border-[#DCE5E1]/60">
                                {/* Controles de cantidad */}
                                <div className="flex items-center border border-[#DCE5E1] rounded-xl overflow-hidden bg-[#F6F9F8]">
                                    <button
                                        type="button"
                                        onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                                        className="w-9 h-9 flex items-center justify-center text-[#10201B] hover:bg-[#E7F4EF] transition-colors cursor-pointer"
                                        aria-label={`Disminuir cantidad de ${item.name}`}
                                    >
                                        <span className="material-symbols-outlined text-base">remove</span>
                                    </button>
                                    <span className="w-9 text-center text-xs font-bold font-mono tabular-nums text-[#10201B]">
                                        {item.quantity}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                                        disabled={item.quantity >= item.maxStock}
                                        className="w-9 h-9 flex items-center justify-center text-[#10201B] hover:bg-[#E7F4EF] disabled:opacity-40 transition-colors cursor-pointer"
                                        aria-label={`Aumentar cantidad de ${item.name}`}
                                    >
                                        <span className="material-symbols-outlined text-base">add</span>
                                    </button>
                                </div>

                                <div className="text-right min-w-[82px]">
                                    <span className="text-sm font-bold font-mono tabular-nums text-[#10201B] block">
                                        {formatPublicBs(item.priceCents * item.quantity)}
                                    </span>
                                    <span className="text-[10px] text-[#4B6059]">
                                        Stock: {item.maxStock}
                                    </span>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => removeItem(item.productId)}
                                    className="w-9 h-9 rounded-xl text-[#D9383A] hover:bg-rose-50 flex items-center justify-center transition-colors cursor-pointer"
                                    title="Quitar producto"
                                    aria-label={`Quitar ${item.name}`}
                                >
                                    <span className="material-symbols-outlined text-[18px]">delete</span>
                                </button>
                            </div>
                        </div>
                    ))}
                </div>

                {/* COLUMNA DERECHA: ENTREGA, CUPÓN Y RESUMEN (5 COLS) */}
                <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-4">
                    {/* MODALIDAD DE ENTREGA */}
                    <div className="bg-white rounded-2xl border border-[#DCE5E1] p-4 sm:p-5 space-y-4 shadow-2xs">
                        <h2 className="font-display text-sm font-bold text-[#10201B] flex items-center gap-2">
                            <span className="material-symbols-outlined text-[#00684A] text-[20px]">
                                local_shipping
                            </span>
                            <span>Modalidad de entrega</span>
                        </h2>

                        <div className="grid grid-cols-2 gap-2.5">
                            <button
                                type="button"
                                onClick={() => setDeliveryType('pickup')}
                                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer min-h-[82px] ${
                                    deliveryType === 'pickup'
                                        ? 'border-[#00684A] bg-[#E7F4EF] ring-1 ring-[#00684A]'
                                        : 'border-[#DCE5E1] hover:bg-[#F6F9F8]'
                                }`}
                            >
                                <span className="material-symbols-outlined text-[#00684A] text-[20px]">
                                    storefront
                                </span>
                                <p className="text-xs font-bold text-[#10201B] mt-1">
                                    Retiro en farmacia
                                </p>
                                <p className="text-[11px] font-semibold text-[#00684A]">
                                    Gratis (Bs 0.00)
                                </p>
                            </button>

                            <button
                                type="button"
                                onClick={() => setDeliveryType('delivery')}
                                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer min-h-[82px] ${
                                    deliveryType === 'delivery'
                                        ? 'border-[#00684A] bg-[#E7F4EF] ring-1 ring-[#00684A]'
                                        : 'border-[#DCE5E1] hover:bg-[#F6F9F8]'
                                }`}
                            >
                                <span className="material-symbols-outlined text-[#0D6E8A] text-[20px]">
                                    two_wheeler
                                </span>
                                <p className="text-xs font-bold text-[#10201B] mt-1">
                                    Delivery La Paz
                                </p>
                                <p className="text-[11px] text-[#4B6059]">
                                    Por zona / macrodistrito
                                </p>
                            </button>
                        </div>

                        {deliveryType === 'delivery' && (
                            <div className="space-y-2.5 pt-1">
                                <label className="text-xs font-semibold text-[#10201B] block">
                                    Selecciona tu zona de cobertura
                                </label>
                                {loadingZones ? (
                                    <p className="text-xs text-[#4B6059]">Cargando zonas...</p>
                                ) : zones.length === 0 ? (
                                    <p className="text-xs text-amber-800 bg-amber-50 p-2.5 rounded-xl border border-amber-200">
                                        No hay zonas de delivery configuradas. Puedes elegir Retiro en farmacia.
                                    </p>
                                ) : (
                                    <select
                                        value={selectedZone?.id || ''}
                                        onChange={(e) => {
                                            const found = zones.find((z) => z.id === e.target.value) || null;
                                            setSelectedZone(found);
                                        }}
                                        className="w-full h-11 px-3 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] text-xs font-semibold text-[#10201B] focus:outline-none focus:border-[#00684A]"
                                    >
                                        {zones.map((z) => (
                                            <option key={z.id} value={z.id}>
                                                {z.name} — {formatPublicBs(z.fee_cents)} (~{z.estimated_minutes} min)
                                            </option>
                                        ))}
                                    </select>
                                )}

                                {selectedZone && freeThresholdCents > 0 && (
                                    <div
                                        className={`p-2.5 rounded-xl text-[11px] font-medium ${
                                            missingForFreeCents === 0
                                                ? 'bg-[#E7F4EF] text-[#00523A] border border-[#00684A]/20'
                                                : 'bg-[#F6F9F8] text-[#4B6059] border border-[#DCE5E1]'
                                        }`}
                                    >
                                        {missingForFreeCents === 0 ? (
                                            <span>
                                                Envío gratis aplicado. Tu compra supera los{' '}
                                                <strong className="font-mono tabular-nums">
                                                    {formatPublicBs(freeThresholdCents)}
                                                </strong>.
                                            </span>
                                        ) : (
                                            <span>
                                                Agrega{' '}
                                                <strong className="font-mono tabular-nums">
                                                    {formatPublicBs(missingForFreeCents)}
                                                </strong>{' '}
                                                más para obtener envío gratis en {selectedZone.name}.
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* CUPÓN PROMOCIONAL */}
                    <div className="bg-white rounded-2xl border border-[#DCE5E1] p-4 sm:p-5 space-y-3 shadow-2xs">
                        <h2 className="font-display text-sm font-bold text-[#10201B] flex items-center gap-2">
                            <span className="material-symbols-outlined text-[#00684A] text-[20px]">
                                local_offer
                            </span>
                            <span>Cupón promocional</span>
                        </h2>

                        {appliedPromotion ? (
                            <div className="p-3 rounded-xl bg-[#E7F4EF] border border-[#00684A]/25 flex items-center justify-between gap-2">
                                <div>
                                    <span className="text-xs font-bold text-[#00523A] font-mono block">
                                        {appliedPromotion.coupon_code}
                                    </span>
                                    <span className="text-[11px] text-[#00684A]">
                                        {appliedPromotion.title} (
                                        {appliedPromotion.discount_type === 'percentage'
                                            ? `${appliedPromotion.discount_value}% OFF`
                                            : `${formatPublicBs(appliedPromotion.discount_value)} OFF`}
                                        )
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleRemoveCoupon}
                                    className="text-xs font-semibold text-[#D9383A] hover:underline px-2 py-1 cursor-pointer"
                                >
                                    Quitar
                                </button>
                            </div>
                        ) : (
                            <form onSubmit={handleApplyCoupon} className="space-y-2">
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        value={couponInput}
                                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                                        placeholder="Ej. SALUD15"
                                        aria-label="Código de cupón"
                                        className="flex-1 h-10 px-3 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] text-xs font-mono uppercase text-[#10201B] focus:bg-white focus:outline-none focus:border-[#00684A]"
                                    />
                                    <button
                                        type="submit"
                                        disabled={isValidatingCoupon}
                                        className="h-10 px-4 rounded-xl bg-[#10201B] hover:bg-[#1a332b] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer transition-colors"
                                    >
                                        {isValidatingCoupon ? 'Validando...' : 'Aplicar'}
                                    </button>
                                </div>
                                {couponError && (
                                    <p className="text-[11px] text-[#D9383A] font-medium">{couponError}</p>
                                )}
                            </form>
                        )}
                    </div>

                    {/* RESUMEN ECONÓMICO FINAL */}
                    <div className="bg-white rounded-2xl border border-[#DCE5E1] p-4 sm:p-5 space-y-4 shadow-2xs">
                        <h2 className="font-display text-sm font-bold text-[#10201B]">
                            Resumen del pedido
                        </h2>

                        <div className="space-y-2 text-xs">
                            <div className="flex justify-between text-[#4B6059]">
                                <span>Subtotal productos</span>
                                <span className="font-semibold font-mono tabular-nums text-[#10201B]">
                                    {formatPublicBs(totals.subtotalCents)}
                                </span>
                            </div>

                            {totals.discountCents > 0 && (
                                <div className="flex justify-between text-[#00684A] font-semibold">
                                    <span>
                                        {appliedPromotion
                                            ? `Cupón (${appliedPromotion.coupon_code})`
                                            : `Promo automática (${totals.appliedAutoPromotion?.title || 'Oferta'})`}
                                    </span>
                                    <span className="font-mono tabular-nums">
                                        -{formatPublicBs(totals.discountCents)}
                                    </span>
                                </div>
                            )}

                            <div className="flex justify-between text-[#4B6059]">
                                <span>
                                    Envío ({deliveryType === 'pickup' ? 'Retiro' : selectedZone?.name || 'Delivery'})
                                </span>
                                <span className="font-semibold font-mono tabular-nums text-[#10201B]">
                                    {totals.deliveryFeeCents === 0
                                        ? 'Gratis'
                                        : formatPublicBs(totals.deliveryFeeCents)}
                                </span>
                            </div>

                            <div className="border-t border-[#DCE5E1] pt-3 flex justify-between items-baseline">
                                <span className="text-sm font-bold text-[#10201B]">Total a pagar</span>
                                <span className="text-xl font-bold font-mono tabular-nums text-[#00684A]">
                                    {formatPublicBs(totals.totalCents)}
                                </span>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={handleProceedCheckout}
                            className="w-full min-h-[48px] py-3 rounded-xl bg-[#00684A] hover:bg-[#00523A] text-white text-sm font-semibold shadow-sm transition-colors active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2"
                        >
                            <span>Continuar al pago QR</span>
                            <span className="material-symbols-outlined text-[18px]">qr_code_2</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* BARRA INFERIOR FIJA EN MÓVIL (375px) */}
            <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#DCE5E1] px-3 py-2.5 shadow-lg">
                <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
                    <div>
                        <span className="text-[10px] text-[#4B6059] block">Total a pagar</span>
                        <span className="text-base font-bold font-mono tabular-nums text-[#00684A]">
                            {formatPublicBs(totals.totalCents)}
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={handleProceedCheckout}
                        className="flex-1 max-w-[230px] h-11 px-4 rounded-xl bg-[#00684A] hover:bg-[#00523A] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                    >
                        <span>Continuar al pago QR</span>
                        <span className="material-symbols-outlined text-[17px]">qr_code_2</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
