import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
    usePublicBanners,
    usePublicCategories,
    usePublicProducts,
    useActiveAutomaticPromotions,
} from '../catalog/useStorefrontCatalog';
import {
    getPublicStoreSettings,
    getPublicDeliveryZones,
} from '../services/storefrontService';
import { getBestDirectProductDiscount } from '../cart/cartCalculations';
import ProductCard, { formatPublicBs } from '../catalog/ProductCard';
import { WhatsAppIcon, PharmacyLogoMark } from '@/components/common/BrandIcons';

const CATEGORY_ICON_STYLES = [
    { bg: 'bg-emerald-100', text: 'text-emerald-700', ring: 'ring-emerald-200/80' },
    { bg: 'bg-sky-100', text: 'text-sky-700', ring: 'ring-sky-200/80' },
    { bg: 'bg-amber-100', text: 'text-amber-700', ring: 'ring-amber-200/80' },
    { bg: 'bg-rose-100', text: 'text-rose-700', ring: 'ring-rose-200/80' },
    { bg: 'bg-violet-100', text: 'text-violet-700', ring: 'ring-violet-200/80' },
    { bg: 'bg-teal-100', text: 'text-teal-700', ring: 'ring-teal-200/80' },
];

const CATEGORY_PASTEL_HALOS = [
    'bg-emerald-50 ring-emerald-200/70',
    'bg-sky-50 ring-sky-200/70',
    'bg-amber-50 ring-amber-200/70',
    'bg-rose-50 ring-rose-200/70',
    'bg-violet-50 ring-violet-200/70',
    'bg-teal-50 ring-teal-200/70',
];

function formatCategoryName(name: string): string {
    const clean = (name || '').trim();
    if (!clean) return '';
    return clean
        .toLowerCase()
        .replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}

function buildWhatsAppHref(phone?: string | null, message?: string): string | null {
    const digits = (phone || '').replace(/\D/g, '');
    if (digits.length < 7) return null;
    const normalized = digits.startsWith('591') ? digits : `591${digits}`;
    const query = message ? `?text=${encodeURIComponent(message)}` : '';
    return `https://wa.me/${normalized}${query}`;
}

