import { useState, useRef, useMemo } from 'react';
import {
    useBanners,
    usePromotions,
    useDeliveryZones,
    bsToCents,
    centsToBsInput,
    formatBs,
    parseDiscountValue,
} from '../hooks/useStoreMarketing';
import { useProducts } from '@/features/backoffice/products/hooks/useProducts';
import { useCategories } from '@/features/backoffice/categories/hooks/useCategories';
import type { StoreBanner, DeliveryZone } from '@/features/storefront/types/ecommerce.types';
import type { PromotionWithProducts } from '../services/storeAdminService';
import { toast } from '@/stores/toastStore';
import { confirmDialog } from '@/stores/confirmModalStore';

type MarketingTab = 'banners' | 'promotions' | 'zones';

function toDateInput(iso?: string | null): string {
    if (!iso) return '';
    try {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '';
        const pad = (n: number) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    } catch {
        return '';
    }
}

function toIsoOrNull(localDateTime: string): string | null {
    if (!localDateTime) return null;
    const d = new Date(localDateTime);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function normalizeSearchText(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
}

export default function StoreMarketingPage() {
    const [activeTab, setActiveTab] = useState<MarketingTab>('banners');

    return (
        <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
            {/* CABECERA PRINCIPAL */}
            <div className="bg-surface-container-lowest p-5 sm:p-6 rounded-3xl border border-surface-container shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[26px]">campaign</span>
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-lg font-black text-on-surface tracking-tight">
                                Gestión Comercial & Tienda Online
                            </h1>
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary">
                                E-Commerce
                            </span>
                        </div>
                        <p className="text-xs text-secondary mt-0.5">
                            Administra banners promocionales, cupones de descuento y tarifas de delivery por zona en La Paz.
                        </p>
                    </div>
                </div>

                {/* SELECTOR DE PESTAÑAS */}
                <div className="flex flex-wrap bg-surface-container-low p-1 rounded-2xl border border-surface-container gap-1">
                    <button
                        type="button"
                        onClick={() => setActiveTab('banners')}
                        className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            activeTab === 'banners'
                                ? 'bg-primary text-on-primary shadow-sm'
                                : 'text-secondary hover:text-on-surface hover:bg-surface-container'
                        }`}
                    >
                        <span className="material-symbols-outlined text-[17px]">view_carousel</span>
                        <span>Banners</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab('promotions')}
                        className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            activeTab === 'promotions'
                                ? 'bg-primary text-on-primary shadow-sm'
                                : 'text-secondary hover:text-on-surface hover:bg-surface-container'
                        }`}
                    >
                        <span className="material-symbols-outlined text-[17px]">local_offer</span>
                        <span>Promociones & Cupones</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab('zones')}
                        className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            activeTab === 'zones'
                                ? 'bg-primary text-on-primary shadow-sm'
                                : 'text-secondary hover:text-on-surface hover:bg-surface-container'
                        }`}
                    >
                        <span className="material-symbols-outlined text-[17px]">two_wheeler</span>
                        <span>Zonas de Delivery (La Paz)</span>
                    </button>
                </div>
            </div>

            {/* CONTENIDO DE PESTAÑA ACTIVA */}
            {activeTab === 'banners' && <BannersTab />}
            {activeTab === 'promotions' && <PromotionsTab />}
            {activeTab === 'zones' && <DeliveryZonesTab />}
        </div>
    );
}

// ==============================================================================
// PESTAÑA 1: BANNERS PUBLICITARIOS
// ==============================================================================

function BannersTab() {
    const { banners, isLoading, createMut, updateMut, deleteMut, uploadImageMut } = useBanners();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editing, setEditing] = useState<StoreBanner | null>(null);

    // Form state
    const [title, setTitle] = useState('');
    const [subtitle, setSubtitle] = useState('');
    const [imageUrl, setImageUrl] = useState('');
    const [linkUrl, setLinkUrl] = useState('');
    const [sortOrder, setSortOrder] = useState('0');
    const [isActive, setIsActive] = useState(true);
    const [startsAt, setStartsAt] = useState('');
    const [endsAt, setEndsAt] = useState('');

    const openCreate = () => {
        setEditing(null);
        setTitle('');
        setSubtitle('');
        setImageUrl('');
        setLinkUrl('');
        setSortOrder(String(banners.length + 1));
        setIsActive(true);
        setStartsAt('');
        setEndsAt('');
        setIsModalOpen(true);
    };

    const openEdit = (b: StoreBanner) => {
        setEditing(b);
        setTitle(b.title);
        setSubtitle(b.subtitle || '');
        setImageUrl(b.image_url);
        setLinkUrl(b.link_url || '');
        setSortOrder(String(b.sort_order ?? 0));
        setIsActive(b.is_active);
        setStartsAt(toDateInput(b.starts_at));
        setEndsAt(toDateInput(b.ends_at));
        setIsModalOpen(true);
    };

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            toast.error('Solo se permiten imágenes (JPG, PNG, WEBP)');
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            toast.warning('La imagen supera los 5 MB.');
            return;
        }
        try {
            const url = await uploadImageMut.mutateAsync(file);
            setImageUrl(url);
            toast.success('Imagen de banner subida a store-media');
        } finally {
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim()) {
            toast.warning('El título del banner es obligatorio.');
            return;
        }
        if (!imageUrl.trim()) {
            toast.warning('Debes subir una imagen para el banner.');
            return;
        }

        const payload = {
            title: title.trim(),
            subtitle: subtitle.trim() || null,
            image_url: imageUrl.trim(),
            link_url: linkUrl.trim() || null,
            sort_order: parseInt(sortOrder, 10) || 0,
            is_active: isActive,
            starts_at: toIsoOrNull(startsAt),
            ends_at: toIsoOrNull(endsAt),
        };

        if (editing) {
            await updateMut.mutateAsync({ id: editing.id, updates: payload });
        } else {
            await createMut.mutateAsync(payload);
        }
        setIsModalOpen(false);
    };

    const handleDelete = async (b: StoreBanner) => {
        const ok = await confirmDialog({
            title: '¿Eliminar banner?',
            message: `Se eliminará "${b.title}" y su imagen asociada en el almacenamiento de la tienda.`,
            confirmText: 'Sí, eliminar',
            cancelText: 'Cancelar',
            type: 'danger',
        });
        if (ok) {
            deleteMut.mutate({ id: b.id, imageUrl: b.image_url });
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-sm font-black text-on-surface">Carrusel Principal de la Tienda Web</h2>
                    <p className="text-xs text-secondary">
                        Banners visibles en la portada pública ({banners.filter((b) => b.is_active).length} activos de {banners.length}).
                    </p>
                </div>
                <button
                    type="button"
                    onClick={openCreate}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-bold shadow-sm transition-all active:scale-95 cursor-pointer"
                >
                    <span className="material-symbols-outlined text-[18px]">add_photo_alternate</span>
                    <span>Nuevo Banner</span>
                </button>
            </div>

            {isLoading ? (
                <div className="p-12 text-center text-secondary bg-surface-container-lowest rounded-3xl border border-surface-container">
                    <span className="material-symbols-outlined text-3xl animate-spin text-primary">progress_activity</span>
                    <p className="text-xs mt-2">Cargando banners...</p>
                </div>
            ) : banners.length === 0 ? (
                <div className="p-12 text-center bg-surface-container-lowest rounded-3xl border-2 border-dashed border-surface-container space-y-2">
                    <span className="material-symbols-outlined text-4xl text-secondary/40">view_carousel</span>
                    <p className="text-xs font-bold text-on-surface">No hay banners registrados</p>
                    <p className="text-[11px] text-secondary">Crea el primer banner para destacar promociones o servicios en la tienda online.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {banners.map((b) => (
                        <div
                            key={b.id}
                            className={`bg-surface-container-lowest rounded-3xl border overflow-hidden shadow-xs flex flex-col transition-all ${
                                b.is_active ? 'border-surface-container' : 'border-surface-container opacity-65'
                            }`}
                        >
                            <div className="relative h-40 bg-surface-container-low overflow-hidden border-b border-surface-container">
                                <img src={b.image_url} alt={b.title} className="w-full h-full object-cover" />
                                <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                                    <span className="px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-mono font-bold">
                                        Orden #{b.sort_order}
                                    </span>
                                    <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                            b.is_active
                                                ? 'bg-emerald-500 text-white'
                                                : 'bg-slate-600 text-white'
                                        }`}
                                    >
                                        {b.is_active ? 'Activo' : 'Inactivo'}
                                    </span>
                                </div>
                            </div>

                            <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                                <div>
                                    <h3 className="text-sm font-bold text-on-surface line-clamp-1">{b.title}</h3>
                                    {b.subtitle && (
                                        <p className="text-[11px] text-secondary line-clamp-2 mt-0.5">{b.subtitle}</p>
                                    )}
                                    {b.link_url && (
                                        <p className="text-[10px] text-primary font-mono truncate mt-1">
                                            → {b.link_url}
                                        </p>
                                    )}
                                </div>

                                <div className="pt-3 border-t border-surface-container flex items-center justify-between gap-2">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            updateMut.mutate({ id: b.id, updates: { is_active: !b.is_active } })
                                        }
                                        className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-surface-container-low hover:bg-surface-container text-secondary hover:text-on-surface transition-colors cursor-pointer"
                                    >
                                        {b.is_active ? 'Desactivar' : 'Activar'}
                                    </button>
                                    <div className="flex items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() => openEdit(b)}
                                            className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                                            title="Editar banner"
                                        >
                                            <span className="material-symbols-outlined text-[18px]">edit</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(b)}
                                            className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                                            title="Eliminar banner"
                                        >
                                            <span className="material-symbols-outlined text-[18px]">delete</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* MODAL CREAR / EDITAR BANNER */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <form
                        onSubmit={handleSubmit}
                        className="bg-surface-container-lowest max-w-lg w-full rounded-3xl border border-surface-container shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
                    >
                        <div className="p-5 border-b border-surface-container flex items-center justify-between">
                            <h3 className="text-sm font-black text-on-surface">
                                {editing ? 'Editar Banner' : 'Nuevo Banner Publicitario'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="w-8 h-8 rounded-lg hover:bg-surface-container flex items-center justify-center text-secondary cursor-pointer"
                            >
                                <span className="material-symbols-outlined text-lg">close</span>
                            </button>
                        </div>

                        <div className="p-5 overflow-y-auto space-y-4 text-xs">
                            {/* Imagen del banner */}
                            <div className="space-y-2">
                                <label className="font-bold text-on-surface block">Imagen del Banner *</label>
                                {imageUrl ? (
                                    <div className="relative h-36 rounded-2xl overflow-hidden border border-surface-container bg-surface-container-low">
                                        <img src={imageUrl} alt="Vista previa" className="w-full h-full object-cover" />
                                        <button
                                            type="button"
                                            onClick={() => fileInputRef.current?.click()}
                                            disabled={uploadImageMut.isPending}
                                            className="absolute bottom-2 right-2 px-3 py-1.5 rounded-xl bg-black/75 text-white text-[11px] font-bold hover:bg-black cursor-pointer"
                                        >
                                            {uploadImageMut.isPending ? 'Subiendo...' : 'Cambiar Imagen'}
                                        </button>
                                    </div>
                                ) : (
                                    <div
                                        onClick={() => !uploadImageMut.isPending && fileInputRef.current?.click()}
                                        className="p-6 border-2 border-dashed border-surface-container hover:border-primary/50 rounded-2xl flex flex-col items-center justify-center gap-1.5 cursor-pointer bg-surface-container-low/40"
                                    >
                                        <span className="material-symbols-outlined text-2xl text-primary">
                                            {uploadImageMut.isPending ? 'progress_activity' : 'add_photo_alternate'}
                                        </span>
                                        <span className="font-bold text-on-surface">
                                            {uploadImageMut.isPending ? 'Subiendo imagen...' : 'Haz clic para subir imagen'}
                                        </span>
                                        <span className="text-[10px] text-secondary">Recomendado 1200x400px (JPG, PNG, WEBP, máx 5 MB)</span>
                                    </div>
                                )}
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    onChange={handleImageUpload}
                                    className="hidden"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="font-bold text-on-surface block">Título *</label>
                                <input
                                    type="text"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    placeholder="Ej. Vitaminas para el Invierno - 20% OFF"
                                    className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container focus:outline-none focus:border-primary"
                                    required
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="font-bold text-on-surface block">Subtítulo / Descripción breve</label>
                                <input
                                    type="text"
                                    value={subtitle}
                                    onChange={(e) => setSubtitle(e.target.value)}
                                    placeholder="Ej. Envíos el mismo día en toda La Paz"
                                    className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container focus:outline-none focus:border-primary"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <label className="font-bold text-on-surface block">Enlace destino (opcional)</label>
                                    <input
                                        type="text"
                                        value={linkUrl}
                                        onChange={(e) => setLinkUrl(e.target.value)}
                                        placeholder="Ej. /tienda?categoria=vitaminas"
                                        className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container focus:outline-none focus:border-primary font-mono"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="font-bold text-on-surface block">Orden de aparición</label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={sortOrder}
                                        onChange={(e) => setSortOrder(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container focus:outline-none focus:border-primary"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <label className="font-bold text-on-surface block">Inicio vigencia (opcional)</label>
                                    <input
                                        type="datetime-local"
                                        value={startsAt}
                                        onChange={(e) => setStartsAt(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container focus:outline-none focus:border-primary"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="font-bold text-on-surface block">Fin vigencia (opcional)</label>
                                    <input
                                        type="datetime-local"
                                        value={endsAt}
                                        onChange={(e) => setEndsAt(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container focus:outline-none focus:border-primary"
                                    />
                                </div>
                            </div>

                            <label className="flex items-center gap-2 cursor-pointer pt-1">
                                <input
                                    type="checkbox"
                                    checked={isActive}
                                    onChange={(e) => setIsActive(e.target.checked)}
                                    className="rounded accent-primary w-4 h-4"
                                />
                                <span className="font-bold text-on-surface">Banner activo y visible en la tienda</span>
                            </label>
                        </div>

                        <div className="p-4 border-t border-surface-container bg-surface-container-low flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="px-4 py-2 rounded-xl border border-surface-container text-xs font-bold text-secondary hover:bg-surface-container cursor-pointer"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={createMut.isPending || updateMut.isPending || uploadImageMut.isPending}
                                className="px-5 py-2 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                            >
                                {createMut.isPending || updateMut.isPending ? 'Guardando...' : 'Guardar Banner'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

// ==============================================================================
// PESTAÑA 2: PROMOCIONES Y CUPONES
// ==============================================================================

function PromotionsTab() {
    const { promotions, isLoading, createMut, updateMut, deleteMut } = usePromotions();
    const { data: products = [], refetch: refetchProducts, isFetching: fetchingProducts } = useProducts();
    const { data: categories = [] } = useCategories();

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editing, setEditing] = useState<PromotionWithProducts | null>(null);

    // Form state
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [couponCode, setCouponCode] = useState('');
    const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage');
    const [discountValueInput, setDiscountValueInput] = useState('10');
    const [minPurchaseBs, setMinPurchaseBs] = useState('0.00');
    const [isActive, setIsActive] = useState(true);
    const [startsAt, setStartsAt] = useState('');
    const [endsAt, setEndsAt] = useState('');
    const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
    const [productFilter, setProductFilter] = useState('');
    const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('');
    const [sortRecentFirst, setSortRecentFirst] = useState(true);

    const matchingProducts = useMemo(() => {
        const term = normalizeSearchText(productFilter.trim());
        let list = products.filter((p) => {
            if (selectedCategoryFilter && p.category_id !== selectedCategoryFilter) {
                return false;
            }
            if (!term) return true;
            const haystack = normalizeSearchText(
                [
                    p.name,
                    p.sku || '',
                    p.active_substance || '',
                    p.description || '',
                    p.categories?.name || '',
                ].join(' ')
            );
            return haystack.includes(term);
        });

        if (sortRecentFirst) {
            list = [...list].sort((a, b) => {
                const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
                const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
                return tb - ta;
            });
        }

        return list;
    }, [products, productFilter, selectedCategoryFilter, sortRecentFirst]);

    const visibleProducts = useMemo(() => matchingProducts.slice(0, 100), [matchingProducts]);

    const selectedProductsList = useMemo(() => {
        const map = new Map(products.map((p) => [p.id, p]));
        return selectedProductIds
            .map((id) => map.get(id))
            .filter((p): p is NonNullable<typeof p> => Boolean(p));
    }, [products, selectedProductIds]);

    const openCreate = () => {
        refetchProducts();
        setEditing(null);
        setTitle('');
        setDescription('');
        setCouponCode('');
        setDiscountType('percentage');
        setDiscountValueInput('10');
        setMinPurchaseBs('0.00');
        setIsActive(true);
        setStartsAt(toDateInput(new Date().toISOString()));
        setEndsAt('');
        setSelectedProductIds([]);
        setProductFilter('');
        setSelectedCategoryFilter('');
        setSortRecentFirst(true);
        setIsModalOpen(true);
    };

    const openEdit = (p: PromotionWithProducts) => {
        refetchProducts();
        setEditing(p);
        setTitle(p.title);
        setDescription(p.description || '');
        setCouponCode(p.coupon_code || '');
        setDiscountType(p.discount_type);
        setDiscountValueInput(
            p.discount_type === 'percentage'
                ? String(p.discount_value)
                : centsToBsInput(p.discount_value)
        );
        setMinPurchaseBs(centsToBsInput(p.min_purchase_cents));
        setIsActive(p.is_active);
        setStartsAt(toDateInput(p.starts_at));
        setEndsAt(toDateInput(p.ends_at));
        setSelectedProductIds(p.applied_product_ids || []);
        setProductFilter('');
        setSelectedCategoryFilter('');
        setSortRecentFirst(true);
        setIsModalOpen(true);
    };

    const toggleProduct = (productId: string) => {
        setSelectedProductIds((prev) =>
            prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
        );
    };

    const selectCategoryProducts = (categoryId: string) => {
        const categoryProds = products.filter((p) => p.category_id === categoryId);
        if (categoryProds.length === 0) {
            toast.warning('Esta categoría aún no tiene productos.');
            return;
        }
        const ids = categoryProds.map((p) => p.id);
        setSelectedProductIds((prev) => Array.from(new Set([...prev, ...ids])));
        const catName = categories.find((c) => c.id === categoryId)?.name || 'categoría';
        toast.success(`${ids.length} productos de "${catName}" agregados a la oferta`);
    };

    const selectAllMatching = () => {
        const idsToAdd = matchingProducts.map((p) => p.id);
        setSelectedProductIds((prev) => Array.from(new Set([...prev, ...idsToAdd])));
        toast.success(`${idsToAdd.length} productos agregados a la promoción`);
    };

    const deselectAllMatching = () => {
        const removeSet = new Set(matchingProducts.map((p) => p.id));
        setSelectedProductIds((prev) => prev.filter((id) => !removeSet.has(id)));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim()) {
            toast.warning('El título de la promoción es obligatorio.');
            return;
        }

        const parsedDiscount = parseDiscountValue(discountType, discountValueInput);
        if (!parsedDiscount.valid) {
            toast.error(parsedDiscount.error, 'Valor de descuento inválido');
            return;
        }

        const minPurchaseCents = bsToCents(minPurchaseBs);

        const payload = {
            title: title.trim(),
            description: description.trim() || null,
            coupon_code: couponCode.trim() ? couponCode.trim().toUpperCase() : null,
            discount_type: discountType,
            discount_value: parsedDiscount.value,
            min_purchase_cents: minPurchaseCents,
            is_active: isActive,
            starts_at: toIsoOrNull(startsAt) || new Date().toISOString(),
            ends_at: toIsoOrNull(endsAt),
        };

        if (editing) {
            await updateMut.mutateAsync({
                id: editing.id,
                updates: payload,
                productIds: selectedProductIds,
            });
        } else {
            await createMut.mutateAsync({
                promo: payload,
                productIds: selectedProductIds,
            });
        }
        setIsModalOpen(false);
    };

    const handleDelete = async (p: PromotionWithProducts) => {
        const ok = await confirmDialog({
            title: '¿Eliminar promoción?',
            message: `Se eliminará "${p.title}"${p.coupon_code ? ` (cupón ${p.coupon_code})` : ''} de la tienda online.`,
            confirmText: 'Sí, eliminar',
            cancelText: 'Cancelar',
            type: 'danger',
        });
        if (ok) {
            deleteMut.mutate(p.id);
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-sm font-black text-on-surface">Promociones & Cupones de Descuento</h2>
                    <p className="text-xs text-secondary">
                        Configura descuentos porcentuales (1-100%) o montos fijos en Bolivianos.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={openCreate}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-bold shadow-sm transition-all active:scale-95 cursor-pointer"
                >
                    <span className="material-symbols-outlined text-[18px]">add</span>
                    <span>Nueva Promoción / Cupón</span>
                </button>
            </div>

            {isLoading ? (
                <div className="p-12 text-center text-secondary bg-surface-container-lowest rounded-3xl border border-surface-container">
                    <span className="material-symbols-outlined text-3xl animate-spin text-primary">progress_activity</span>
                    <p className="text-xs mt-2">Cargando promociones...</p>
                </div>
            ) : promotions.length === 0 ? (
                <div className="p-12 text-center bg-surface-container-lowest rounded-3xl border-2 border-dashed border-surface-container space-y-2">
                    <span className="material-symbols-outlined text-4xl text-secondary/40">local_offer</span>
                    <p className="text-xs font-bold text-on-surface">Sin promociones activas</p>
                    <p className="text-[11px] text-secondary">Crea cupones como SALUD10 o descuentos directos para fidelizar a tus clientes.</p>
                </div>
            ) : (
                <div className="bg-surface-container-lowest rounded-3xl border border-surface-container overflow-hidden shadow-xs">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead>
                                <tr className="border-b border-surface-container bg-surface-container-low/60 text-secondary text-[11px]">
                                    <th className="py-3 px-4 font-bold">Promoción</th>
                                    <th className="py-3 px-4 font-bold">Cupón</th>
                                    <th className="py-3 px-4 font-bold">Descuento</th>
                                    <th className="py-3 px-4 font-bold">Compra Mínima</th>
                                    <th className="py-3 px-4 font-bold text-center">Productos</th>
                                    <th className="py-3 px-4 font-bold text-center">Estado</th>
                                    <th className="py-3 px-4 font-bold text-right">Acciones</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-surface-container/60">
                                {promotions.map((p) => (
                                    <tr key={p.id} className="hover:bg-surface-container-low/40">
                                        <td className="py-3 px-4">
                                            <p className="font-bold text-on-surface">{p.title}</p>
                                            {p.description && (
                                                <p className="text-[10px] text-secondary line-clamp-1">{p.description}</p>
                                            )}
                                        </td>
                                        <td className="py-3 px-4">
                                            {p.coupon_code ? (
                                                <span className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary font-mono font-black text-[11px]">
                                                    {p.coupon_code}
                                                </span>
                                            ) : (
                                                <span className="text-[11px] text-secondary italic">Automática</span>
                                            )}
                                        </td>
                                        <td className="py-3 px-4 font-black text-emerald-700">
                                            {p.discount_type === 'percentage'
                                                ? `${p.discount_value}% OFF`
                                                : `${formatBs(p.discount_value)} OFF`}
                                        </td>
                                        <td className="py-3 px-4 font-mono text-secondary">
                                            {p.min_purchase_cents > 0 ? formatBs(p.min_purchase_cents) : 'Sin mínimo'}
                                        </td>
                                        <td className="py-3 px-4 text-center">
                                            <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-[10px] font-bold text-secondary">
                                                {p.applied_product_ids?.length
                                                    ? `${p.applied_product_ids.length} prod.`
                                                    : 'Todo el catálogo'}
                                            </span>
                                        </td>
                                        <td className="py-3 px-4 text-center">
                                            <div className="flex flex-col items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        updateMut.mutate({ id: p.id, updates: { is_active: !p.is_active } })
                                                    }
                                                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                                                        p.is_active
                                                            ? 'bg-emerald-100 text-emerald-700'
                                                            : 'bg-slate-200 text-slate-600'
                                                    }`}
                                                >
                                                    {p.is_active ? 'Activa' : 'Pausada'}
                                                </button>
                                                {p.is_active && p.starts_at && new Date(p.starts_at).getTime() > Date.now() && (
                                                    <span className="text-[9px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                                                        Inicia: {new Date(p.starts_at).toLocaleString('es-BO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                                    </span>
                                                )}
                                                {p.is_active && p.ends_at && new Date(p.ends_at).getTime() < Date.now() && (
                                                    <span className="text-[9px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded">
                                                        Expirada
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="py-3 px-4 text-right">
                                            <div className="inline-flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => openEdit(p)}
                                                    className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-primary/10 cursor-pointer"
                                                    title="Editar promoción"
                                                >
                                                    <span className="material-symbols-outlined text-[18px]">edit</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDelete(p)}
                                                    className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                                                    title="Eliminar promoción"
                                                >
                                                    <span className="material-symbols-outlined text-[18px]">delete</span>
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* MODAL CREAR / EDITAR PROMOCIÓN */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <form
                        onSubmit={handleSubmit}
                        className="bg-surface-container-lowest max-w-xl w-full rounded-3xl border border-surface-container shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
                    >
                        <div className="p-5 border-b border-surface-container flex items-center justify-between">
                            <h3 className="text-sm font-black text-on-surface">
                                {editing ? 'Editar Promoción / Cupón' : 'Nueva Promoción o Cupón'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="w-8 h-8 rounded-lg hover:bg-surface-container flex items-center justify-center text-secondary cursor-pointer"
                            >
                                <span className="material-symbols-outlined text-lg">close</span>
                            </button>
                        </div>

                        <div className="p-5 overflow-y-auto space-y-4 text-xs">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <label className="font-bold text-on-surface block">Título de la Promoción *</label>
                                    <input
                                        type="text"
                                        value={title}
                                        onChange={(e) => setTitle(e.target.value)}
                                        placeholder="Ej. Cupón Bienvenida La Paz"
                                        className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container focus:outline-none focus:border-primary"
                                        required
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="font-bold text-on-surface block">Código de Cupón (opcional)</label>
                                    <input
                                        type="text"
                                        value={couponCode}
                                        onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                                        placeholder="Ej. SALUD15 (vacío = automática)"
                                        className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container focus:outline-none focus:border-primary font-mono uppercase"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1">
                                <label className="font-bold text-on-surface block">Descripción</label>
                                <input
                                    type="text"
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    placeholder="Ej. Válido en compras online superiores a Bs 100"
                                    className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container focus:outline-none focus:border-primary"
                                />
                            </div>

                            {/* REGLA DE DESCUENTO: PERCENTAGE VS FIXED */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-surface-container-low border border-surface-container">
                                <div className="space-y-1">
                                    <label className="font-bold text-on-surface block">Tipo de Descuento *</label>
                                    <select
                                        value={discountType}
                                        onChange={(e) => {
                                            const nextType = e.target.value as 'percentage' | 'fixed';
                                            setDiscountType(nextType);
                                            setDiscountValueInput(nextType === 'percentage' ? '10' : '15.00');
                                        }}
                                        className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-surface-container focus:outline-none focus:border-primary font-semibold"
                                    >
                                        <option value="percentage">Porcentaje (%)</option>
                                        <option value="fixed">Monto Fijo (Bs)</option>
                                    </select>
                                </div>

                                <div className="space-y-1">
                                    <label className="font-bold text-on-surface block">
                                        {discountType === 'percentage' ? 'Porcentaje (1 - 100) *' : 'Monto en Bs *'}
                                    </label>
                                    <input
                                        type="number"
                                        step={discountType === 'percentage' ? '1' : '0.01'}
                                        min={discountType === 'percentage' ? '1' : '0.01'}
                                        max={discountType === 'percentage' ? '100' : undefined}
                                        value={discountValueInput}
                                        onChange={(e) => setDiscountValueInput(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-surface-container focus:outline-none focus:border-primary font-mono font-bold"
                                        required
                                    />
                                    <p className="text-[10px] text-secondary">
                                        {discountType === 'percentage'
                                            ? `Se guardará entero: ${parseInt(discountValueInput || '0', 10) || 0}%`
                                            : `En centavos: ${bsToCents(discountValueInput)} cts`}
                                    </p>
                                </div>

                                <div className="space-y-1">
                                    <label className="font-bold text-on-surface block">Compra Mínima (Bs)</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={minPurchaseBs}
                                        onChange={(e) => setMinPurchaseBs(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-surface-container focus:outline-none focus:border-primary font-mono"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <label className="font-bold text-on-surface block">Fecha de Inicio</label>
                                    <input
                                        type="datetime-local"
                                        value={startsAt}
                                        onChange={(e) => setStartsAt(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container focus:outline-none focus:border-primary"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="font-bold text-on-surface block">Fecha de Fin (opcional)</label>
                                    <input
                                        type="datetime-local"
                                        value={endsAt}
                                        onChange={(e) => setEndsAt(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container focus:outline-none focus:border-primary"
                                    />
                                </div>
                            </div>

                            {/* Selector Inteligente por Productos y Categorías */}
                            <div className="space-y-2.5 p-3.5 rounded-2xl bg-surface-container-low/60 border border-surface-container">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <label className="font-bold text-on-surface flex items-center gap-1.5">
                                        <span>
                                            Productos Aplicables ({selectedProductIds.length === 0 ? 'Todo el catálogo' : `${selectedProductIds.length} seleccionados`})
                                        </span>
                                        {fetchingProducts && (
                                            <span className="material-symbols-outlined text-sm animate-spin text-primary">
                                                progress_activity
                                            </span>
                                        )}
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => refetchProducts()}
                                            className="text-[10px] text-primary hover:underline font-bold cursor-pointer"
                                            title="Recargar lista de medicamentos"
                                        >
                                            Actualizar lista
                                        </button>
                                        {selectedProductIds.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setSelectedProductIds([])}
                                                className="text-[10px] text-rose-600 hover:underline font-bold cursor-pointer"
                                            >
                                                Limpiar selección
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Chips de productos ya seleccionados */}
                                {selectedProductsList.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto p-2 rounded-xl bg-surface-container-lowest border border-surface-container">
                                        {selectedProductsList.map((sp) => (
                                            <span
                                                key={sp.id}
                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold"
                                            >
                                                <span className="truncate max-w-[160px]">{sp.name}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => toggleProduct(sp.id)}
                                                    className="hover:text-rose-600 cursor-pointer font-black"
                                                    aria-label={`Quitar ${sp.name}`}
                                                >
                                                    ×
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                )}

                                {/* Acceso rápido por Categoría Completa (1 clic) */}
                                {categories.length > 0 && (
                                    <div className="space-y-1">
                                        <span className="text-[10px] font-bold text-secondary block">
                                            Aplicar rápido a toda una categoría:
                                        </span>
                                        <div className="flex flex-wrap gap-1.5">
                                            {categories.map((cat) => (
                                                <button
                                                    key={cat.id}
                                                    type="button"
                                                    onClick={() => selectCategoryProducts(cat.id)}
                                                    className="px-2.5 py-1 rounded-full bg-surface-container-lowest hover:bg-primary/10 border border-surface-container hover:border-primary/40 text-[10px] font-bold text-on-surface hover:text-primary transition-colors cursor-pointer"
                                                >
                                                    + {cat.name}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Filtros: Buscador multi-campo + Categoría */}
                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                    <div className="sm:col-span-7 relative">
                                        <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-secondary text-[16px]">
                                            search
                                        </span>
                                        <input
                                            type="text"
                                            value={productFilter}
                                            onChange={(e) => setProductFilter(e.target.value)}
                                            placeholder="Nombre, principio activo, descripción, SKU o categoría..."
                                            className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-surface-container-lowest border border-surface-container focus:outline-none focus:border-primary text-[11px]"
                                        />
                                    </div>
                                    <div className="sm:col-span-5">
                                        <select
                                            value={selectedCategoryFilter}
                                            onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                                            className="w-full px-2.5 py-1.5 rounded-xl bg-surface-container-lowest border border-surface-container focus:outline-none focus:border-primary text-[11px] font-semibold"
                                        >
                                            <option value="">Todas las categorías</option>
                                            {categories.map((cat) => (
                                                <option key={cat.id} value={cat.id}>
                                                    {cat.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                {/* Barra de acciones rápidas y orden */}
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={selectAllMatching}
                                            disabled={matchingProducts.length === 0}
                                            className="px-2.5 py-1 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary font-bold cursor-pointer disabled:opacity-40"
                                        >
                                            + Seleccionar visibles ({matchingProducts.length})
                                        </button>
                                        {matchingProducts.some((p) => selectedProductIds.includes(p.id)) && (
                                            <button
                                                type="button"
                                                onClick={deselectAllMatching}
                                                className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold cursor-pointer"
                                            >
                                                Quitar visibles
                                            </button>
                                        )}
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setSortRecentFirst((v) => !v)}
                                        className="text-secondary hover:text-on-surface font-semibold cursor-pointer flex items-center gap-1"
                                    >
                                        <span className="material-symbols-outlined text-[14px]">swap_vert</span>
                                        <span>{sortRecentFirst ? 'Más recientes primero' : 'Alfabético A-Z'}</span>
                                    </button>
                                </div>

                                {/* Lista de resultados */}
                                <div className="max-h-44 overflow-y-auto rounded-xl border border-surface-container bg-surface-container-lowest divide-y divide-surface-container/60">
                                    {visibleProducts.length === 0 ? (
                                        <p className="p-4 text-center text-[11px] text-secondary">
                                            No se encontraron productos con ese criterio.
                                        </p>
                                    ) : (
                                        visibleProducts.map((prod) => {
                                            const checked = selectedProductIds.includes(prod.id);
                                            return (
                                                <label
                                                    key={prod.id}
                                                    className="flex items-center justify-between px-3 py-2 hover:bg-surface-container-low cursor-pointer gap-2"
                                                >
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() => toggleProduct(prod.id)}
                                                            className="rounded accent-primary shrink-0"
                                                        />
                                                        <div className="min-w-0">
                                                            <p className="truncate font-semibold text-on-surface text-[11px]">
                                                                {prod.name}
                                                            </p>
                                                            <p className="truncate text-[10px] text-secondary">
                                                                {[
                                                                    prod.categories?.name,
                                                                    prod.active_substance,
                                                                    prod.description,
                                                                ]
                                                                    .filter(Boolean)
                                                                    .join(' • ')}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <span className="text-[10px] font-mono text-secondary shrink-0 ml-2 font-bold">
                                                        {formatBs(prod.price_cents)}
                                                    </span>
                                                </label>
                                            );
                                        })
                                    )}
                                </div>
                                {matchingProducts.length > visibleProducts.length && (
                                    <p className="text-[10px] text-secondary text-right">
                                        Mostrando {visibleProducts.length} de {matchingProducts.length} coincidencias. Refina tu búsqueda para ver más.
                                    </p>
                                )}
                            </div>

                            <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={isActive}
                                    onChange={(e) => setIsActive(e.target.checked)}
                                    className="rounded accent-primary w-4 h-4"
                                />
                                <span className="font-bold text-on-surface">Promoción activa</span>
                            </label>
                        </div>

                        <div className="p-4 border-t border-surface-container bg-surface-container-low flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="px-4 py-2 rounded-xl border border-surface-container text-xs font-bold text-secondary hover:bg-surface-container cursor-pointer"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={createMut.isPending || updateMut.isPending}
                                className="px-5 py-2 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                            >
                                {createMut.isPending || updateMut.isPending ? 'Guardando...' : 'Guardar Promoción'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

// ==============================================================================
// PESTAÑA 3: ZONAS DE DELIVERY (LA PAZ)
// ==============================================================================

function DeliveryZonesTab() {
    const { zones, isLoading, createMut, updateMut, deleteMut } = useDeliveryZones();

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editing, setEditing] = useState<DeliveryZone | null>(null);

    // Form state (inputs en Bs)
    const [name, setName] = useState('');
    const [feeBs, setFeeBs] = useState('15.00');
    const [minFreeBs, setMinFreeBs] = useState('150.00');
    const [estimatedMinutes, setEstimatedMinutes] = useState('45');
    const [sortOrder, setSortOrder] = useState('0');
    const [isActive, setIsActive] = useState(true);

    const openCreate = () => {
        setEditing(null);
        setName('');
        setFeeBs('15.00');
        setMinFreeBs('150.00');
        setEstimatedMinutes('45');
        setSortOrder(String(zones.length + 1));
        setIsActive(true);
        setIsModalOpen(true);
    };

    const openEdit = (z: DeliveryZone) => {
        setEditing(z);
        setName(z.name);
        setFeeBs(centsToBsInput(z.fee_cents));
        setMinFreeBs(centsToBsInput(z.min_free_delivery_cents));
        setEstimatedMinutes(String(z.estimated_minutes ?? 45));
        setSortOrder(String(z.sort_order ?? 0));
        setIsActive(z.is_active);
        setIsModalOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) {
            toast.warning('El nombre de la zona es obligatorio.');
            return;
        }
        const feeNum = Number(feeBs);
        const minFreeNum = Number(minFreeBs);
        if (!Number.isFinite(feeNum) || feeNum < 0) {
            toast.error('Ingresa una tarifa de envío válida (Bs >= 0).');
            return;
        }
        if (!Number.isFinite(minFreeNum) || minFreeNum < 0) {
            toast.error('Ingresa un monto mínimo válido para envío gratis.');
            return;
        }

        const payload = {
            name: name.trim(),
            fee_cents: bsToCents(feeNum),
            min_free_delivery_cents: bsToCents(minFreeNum),
            estimated_minutes: Math.max(5, parseInt(estimatedMinutes, 10) || 45),
            sort_order: parseInt(sortOrder, 10) || 0,
            is_active: isActive,
        };

        if (editing) {
            await updateMut.mutateAsync({ id: editing.id, updates: payload });
        } else {
            await createMut.mutateAsync(payload);
        }
        setIsModalOpen(false);
    };

    const handleDelete = async (z: DeliveryZone) => {
        const ok = await confirmDialog({
            title: '¿Eliminar zona de delivery?',
            message: `Se eliminará la zona "${z.name}" de las opciones de envío de La Paz.`,
            confirmText: 'Sí, eliminar',
            cancelText: 'Cancelar',
            type: 'danger',
        });
        if (ok) {
            deleteMut.mutate(z.id);
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-sm font-black text-on-surface">Tarifario de Delivery por Macrodistrito (La Paz)</h2>
                    <p className="text-xs text-secondary">
                        Define tarifas en Bolivianos, umbral para envío gratuito y tiempos estimados de entrega.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={openCreate}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-bold shadow-sm transition-all active:scale-95 cursor-pointer"
                >
                    <span className="material-symbols-outlined text-[18px]">add_location_alt</span>
                    <span>Nueva Zona de Cobertura</span>
                </button>
            </div>

            {isLoading ? (
                <div className="p-12 text-center text-secondary bg-surface-container-lowest rounded-3xl border border-surface-container">
                    <span className="material-symbols-outlined text-3xl animate-spin text-primary">progress_activity</span>
                    <p className="text-xs mt-2">Cargando zonas de cobertura...</p>
                </div>
            ) : zones.length === 0 ? (
                <div className="p-12 text-center bg-surface-container-lowest rounded-3xl border-2 border-dashed border-surface-container space-y-2">
                    <span className="material-symbols-outlined text-4xl text-secondary/40">two_wheeler</span>
                    <p className="text-xs font-bold text-on-surface">Sin zonas de delivery configuradas</p>
                    <p className="text-[11px] text-secondary">Agrega zonas como Centro, Sopocachi, Miraflores o Zona Sur.</p>
                </div>
            ) : (
                <div className="bg-surface-container-lowest rounded-3xl border border-surface-container overflow-hidden shadow-xs">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead>
                                <tr className="border-b border-surface-container bg-surface-container-low/60 text-secondary text-[11px]">
                                    <th className="py-3 px-4 font-bold">Orden</th>
                                    <th className="py-3 px-4 font-bold">Zona / Macrodistrito</th>
                                    <th className="py-3 px-4 font-bold">Tarifa Envío</th>
                                    <th className="py-3 px-4 font-bold">Envío Gratis Desde</th>
                                    <th className="py-3 px-4 font-bold text-center">Tiempo Est.</th>
                                    <th className="py-3 px-4 font-bold text-center">Estado</th>
                                    <th className="py-3 px-4 font-bold text-right">Acciones</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-surface-container/60">
                                {zones.map((z) => (
                                    <tr key={z.id} className="hover:bg-surface-container-low/40">
                                        <td className="py-3 px-4 font-mono text-secondary">#{z.sort_order}</td>
                                        <td className="py-3 px-4 font-bold text-on-surface">{z.name}</td>
                                        <td className="py-3 px-4 font-black text-primary">{formatBs(z.fee_cents)}</td>
                                        <td className="py-3 px-4 font-mono text-emerald-700 font-semibold">
                                            {formatBs(z.min_free_delivery_cents)}
                                        </td>
                                        <td className="py-3 px-4 text-center text-secondary">
                                            ~{z.estimated_minutes} min
                                        </td>
                                        <td className="py-3 px-4 text-center">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    updateMut.mutate({ id: z.id, updates: { is_active: !z.is_active } })
                                                }
                                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                                                    z.is_active
                                                        ? 'bg-emerald-100 text-emerald-700'
                                                        : 'bg-slate-200 text-slate-600'
                                                }`}
                                            >
                                                {z.is_active ? 'Activa' : 'Inactiva'}
                                            </button>
                                        </td>
                                        <td className="py-3 px-4 text-right">
                                            <div className="inline-flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => openEdit(z)}
                                                    className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-primary/10 cursor-pointer"
                                                    title="Editar zona"
                                                >
                                                    <span className="material-symbols-outlined text-[18px]">edit</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDelete(z)}
                                                    className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                                                    title="Eliminar zona"
                                                >
                                                    <span className="material-symbols-outlined text-[18px]">delete</span>
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* MODAL CREAR / EDITAR ZONA DE DELIVERY */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <form
                        onSubmit={handleSubmit}
                        className="bg-surface-container-lowest max-w-md w-full rounded-3xl border border-surface-container shadow-2xl overflow-hidden flex flex-col"
                    >
                        <div className="p-5 border-b border-surface-container flex items-center justify-between">
                            <h3 className="text-sm font-black text-on-surface">
                                {editing ? 'Editar Zona de Delivery' : 'Nueva Zona de Cobertura (La Paz)'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="w-8 h-8 rounded-lg hover:bg-surface-container flex items-center justify-center text-secondary cursor-pointer"
                            >
                                <span className="material-symbols-outlined text-lg">close</span>
                            </button>
                        </div>

                        <div className="p-5 space-y-4 text-xs">
                            <div className="space-y-1">
                                <label className="font-bold text-on-surface block">Nombre de la Zona *</label>
                                <input
                                    type="text"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="Ej. Zona Sur (Calacoto / San Miguel)"
                                    className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container focus:outline-none focus:border-primary"
                                    required
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <label className="font-bold text-on-surface block">Tarifa Envío (Bs) *</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={feeBs}
                                        onChange={(e) => setFeeBs(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container focus:outline-none focus:border-primary font-mono font-bold"
                                        required
                                    />
                                    <span className="text-[10px] text-secondary">{bsToCents(feeBs)} centavos</span>
                                </div>
                                <div className="space-y-1">
                                    <label className="font-bold text-on-surface block">Gratis desde (Bs) *</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={minFreeBs}
                                        onChange={(e) => setMinFreeBs(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container focus:outline-none focus:border-primary font-mono font-bold"
                                        required
                                    />
                                    <span className="text-[10px] text-secondary">{bsToCents(minFreeBs)} centavos</span>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <label className="font-bold text-on-surface block">Tiempo Estimado (min)</label>
                                    <input
                                        type="number"
                                        min="5"
                                        value={estimatedMinutes}
                                        onChange={(e) => setEstimatedMinutes(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container focus:outline-none focus:border-primary"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="font-bold text-on-surface block">Orden</label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={sortOrder}
                                        onChange={(e) => setSortOrder(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container focus:outline-none focus:border-primary"
                                    />
                                </div>
                            </div>

                            <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={isActive}
                                    onChange={(e) => setIsActive(e.target.checked)}
                                    className="rounded accent-primary w-4 h-4"
                                />
                                <span className="font-bold text-on-surface">Zona habilitada para pedidos</span>
                            </label>
                        </div>

                        <div className="p-4 border-t border-surface-container bg-surface-container-low flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="px-4 py-2 rounded-xl border border-surface-container text-xs font-bold text-secondary hover:bg-surface-container cursor-pointer"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={createMut.isPending || updateMut.isPending}
                                className="px-5 py-2 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                            >
                                {createMut.isPending || updateMut.isPending ? 'Guardando...' : 'Guardar Zona'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
