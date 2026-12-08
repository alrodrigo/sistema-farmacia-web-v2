import { useState, useEffect, useRef } from 'react';
import { Outlet, Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/authStore';
import { supabase } from '@/lib/supabase';
import { useStorefrontCartStore } from '../cart/storefrontCartStore';
import {
    usePredictiveSearch,
    useActiveAutomaticPromotions,
    usePublicCategories,
} from '../catalog/useStorefrontCatalog';
import {
    getPublicStoreSettings,
    getPublicDeliveryZones,
} from '../services/storefrontService';
import { getBestDirectProductDiscount } from '../cart/cartCalculations';
import { formatPublicBs } from '../catalog/ProductCard';
import { WhatsAppIcon, PharmacyLogoMark } from '@/components/common/BrandIcons';

function buildWhatsAppHref(phone?: string | null, message?: string): string | null {
    const digits = (phone || '').replace(/\D/g, '');
    if (digits.length < 7) return null;
    const normalized = digits.startsWith('591') ? digits : `591${digits}`;
    const text = message ? `?text=${encodeURIComponent(message)}` : '';
    return `https://wa.me/${normalized}${text}`;
}

function capitalizeLabel(text: string): string {
    const clean = (text || '').trim();
    if (!clean) return '';
    return clean
        .toLowerCase()
        .replace(/(^|\s)\S/g, (ch) => ch.toUpperCase());
}

export default function StorefrontLayout() {
    const navigate = useNavigate();
    const location = useLocation();
    const { user, clearUser } = useAuthStore();
    const totalItems = useStorefrontCartStore((s) =>
        s.items.reduce((sum, item) => sum + item.quantity, 0)
    );
    const selectedZone = useStorefrontCartStore((s) => s.selectedZone);
    const setSelectedZone = useStorefrontCartStore((s) => s.setSelectedZone);
    const setDeliveryType = useStorefrontCartStore((s) => s.setDeliveryType);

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

    const { data: publicCategories = [] } = usePublicCategories();

    useEffect(() => {
        if (!selectedZone && deliveryZones.length > 0) {
            setSelectedZone(deliveryZones[0]);
        }
    }, [selectedZone, deliveryZones, setSelectedZone]);

    const activeZone = selectedZone || deliveryZones[0] || null;
    const brandName = storeSettings?.business_name?.trim() || 'Farmacia Digital';
    const storeAddress = storeSettings?.address?.trim() || 'La Paz, Bolivia';
    const whatsappHref = buildWhatsAppHref(
        storeSettings?.phone,
        `Hola ${brandName}, quisiera consultar disponibilidad de un medicamento.`
    );

    const handleZoneChange = (zoneId: string) => {
        const found = deliveryZones.find((z) => z.id === zoneId) || null;
        if (found) {
            setSelectedZone(found);
            setDeliveryType('delivery');
        }
    };

    const handleCustomerLogout = async () => {
        await supabase.auth.signOut();
        clearUser();
        navigate('/');
    };

    // Buscador predictivo en cabecera
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedQuery, setDebouncedQuery] = useState('');
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const searchContainerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const t = setTimeout(() => setDebouncedQuery(searchQuery), 220);
        return () => clearTimeout(t);
    }, [searchQuery]);

    useEffect(() => {
        const onClickOutside = (e: MouseEvent) => {
            if (
                searchContainerRef.current &&
                !searchContainerRef.current.contains(e.target as Node)
            ) {
                setIsDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', onClickOutside);
        return () => document.removeEventListener('mousedown', onClickOutside);
    }, []);

    const { data: predictiveResults = [], isFetching: isSearching } =
        usePredictiveSearch(debouncedQuery);
    const { data: autoPromos = [] } = useActiveAutomaticPromotions();

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const q = searchQuery.trim();
        setIsDropdownOpen(false);
        navigate(q ? `/catalogo?q=${encodeURIComponent(q)}` : '/catalogo');
    };

    const handleSelectSuggestion = (productName: string) => {
        setSearchQuery(productName);
        setIsDropdownOpen(false);
        navigate(`/catalogo?q=${encodeURIComponent(productName)}`);
    };

    const isOffersActive =
        location.pathname === '/catalogo' &&
        new URLSearchParams(location.search).get('ofertas') === '1';
    const activeCatParam = new URLSearchParams(location.search).get('cat');

    return (
        <div className="min-h-screen flex flex-col bg-[#F6F9F8] text-[#10201B] font-sans antialiased">
            {/* FRANJA SUPERIOR COMERCIAL: ZONA DE ENTREGA + ENVÍO EXPRESS + WHATSAPP */}
            <div className="bg-gradient-to-r from-[#004d36] via-[#00684A] to-[#007a56] text-white text-[11px] font-medium py-1.5 px-3 sm:px-4 border-b border-white/10">
                <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed font-extrabold text-[10px] tracking-wide shrink-0 shadow-2xs">
                            <span className="material-symbols-outlined text-[13px]">bolt</span>
                            <span>Envío Express</span>
                            {activeZone?.estimated_minutes ? (
                                <span className="font-mono tabular-nums">
                                    · ~{activeZone.estimated_minutes} min
                                </span>
                            ) : null}
                        </span>

                        {deliveryZones.length > 0 ? (
                            <label className="inline-flex items-center gap-1 text-emerald-50 min-w-0">
                                <span className="material-symbols-outlined text-[14px] text-primary-fixed shrink-0">
                                    location_on
                                </span>
                                <span className="hidden md:inline text-emerald-100/90 shrink-0">
                                    Zona:
                                </span>
                                <select
                                    value={activeZone?.id || ''}
                                    onChange={(e) => handleZoneChange(e.target.value)}
                                    aria-label="Seleccionar zona de entrega"
                                    className="bg-white/15 hover:bg-white/20 text-white font-semibold text-[11px] rounded-lg px-2 py-0.5 border border-white/20 focus:outline-none cursor-pointer max-w-[155px] sm:max-w-[210px] truncate"
                                >
                                    {deliveryZones.map((zone) => (
                                        <option
                                            key={zone.id}
                                            value={zone.id}
                                            className="text-slate-900 bg-white"
                                        >
                                            {zone.name} ({formatPublicBs(zone.fee_cents)})
                                        </option>
                                    ))}
                                </select>
                            </label>
                        ) : (
                            <span className="inline-flex items-center gap-1 text-emerald-50 truncate">
                                <span className="material-symbols-outlined text-[14px] text-primary-fixed">
                                    location_on
                                </span>
                                <span className="truncate">{storeAddress}</span>
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                        <Link
                            to="/receta"
                            className="hidden sm:inline-flex items-center gap-1 text-emerald-50 hover:text-primary-fixed font-semibold transition-colors"
                        >
                            <span className="material-symbols-outlined text-[14px]">prescriptions</span>
                            <span>Cotiza tu receta</span>
                        </Link>

                        {whatsappHref ? (
                            <a
                                href={whatsappHref}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#25D366] hover:bg-[#1fb858] text-white font-bold text-[10px] sm:text-[11px] shadow-2xs transition-colors"
                            >
                                <WhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
                                <span>WhatsApp</span>
                            </a>
                        ) : (
                            <Link
                                to="/receta"
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold text-[10px] sm:text-[11px] transition-colors"
                            >
                                <span className="material-symbols-outlined text-[13px]">support_agent</span>
                                <span>Atención online</span>
                            </Link>
                        )}
                    </div>
                </div>
            </div>

            {/* CABECERA COMERCIAL STICKY */}
            <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#DCE5E1] shadow-2xs">
                <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2.5 sm:gap-5">
                    {/* LOGO / MARCA CON NOMBRE Y LOGO REAL DE LA FARMACIA */}
                    <Link to="/" className="flex items-center gap-2.5 shrink-0 min-w-0">
                        <PharmacyLogoMark size="md" variant="light" />
                        <span className="font-display text-base sm:text-lg font-extrabold tracking-wide uppercase text-[#10201B] truncate max-w-[165px] sm:max-w-[240px]">
                            {brandName}
                        </span>
                    </Link>

                    {/* BUSCADOR PREDICTIVO CENTRAL */}
                    <div
                        ref={searchContainerRef}
                        className="relative flex-1 min-w-[220px] max-w-xl order-3 md:order-2 w-full md:w-auto"
                    >
                        <form onSubmit={handleSearchSubmit} className="relative flex items-center">
                            <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-primary text-[20px] pointer-events-none">
                                search
                            </span>
                            <input
                                type="text"
                                value={searchQuery}
                                onFocus={() => searchQuery.trim().length >= 2 && setIsDropdownOpen(true)}
                                onChange={(e) => {
                                    setSearchQuery(e.target.value);
                                    setIsDropdownOpen(e.target.value.trim().length >= 2);
                                }}
                                placeholder="Busca medicamentos, vitaminas o principio activo..."
                                aria-label="Buscar medicamentos"
                                className="w-full h-10 sm:h-11 pl-10 pr-24 rounded-2xl bg-[#F6F9F8] border-2 border-[#DCE5E1] text-xs sm:text-sm text-[#10201B] placeholder:text-[#4B6059]/75 focus:bg-white focus:outline-none focus:border-primary transition-colors"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearchQuery('');
                                        setDebouncedQuery('');
                                        setIsDropdownOpen(false);
                                    }}
                                    className="absolute right-[74px] top-1/2 -translate-y-1/2 p-1 text-[#4B6059] hover:text-[#10201B] cursor-pointer"
                                    aria-label="Limpiar búsqueda"
                                >
                                    <span className="material-symbols-outlined text-[16px]">close</span>
                                </button>
                            )}
                            <button
                                type="submit"
                                className="absolute right-1.5 top-1/2 -translate-y-1/2 h-7 sm:h-8 px-3.5 rounded-xl bg-primary hover:bg-[#00523A] text-white text-xs font-bold transition-colors cursor-pointer"
                            >
                                Buscar
                            </button>
                        </form>

                        {/* DROPDOWN PREDICTIVO */}
                        {isDropdownOpen && debouncedQuery.trim().length >= 2 && (
                            <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-2xl border border-[#DCE5E1] shadow-xl overflow-hidden z-50 max-h-[65vh] overflow-y-auto">
                                {isSearching ? (
                                    <div className="p-4 text-center text-xs text-[#4B6059] flex items-center justify-center gap-2">
                                        <span className="material-symbols-outlined text-base animate-spin text-primary">
                                            progress_activity
                                        </span>
                                        <span>Buscando medicamentos...</span>
                                    </div>
                                ) : predictiveResults.length === 0 ? (
                                    <div className="p-4 text-center text-xs text-[#4B6059] space-y-1.5">
                                        <p>No encontramos coincidencias para "{debouncedQuery}".</p>
                                        <Link
                                            to="/receta"
                                            onClick={() => setIsDropdownOpen(false)}
                                            className="inline-flex items-center gap-1 text-primary font-bold underline underline-offset-2"
                                        >
                                            <span>Solicitar cotización por receta médica</span>
                                        </Link>
                                    </div>
                                ) : (
                                    <div className="divide-y divide-[#DCE5E1]/70">
                                        {predictiveResults.map((p) => {
                                            const thumb =
                                                p.images?.find((i) => i.is_primary)?.image_url ||
                                                p.images?.[0]?.image_url;
                                            const promo = getBestDirectProductDiscount(p, autoPromos);
                                            return (
                                                <button
                                                    key={p.id}
                                                    type="button"
                                                    onClick={() => handleSelectSuggestion(p.name)}
                                                    className="w-full text-left px-3.5 py-2.5 hover:bg-emerald-50/70 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                                                >
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div className="w-10 h-10 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] flex items-center justify-center overflow-hidden shrink-0">
                                                            {thumb ? (
                                                                <img
                                                                    src={thumb}
                                                                    alt={p.name}
                                                                    className="w-full h-full object-contain p-0.5"
                                                                />
                                                            ) : (
                                                                <span className="material-symbols-outlined text-[#4B6059]/60 text-lg">
                                                                    medication
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="text-xs font-bold text-[#10201B] truncate flex items-center gap-1.5">
                                                                <span className="truncate">{p.name}</span>
                                                                {promo && (
                                                                    <span className="px-1.5 py-0.5 rounded bg-error text-white text-[9px] font-extrabold shrink-0">
                                                                        {promo.badgeLabel}
                                                                    </span>
                                                                )}
                                                            </p>
                                                            <p className="text-[11px] text-[#4B6059] truncate">
                                                                {p.active_substance || p.category_name || 'Producto farmacéutico'}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="text-right shrink-0">
                                                        {promo ? (
                                                            <div className="flex items-baseline justify-end gap-1.5 font-mono tabular-nums">
                                                                <span className="text-[10px] text-slate-400 line-through">
                                                                    {formatPublicBs(p.price_cents)}
                                                                </span>
                                                                <span className="text-xs font-extrabold text-error">
                                                                    {formatPublicBs(promo.finalPriceCents)}
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <span className="text-xs font-extrabold font-mono tabular-nums text-primary block">
                                                                {formatPublicBs(p.price_cents)}
                                                            </span>
                                                        )}
                                                        <span className={`text-[10px] font-semibold ${p.stock > 0 ? 'text-primary' : 'text-error'}`}>
                                                            {p.stock > 0 ? 'Disponible' : 'Agotado'}
                                                        </span>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                        <button
                                            type="button"
                                            onClick={handleSearchSubmit}
                                            className="w-full py-2.5 text-center text-xs font-bold text-primary bg-[#F6F9F8] hover:bg-emerald-50 transition-colors cursor-pointer"
                                        >
                                            Ver todos los resultados en el catálogo
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* ACCIONES DERECHA: RECETA + CUENTA + CARRITO */}
                    <div className="flex items-center gap-1.5 sm:gap-2 order-2 md:order-3">
                        <Link
                            to="/receta"
                            className="hidden sm:inline-flex items-center gap-1.5 h-9 sm:h-10 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-primary border border-emerald-200 text-xs font-bold transition-colors"
                            title="Cotizar receta médica"
                        >
                            <span className="material-symbols-outlined text-[17px]">prescriptions</span>
                            <span className="hidden lg:inline">Receta Médica</span>
                        </Link>

                        {user ? (
                            <div className="flex items-center gap-1">
                                <Link
                                    to="/mis-pedidos"
                                    className="inline-flex items-center gap-1.5 h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl bg-[#F6F9F8] hover:bg-emerald-50 border border-[#DCE5E1] text-[#10201B] text-xs font-bold transition-colors"
                                    title={`Cuenta: ${user.email}`}
                                >
                                    <span className="material-symbols-outlined text-[18px] text-primary">
                                        account_circle
                                    </span>
                                    <span className="hidden sm:inline">Mis pedidos</span>
                                </Link>
                                <button
                                    type="button"
                                    onClick={handleCustomerLogout}
                                    className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-[#F6F9F8] hover:bg-rose-50 border border-[#DCE5E1] text-[#4B6059] hover:text-error flex items-center justify-center transition-colors cursor-pointer"
                                    title="Cerrar sesión"
                                    aria-label="Cerrar sesión"
                                >
                                    <span className="material-symbols-outlined text-[17px]">logout</span>
                                </button>
                            </div>
                        ) : (
                            <Link
                                to="/login"
                                className="inline-flex items-center gap-1.5 h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl bg-[#F6F9F8] hover:bg-emerald-50 border border-[#DCE5E1] text-[#10201B] text-xs font-bold transition-colors"
                                title="Ingresar a tu cuenta"
                            >
                                <span className="material-symbols-outlined text-[18px]">person</span>
                                <span className="hidden sm:inline">Ingresar</span>
                            </Link>
                        )}

                        <Link
                            to="/carrito"
                            className="relative inline-flex items-center gap-1.5 h-9 sm:h-10 px-3 sm:px-4 rounded-xl bg-gradient-to-r from-primary to-primary-container hover:opacity-95 text-white text-xs font-bold transition-all shadow-sm"
                            aria-label={`Carrito de compras (${totalItems} productos)`}
                        >
                            <span className="material-symbols-outlined text-[18px]">shopping_cart</span>
                            <span className="hidden sm:inline">Carrito</span>
                            <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-primary-fixed text-on-primary-fixed text-[11px] font-extrabold font-mono tabular-nums">
                                {totalItems}
                            </span>
                        </Link>
                    </div>
                </div>

                {/* SUB-NAVEGACIÓN DINÁMICA CON CATEGORÍAS ACTIVAS Y OFERTAS */}
                <nav className="border-t border-[#DCE5E1]/70 bg-white">
                    <div className="max-w-7xl mx-auto px-3 sm:px-6 flex items-center gap-4 sm:gap-6 text-xs font-bold overflow-x-auto scrollbar-none">
                        <NavLink
                            to="/"
                            end
                            className={({ isActive }) =>
                                `py-2.5 border-b-2 whitespace-nowrap transition-colors ${
                                    isActive
                                        ? 'border-primary text-primary'
                                        : 'border-transparent text-[#4B6059] hover:text-[#10201B]'
                                }`
                            }
                        >
                            Inicio
                        </NavLink>

                        <Link
                            to="/catalogo?ofertas=1"
                            className={`py-2.5 border-b-2 whitespace-nowrap inline-flex items-center gap-1 transition-colors ${
                                isOffersActive
                                    ? 'border-error text-error'
                                    : 'border-transparent text-error hover:text-rose-700'
                            }`}
                        >
                            <span className="material-symbols-outlined text-[15px]">local_fire_department</span>
                            <span>Ofertas & Descuentos</span>
                        </Link>

                        {publicCategories.slice(0, 6).map((cat) => (
                            <Link
                                key={cat.id}
                                to={`/catalogo?cat=${cat.id}`}
                                className={`py-2.5 border-b-2 whitespace-nowrap transition-colors ${
                                    location.pathname === '/catalogo' && activeCatParam === cat.id
                                        ? 'border-primary text-primary'
                                        : 'border-transparent text-[#4B6059] hover:text-primary'
                                }`}
                            >
                                {capitalizeLabel(cat.name)}
                            </Link>
                        ))}

                        <NavLink
                            to="/catalogo"
                            end
                            className={({ isActive }) =>
                                `py-2.5 border-b-2 whitespace-nowrap transition-colors ${
                                    isActive && !isOffersActive && !activeCatParam
                                        ? 'border-primary text-primary'
                                        : 'border-transparent text-[#4B6059] hover:text-[#10201B]'
                                }`
                            }
                        >
                            Catálogo completo
                        </NavLink>

                        <NavLink
                            to="/receta"
                            className={({ isActive }) =>
                                `py-2.5 border-b-2 whitespace-nowrap transition-colors ${
                                    isActive
                                        ? 'border-primary text-primary'
                                        : 'border-transparent text-[#4B6059] hover:text-[#10201B]'
                                }`
                            }
                        >
                            Cotizar receta
                        </NavLink>
                    </div>
                </nav>
            </header>

            {/* CONTENIDO PRINCIPAL DE LA TIENDA */}
            <main className="flex-1">
                <Outlet />
            </main>

            {/* PIE DE PÁGINA COMERCIAL */}
            <footer className="bg-[#10201B] text-slate-300 mt-14 border-t border-[#1d352e]">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 text-xs">
                    <div className="flex items-start sm:items-center gap-3">
                        <PharmacyLogoMark size="md" variant="dark" />
                        <div>
                            <p className="font-display font-extrabold text-white text-sm">
                                {brandName}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                                {storeAddress} · Atención farmacéutica certificada · Pago seguro QR Simple
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 sm:gap-5 text-xs font-medium">
                        {whatsappHref && (
                            <a
                                href={whatsappHref}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 text-[#25D366] hover:text-white font-bold transition-colors"
                            >
                                <WhatsAppIcon className="w-4 h-4" />
                                <span>WhatsApp</span>
                            </a>
                        )}
                        <Link to="/catalogo?ofertas=1" className="text-primary-fixed hover:text-white transition-colors">
                            Ofertas
                        </Link>
                        <Link to="/catalogo" className="text-slate-300 hover:text-white transition-colors">
                            Catálogo
                        </Link>
                        <Link to="/receta" className="text-slate-300 hover:text-white transition-colors">
                            Subir receta
                        </Link>
                        <Link to="/mis-pedidos" className="text-slate-300 hover:text-white transition-colors">
                            Mis pedidos
                        </Link>
                        <Link to="/admin/login" className="text-slate-500 hover:text-slate-300 transition-colors">
                            Acceso personal
                        </Link>
                    </div>
                </div>
            </footer>

            {/* BOTÓN FLOTANTE WHATSAPP FARMACÉUTICO */}
            {whatsappHref && (
                <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Chatear por WhatsApp con la farmacia"
                    title="Asesoría farmacéutica por WhatsApp"
                    className="fixed bottom-20 lg:bottom-6 right-4 z-30 inline-flex items-center gap-2 h-12 px-4 rounded-full bg-[#25D366] hover:bg-[#1fb858] text-white font-bold text-xs shadow-lg shadow-emerald-950/25 hover:scale-105 active:scale-95 transition-all"
                >
                    <WhatsAppIcon className="w-5 h-5 shrink-0" />
                    <span className="hidden sm:inline">¿Consultas? WhatsApp</span>
                </a>
            )}
        </div>
    );
}