export default function HomePage() {
    const navigate = useNavigate();
    const { data: banners = [], isLoading: loadingBanners } = usePublicBanners();
    const { data: categories = [] } = usePublicCategories();
    const { data: autoPromos = [] } = useActiveAutomaticPromotions();
    const { data: storeSettings } = useQuery({
        queryKey: ['public-store-settings'],
        queryFn: getPublicStoreSettings,
        staleTime: 1000 * 60 * 5,
    });
    const { data: deliveryZones = [] } = useQuery({
        queryKey: ['public-delivery-zones'],
        queryFn: getPublicDeliveryZones,
        staleTime: 1000 * 60 * 5,
    });
    const { data: catalogProducts = [], isLoading: loadingProducts } = usePublicProducts({
        onlyInStock: true,
        limit: 24,
    });

    const [activeSlide, setActiveSlide] = useState(0);
    const brandName = storeSettings?.business_name?.trim() || 'Farmacia Digital';
    const whatsappHref = buildWhatsAppHref(
        storeSettings?.phone,
        `Hola ${brandName}, necesito asesoría farmacéutica o cotizar un medicamento.`
    );

    // Auto-play del carrusel cada 5 segundos
    useEffect(() => {
        if (banners.length <= 1) return;
        const timer = setInterval(() => {
            setActiveSlide((prev) => (prev + 1) % banners.length);
        }, 5000);
        return () => clearInterval(timer);
    }, [banners.length]);

    const currentBanner = banners[activeSlide];

    // Productos con oferta automática vigente ("Ofertas Relámpago")
    const flashOfferProducts = useMemo(() => {
        if (!autoPromos.length || !catalogProducts.length) return [];
        return catalogProducts
            .filter((p) => getBestDirectProductDiscount(p, autoPromos) !== null)
            .slice(0, 8);
    }, [catalogProducts, autoPromos]);

    const featuredProducts = useMemo(() => catalogProducts.slice(0, 8), [catalogProducts]);

    // Datos reales de promociones y delivery para tarjetas de portada
    const leadPromo = autoPromos[0] || null;
    const fastestZone = useMemo(() => {
        if (!deliveryZones.length) return null;
        return [...deliveryZones].sort(
            (a, b) => (a.estimated_minutes || 999) - (b.estimated_minutes || 999)
        )[0];
    }, [deliveryZones]);

    const handleBannerClick = (linkUrl?: string | null) => {
        if (!linkUrl) return;
        if (linkUrl.startsWith('http://') || linkUrl.startsWith('https://')) {
            window.open(linkUrl, '_blank', 'noopener,noreferrer');
        } else {
            navigate(linkUrl);
        }
    };

    return (
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-8 sm:space-y-10">
            {/* 1. HERO ASIMÉTRICO 8 + 4 COLUMNAS */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* 8 COLUMNAS (IZQUIERDA): CARRUSEL DE ALTO IMPACTO */}
                <div className="lg:col-span-8 relative rounded-3xl overflow-hidden shadow-md border border-[#DCE5E1] min-h-[280px] sm:min-h-[340px] bg-gradient-to-br from-tertiary-container via-tertiary to-primary text-white">
                    {loadingBanners ? (
                        <div className="h-full min-h-[280px] sm:min-h-[340px] flex items-center justify-center">
                            <span className="material-symbols-outlined text-4xl animate-spin text-primary-fixed">
                                progress_activity
                            </span>
                        </div>
                    ) : banners.length === 0 ? (
                        /* Fallback comercial atractivo si aún no hay banners cargados */
                        <div className="h-full min-h-[280px] sm:min-h-[340px] p-6 sm:p-10 flex flex-col justify-between gap-5 relative overflow-hidden">
                            <div className="absolute -right-14 -bottom-14 w-64 h-64 rounded-full bg-white/10 blur-2xl pointer-events-none" />
                            <div className="space-y-3 relative z-10 max-w-xl">
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-error text-white text-[11px] font-extrabold tracking-wide shadow-sm">
                                    <span className="material-symbols-outlined text-[14px]">bolt</span>
                                    <span>Ofertas y entregas hoy en La Paz</span>
                                </span>
                                <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                                    Tu farmacia en línea con descuentos directos y envío rápido
                                </h1>
                                <p className="text-xs sm:text-sm text-emerald-50/95 leading-relaxed max-w-lg">
                                    Encuentra medicamentos originales, aprovecha promociones activas y paga con QR Simple desde tu celular.
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 relative z-10">
                                <Link
                                    to={flashOfferProducts.length > 0 ? '/catalogo?ofertas=1' : '/catalogo'}
                                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-primary-fixed text-on-primary-fixed hover:bg-white text-xs sm:text-sm font-extrabold shadow-md transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[18px]">local_offer</span>
                                    <span>
                                        {flashOfferProducts.length > 0
                                            ? 'Ver ofertas activas'
                                            : 'Explorar catálogo'}
                                    </span>
                                </Link>
                                <Link
                                    to="/receta"
                                    className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs sm:text-sm font-bold backdrop-blur-xs transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[18px]">prescriptions</span>
                                    <span>Cotizar receta</span>
                                </Link>
                            </div>
                        </div>
                    ) : (
                        <div className="relative h-full min-h-[280px] sm:min-h-[340px] group">
                            <img
                                src={currentBanner.image_url}
                                alt={currentBanner.title}
                                onClick={() => handleBannerClick(currentBanner.link_url)}
                                className={`absolute inset-0 w-full h-full object-cover ${
                                    currentBanner.link_url ? 'cursor-pointer' : ''
                                }`}
                            />
                            <div className="absolute inset-0 bg-gradient-to-r from-[#004d36]/90 via-tertiary/65 to-primary/25 pointer-events-none" />

                            <div className="relative z-10 h-full min-h-[280px] sm:min-h-[340px] p-6 sm:p-10 pb-12 flex flex-col justify-end sm:justify-center items-start space-y-3 pointer-events-none max-w-2xl">
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-error text-white text-[11px] font-extrabold tracking-wide shadow-sm">
                                    <span className="material-symbols-outlined text-[14px]">local_fire_department</span>
                                    <span>Promoción destacada</span>
                                </span>
                                <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight drop-shadow-sm">
                                    {currentBanner.title}
                                </h1>
                                {currentBanner.subtitle && (
                                    <p className="text-xs sm:text-sm text-emerald-50/95 max-w-lg line-clamp-2 drop-shadow-xs">
                                        {currentBanner.subtitle}
                                    </p>
                                )}
                                <button
                                    type="button"
                                    onClick={() =>
                                        currentBanner.link_url
                                            ? handleBannerClick(currentBanner.link_url)
                                            : navigate('/catalogo')
                                    }
                                    className="pointer-events-auto mt-1 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-primary-fixed text-on-primary-fixed hover:bg-white text-xs sm:text-sm font-extrabold shadow-md transition-colors cursor-pointer"
                                >
                                    <span>{currentBanner.link_url ? 'Aprovechar ahora' : 'Ver catálogo'}</span>
                                    <span className="material-symbols-outlined text-[17px]">arrow_forward</span>
                                </button>
                            </div>

                            {banners.length > 1 && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setActiveSlide(
                                                (prev) => (prev - 1 + banners.length) % banners.length
                                            )
                                        }
                                        className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/45 hover:bg-black/75 text-white flex items-center justify-center opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                                        aria-label="Banner anterior"
                                    >
                                        <span className="material-symbols-outlined text-lg">chevron_left</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setActiveSlide((prev) => (prev + 1) % banners.length)
                                        }
                                        className="absolute right-2.5 sm:right-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/45 hover:bg-black/75 text-white flex items-center justify-center opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                                        aria-label="Siguiente banner"
                                    >
                                        <span className="material-symbols-outlined text-lg">chevron_right</span>
                                    </button>

                                    <div className="absolute bottom-3.5 left-6 sm:left-10 z-20 flex items-center gap-1.5">
                                        {banners.map((b, idx) => (
                                            <button
                                                key={b.id}
                                                type="button"
                                                onClick={() => setActiveSlide(idx)}
                                                className={`h-2 rounded-full transition-all cursor-pointer ${
                                                    idx === activeSlide
                                                        ? 'w-7 bg-primary-fixed'
                                                        : 'w-2 bg-white/55 hover:bg-white/85'
                                                }`}
                                                aria-label={`Banner ${idx + 1}`}
                                            />
                                        ))}
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                </div>

                {/* 4 COLUMNAS (DERECHA): DOS TARJETAS PROMOCIONALES APILADAS */}
                <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
                    {/* Tarjeta 1: Promoción activa de Supabase (promotions) */}
                    <Link
                        to="/catalogo?ofertas=1"
                        className="rounded-3xl p-5 bg-gradient-to-br from-rose-50 via-white to-amber-50 border border-rose-200/80 hover:border-error/60 hover:shadow-md transition-all flex flex-col justify-between gap-3 group"
                    >
                        <div className="flex items-start justify-between gap-2">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-error text-white text-[10px] font-extrabold">
                                <span className="material-symbols-outlined text-[13px]">bolt</span>
                                <span>
                                    {leadPromo
                                        ? leadPromo.discount_type === 'percentage'
                                            ? `Hasta -${leadPromo.discount_value}%`
                                            : `Ahorra ${formatPublicBs(leadPromo.discount_value)}`
                                        : 'Descuentos web'}
                                </span>
                            </span>
                            <span className="w-9 h-9 rounded-2xl bg-rose-100 text-error flex items-center justify-center group-hover:scale-105 transition-transform">
                                <span className="material-symbols-outlined text-[20px]">sell</span>
                            </span>
                        </div>
                        <div>
                            <h2 className="font-display text-base font-extrabold text-[#10201B] leading-snug">
                                {leadPromo ? leadPromo.title : 'Ofertas Relámpago del Día'}
                            </h2>
                            <p className="text-xs text-[#4B6059] mt-1 line-clamp-2">
                                {autoPromos.length > 0
                                    ? `${autoPromos.length} ${autoPromos.length === 1 ? 'promoción automática vigente' : 'promociones automáticas vigentes'} aplicadas directo al carrito.`
                                    : 'Descuentos especiales en medicamentos y cuidado personal.'}
                            </p>
                        </div>
                        <span className="text-xs font-extrabold text-error inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                            <span>Ver productos en oferta</span>
                            <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                        </span>
                    </Link>

                    {/* Tarjeta 2: Club / Atención Farmacéutica WhatsApp */}
                    {whatsappHref ? (
                        <a
                            href={whatsappHref}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-3xl p-5 bg-gradient-to-br from-emerald-50 via-white to-teal-50 border border-emerald-200 hover:border-primary/60 hover:shadow-md transition-all flex flex-col justify-between gap-3 group"
                        >
                            <div className="flex items-start justify-between gap-2">
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#25D366] text-white text-[10px] font-extrabold">
                                    <WhatsAppIcon className="w-3.5 h-3.5" />
                                    <span>Atención en línea</span>
                                </span>
                                <span className="w-9 h-9 rounded-2xl bg-[#25D366]/15 text-[#128C7E] flex items-center justify-center group-hover:scale-105 transition-transform">
                                    <WhatsAppIcon className="w-5 h-5" />
                                </span>
                            </div>
                            <div>
                                <h2 className="font-display text-base font-extrabold text-[#10201B] leading-snug">
                                    Asesoría farmacéutica por WhatsApp
                                </h2>
                                <p className="text-xs text-[#4B6059] mt-1">
                                    Consulta dosis, alternativas o disponibilidad al instante con nuestro personal.
                                </p>
                            </div>
                            <span className="text-xs font-extrabold text-primary inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                                <span>Escribir por WhatsApp</span>
                                <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                            </span>
                        </a>
                    ) : (
                        <Link
                            to="/receta"
                            className="rounded-3xl p-5 bg-gradient-to-br from-emerald-50 via-white to-teal-50 border border-emerald-200 hover:border-primary/60 hover:shadow-md transition-all flex flex-col justify-between gap-3 group"
                        >
                            <div className="flex items-start justify-between gap-2">
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary text-white text-[10px] font-extrabold">
                                    <span className="material-symbols-outlined text-[13px]">prescriptions</span>
                                    <span>Servicio Farmacéutico</span>
                                </span>
                                <span className="w-9 h-9 rounded-2xl bg-emerald-100 text-primary flex items-center justify-center group-hover:scale-105 transition-transform">
                                    <span className="material-symbols-outlined text-[20px]">medication</span>
                                </span>
                            </div>
                            <div>
                                <h2 className="font-display text-base font-extrabold text-[#10201B] leading-snug">
                                    Cotización rápida de recetas médicas
                                </h2>
                                <p className="text-xs text-[#4B6059] mt-1">
                                    Sube la foto de tu receta y recibe el presupuesto directo en tu WhatsApp.
                                </p>
                            </div>
                            <span className="text-xs font-extrabold text-primary inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                                <span>Cotizar mi receta</span>
                                <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                            </span>
                        </Link>
                    )}
                </div>
            </section>

            {/* 2. FRANJA DE ACCESOS RÁPIDOS DE 6 TARJETAS */}
            <section aria-label="Accesos rápidos" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <Link
                    to="/receta"
                    className="p-3.5 rounded-2xl bg-white border border-[#DCE5E1] hover:border-teal-400 hover:shadow-md hover:-translate-y-0.5 transition-all flex items-center gap-3"
                >
                    <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[22px]">prescriptions</span>
                    </div>
                    <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#10201B] truncate">Cotiza tu Receta</p>
                        <p className="text-[11px] text-[#4B6059] truncate">Respuesta por WhatsApp</p>
                    </div>
                </Link>

                <Link
                    to="/carrito"
                    className="p-3.5 rounded-2xl bg-white border border-[#DCE5E1] hover:border-sky-400 hover:shadow-md hover:-translate-y-0.5 transition-all flex items-center gap-3"
                >
                    <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[22px]">storefront</span>
                    </div>
                    <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#10201B] truncate">Retiro en Farmacia</p>
                        <p className="text-[11px] text-primary font-semibold truncate">Gratis · Sin filas</p>
                    </div>
                </Link>

                <Link
                    to="/catalogo"
                    className="p-3.5 rounded-2xl bg-white border border-[#DCE5E1] hover:border-amber-400 hover:shadow-md hover:-translate-y-0.5 transition-all flex items-center gap-3"
                >
                    <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[22px]">two_wheeler</span>
                    </div>
                    <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#10201B] truncate">Envío Express</p>
                        <p className="text-[11px] text-[#4B6059] font-mono tabular-nums truncate">
                            {fastestZone
                                ? `${formatPublicBs(fastestZone.fee_cents)} · ~${fastestZone.estimated_minutes} min`
                                : 'Cobertura La Paz'}
                        </p>
                    </div>
                </Link>

                <Link
                    to="/catalogo?ofertas=1"
                    className="p-3.5 rounded-2xl bg-white border border-[#DCE5E1] hover:border-error/60 hover:shadow-md hover:-translate-y-0.5 transition-all flex items-center gap-3"
                >
                    <div className="w-10 h-10 rounded-xl bg-rose-100 text-error flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[22px]">local_fire_department</span>
                    </div>
                    <div className="min-w-0">
                        <p className="text-xs font-extrabold text-error truncate">Ofertas Activas</p>
                        <p className="text-[11px] text-[#4B6059] truncate">
                            {autoPromos.length > 0
                                ? `${autoPromos.length} promos vigentes`
                                : 'Descuentos especiales'}
                        </p>
                    </div>
                </Link>

                <Link
                    to="/catalogo"
                    className="p-3.5 rounded-2xl bg-white border border-[#DCE5E1] hover:border-violet-400 hover:shadow-md hover:-translate-y-0.5 transition-all flex items-center gap-3"
                >
                    <div className="w-10 h-10 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[22px]">medication</span>
                    </div>
                    <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#10201B] truncate">Catálogo Completo</p>
                        <p className="text-[11px] text-[#4B6059] truncate">Stock en tiempo real</p>
                    </div>
                </Link>

                {whatsappHref ? (
                    <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noreferrer"
                        className="p-3.5 rounded-2xl bg-[#25D366] hover:bg-[#1fb858] text-white shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all flex items-center gap-3"
                    >
                        <div className="w-10 h-10 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
                            <WhatsAppIcon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs font-extrabold truncate">WhatsApp Farmacéutico</p>
                            <p className="text-[11px] text-white/90 truncate">Chatea ahora</p>
                        </div>
                    </a>
                ) : (
                    <Link
                        to="/receta"
                        className="p-3.5 rounded-2xl bg-[#25D366] hover:bg-[#1fb858] text-white shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all flex items-center gap-3"
                    >
                        <div className="w-10 h-10 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
                            <WhatsAppIcon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs font-extrabold truncate">WhatsApp Farmacéutico</p>
                            <p className="text-[11px] text-white/90 truncate">Envíanos tu consulta</p>
                        </div>
                    </Link>
                )}
            </section>

            {/* 3. VITRINA "OFERTAS RELÁMPAGO" (CUANDO HAY PROMOCIONES ACTIVAS) */}
            {flashOfferProducts.length > 0 && (
                <section className="rounded-3xl overflow-hidden border border-rose-200 bg-white shadow-sm">
                    <div className="bg-gradient-to-r from-[#10201B] via-[#1b362d] to-error px-5 sm:px-6 py-4 text-white flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-2xl bg-error text-white flex items-center justify-center shadow-sm shrink-0">
                                <span className="material-symbols-outlined text-[22px]">bolt</span>
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight">
                                        Ofertas Relámpago
                                    </h2>
                                    <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed text-[10px] font-extrabold">
                                        {flashOfferProducts.length} en promo
                                    </span>
                                </div>
                                <p className="text-xs text-slate-200">
                                    Precios rebajados automáticamente sin necesidad de cupón
                                </p>
                            </div>
                        </div>

                        <Link
                            to="/catalogo?ofertas=1"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-[#10201B] hover:bg-primary-fixed text-xs font-extrabold transition-colors"
                        >
                            <span>Ver todas las ofertas</span>
                            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                        </Link>
                    </div>

                    <div className="p-4 sm:p-5 bg-rose-50/40">
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                            {flashOfferProducts.map((product) => (
                                <ProductCard key={product.id} product={product} />
                            ))}
                        </div>
                    </div>
                </section>
            )}

            {/* 4. CATEGORÍAS VISUALES (CIRCULAR CON FOTO/COLOR PASTEL POR ÍNDICE) */}
            {categories.length > 0 && (
                <section className="space-y-4">
                    <div className="flex items-end justify-between gap-3">
                        <div>
                            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#10201B] tracking-tight">
                                Explora por categoría
                            </h2>
                            <p className="text-xs text-[#4B6059]">
                                Encuentra rápido el tratamiento o producto de cuidado que necesitas
                            </p>
                        </div>
                        <Link
                            to="/catalogo"
                            className="text-xs font-extrabold text-primary hover:underline underline-offset-2 shrink-0"
                        >
                            Ver catálogo
                        </Link>
                    </div>

                    <div className="flex sm:grid sm:grid-cols-4 md:grid-cols-6 gap-3 overflow-x-auto pb-1 sm:pb-0 snap-x scrollbar-none">
                        {categories.slice(0, 12).map((cat, idx) => {
                            const palette = CATEGORY_ICON_STYLES[idx % CATEGORY_ICON_STYLES.length];
                            const halo = CATEGORY_PASTEL_HALOS[idx % CATEGORY_PASTEL_HALOS.length];
                            return (
                                <Link
                                    key={cat.id}
                                    to={`/catalogo?cat=${cat.id}`}
                                    className="min-w-[118px] sm:min-w-0 snap-start p-3.5 rounded-2xl bg-white border border-[#DCE5E1] hover:border-primary/60 hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col items-center text-center gap-2.5 group shrink-0"
                                >
                                    {cat.image_url ? (
                                        <div
                                            className={`w-14 h-14 rounded-full p-1.5 ring-2 ${halo} flex items-center justify-center overflow-hidden transition-transform group-hover:scale-105`}
                                        >
                                            <img
                                                src={cat.image_url}
                                                alt={cat.name}
                                                className="w-full h-full object-cover rounded-full"
                                            />
                                        </div>
                                    ) : (
                                        <div
                                            className={`w-14 h-14 rounded-full ${palette.bg} ${palette.text} ring-2 ${palette.ring} flex items-center justify-center transition-transform group-hover:scale-105`}
                                        >
                                            <span className="material-symbols-outlined text-[24px]">
                                                {cat.icon || 'category'}
                                            </span>
                                        </div>
                                    )}
                                    <span className="text-xs font-bold text-[#10201B] line-clamp-2 leading-tight">
                                        {formatCategoryName(cat.name)}
                                    </span>
                                </Link>
                            );
                        })}
                    </div>
                </section>
            )}

            {/* 5. VITRINA GENERAL DE PRODUCTOS DISPONIBLES */}
            <section className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#10201B] tracking-tight">
                            Medicamentos y productos disponibles
                        </h2>
                        <p className="text-xs text-[#4B6059]">
                            Stock verificado en sucursal para envío en La Paz o retiro inmediato
                        </p>
                    </div>
                    <Link
                        to="/catalogo"
                        className="px-4 py-2 rounded-xl bg-[#10201B] hover:bg-[#1a332b] text-white text-xs font-bold transition-colors"
                    >
                        Ver todo el catálogo
                    </Link>
                </div>

                {loadingProducts ? (
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                        {[1, 2, 3, 4].map((n) => (
                            <div
                                key={n}
                                className="h-72 rounded-2xl bg-white border border-[#DCE5E1] animate-pulse"
                            />
                        ))}
                    </div>
                ) : featuredProducts.length === 0 ? (
                    <div className="p-10 text-center bg-white rounded-2xl border border-[#DCE5E1] text-xs text-[#4B6059]">
                        Aún no hay productos disponibles en el catálogo público.
                    </div>
                ) : (
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                        {featuredProducts.map((product) => (
                            <ProductCard key={product.id} product={product} />
                        ))}
                    </div>
                )}
            </section>

            {/* 6. BANNER DE RECETA MÉDICA DE ALTO IMPACTO */}
            <section className="rounded-3xl bg-gradient-to-br from-inverse-surface via-primary to-primary-container text-white p-6 sm:p-8 shadow-lg overflow-hidden relative">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                    <div className="lg:col-span-7 space-y-4">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-primary-fixed text-xs font-bold">
                            <PharmacyLogoMark size="sm" variant="dark" />
                            <span>Atención farmacéutica · {brandName}</span>
                        </div>
                        <h2 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
                            ¿Tienes una receta escrita a mano?
                        </h2>
                        <p className="text-xs sm:text-sm text-emerald-50/90 max-w-xl leading-relaxed">
                            No busques medicamento por medicamento. Envíanos una foto legible y nuestro equipo prepara tu cotización completa.
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
                            <div className="p-3 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-xs">
                                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary-fixed text-on-primary-fixed font-extrabold text-[11px] mb-1.5">
                                    1
                                </span>
                                <p className="font-bold">Sube tu foto</p>
                                <p className="text-[11px] text-emerald-50/80 mt-0.5">
                                    Toma una captura clara de tu receta
                                </p>
                            </div>
                            <div className="p-3 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-xs">
                                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary-fixed text-on-primary-fixed font-extrabold text-[11px] mb-1.5">
                                    2
                                </span>
                                <p className="font-bold">Cotizamos al instante</p>
                                <p className="text-[11px] text-emerald-50/80 mt-0.5">
                                    Validamos stock y marcas disponibles
                                </p>
                            </div>
                            <div className="p-3 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-xs">
                                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary-fixed text-on-primary-fixed font-extrabold text-[11px] mb-1.5">
                                    3
                                </span>
                                <p className="font-bold">Recibe en tu casa</p>
                                <p className="text-[11px] text-emerald-50/80 mt-0.5">
                                    Coordinamos pago QR y envío rápido
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="lg:col-span-5">
                        <div className="bg-white text-[#10201B] rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
                            <Link
                                to="/receta"
                                className="block p-4 rounded-xl bg-[#F6F9F8] hover:bg-emerald-50 border-2 border-dashed border-primary/40 hover:border-primary text-center space-y-1.5 transition-colors group"
                            >
                                <span className="material-symbols-outlined text-3xl text-primary group-hover:scale-110 transition-transform inline-block">
                                    add_a_photo
                                </span>
                                <p className="font-display text-sm font-extrabold text-[#10201B]">
                                    Subir receta en la web ahora
                                </p>
                                <p className="text-[11px] text-[#4B6059]">
                                    Privado y confidencial · Respuesta rápida
                                </p>
                            </Link>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <Link
                                    to="/receta"
                                    className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-primary hover:bg-[#00523A] text-white text-xs font-bold transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[17px]">upload_file</span>
                                    <span>Ir al formulario</span>
                                </Link>

                                {whatsappHref ? (
                                    <a
                                        href={whatsappHref}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-[#25D366] hover:bg-[#1fb858] text-white text-xs font-bold shadow-xs transition-colors"
                                    >
                                        <WhatsAppIcon className="w-4 h-4 shrink-0" />
                                        <span>Enviar por WhatsApp</span>
                                    </a>
                                ) : (
                                    <Link
                                        to="/receta"
                                        className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-[#25D366] hover:bg-[#1fb858] text-white text-xs font-bold shadow-xs transition-colors"
                                    >
                                        <WhatsAppIcon className="w-4 h-4 shrink-0" />
                                        <span>Cotizar ahora</span>
                                    </Link>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </section>
        </div>
    );
}
