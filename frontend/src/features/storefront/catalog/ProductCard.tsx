import type { PublicProduct } from '../types/ecommerce.types';
import { useStorefrontCartStore } from '../cart/storefrontCartStore';
import { useActiveAutomaticPromotions } from './useStorefrontCatalog';
import { getBestDirectProductDiscount } from '../cart/cartCalculations';
import { toast } from '@/stores/toastStore';

interface ProductCardProps {
    product: PublicProduct;
}

export function formatPublicBs(cents: number | null | undefined): string {
    if (cents === null || cents === undefined) return 'Bs 0.00';
    return `Bs ${(cents / 100).toFixed(2)}`;
}

export default function ProductCard({ product }: ProductCardProps) {
    const addItem = useStorefrontCartStore((s) => s.addItem);
    const updateQuantity = useStorefrontCartStore((s) => s.updateQuantity);
    const removeItem = useStorefrontCartStore((s) => s.removeItem);
    const cartItem = useStorefrontCartStore((s) =>
        s.items.find((i) => i.productId === product.id)
    );
    const { data: autoPromos = [] } = useActiveAutomaticPromotions();

    const directDiscount = getBestDirectProductDiscount(product, autoPromos);

    const primaryImage =
        product.images?.find((img) => img.is_primary)?.image_url ||
        product.images?.[0]?.image_url ||
        null;

    const outOfStock = product.stock <= 0;
    const reachedMax = cartItem ? cartItem.quantity >= product.stock : false;

    const handleAdd = () => {
        if (outOfStock || reachedMax) return;
        addItem(product, 1);
        toast.success(`${product.name} agregado al carrito`, 'Carrito');
    };

    const handleDecrement = () => {
        if (!cartItem) return;
        if (cartItem.quantity <= 1) {
            removeItem(product.id);
        } else {
            updateQuantity(product.id, cartItem.quantity - 1);
        }
    };

    return (
        <article
            className={`bg-white rounded-2xl border transition-all flex flex-col overflow-hidden group hover:-translate-y-0.5 hover:shadow-md ${
                directDiscount && !outOfStock
                    ? 'border-rose-200 hover:border-error/60'
                    : 'border-[#DCE5E1] hover:border-primary/60'
            }`}
        >
            {/* IMAGEN PRINCIPAL */}
            <div className="relative h-36 sm:h-44 bg-[#F6F9F8] flex items-center justify-center p-3 overflow-hidden border-b border-[#DCE5E1]/70">
                {primaryImage ? (
                    <img
                        src={primaryImage}
                        alt={product.name}
                        className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
                        loading="lazy"
                    />
                ) : (
                    <div className="flex flex-col items-center justify-center text-[#4B6059]/35">
                        <span className="material-symbols-outlined text-4xl sm:text-5xl">medication</span>
                        <span className="text-[10px] font-medium mt-1">Sin fotografía</span>
                    </div>
                )}

                {/* BADGE ROJO VIBRANTE DE OFERTA ARRIBA IZQUIERDA */}
                {directDiscount && !outOfStock && (
                    <div className="absolute top-2 left-2">
                        <span
                            className="inline-flex items-center gap-0.5 px-2.5 py-0.5 rounded-full bg-error text-white text-[11px] font-extrabold shadow-sm"
                            title={directDiscount.promo.title}
                        >
                            {directDiscount.badgeLabel}
                        </span>
                    </div>
                )}

                {/* INDICADORES CLÍNICOS ARRIBA DERECHA */}
                {(product.requires_prescription || (product.is_priority && !outOfStock)) && (
                    <div className="absolute top-2 right-2 flex flex-col items-end gap-1">
                        {product.requires_prescription && (
                            <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-50/95 text-amber-800 border border-amber-200 text-[10px] font-bold shadow-2xs"
                                title="Requiere receta médica"
                            >
                                <span className="material-symbols-outlined text-[12px]">prescriptions</span>
                                <span>Receta</span>
                            </span>
                        )}
                        {product.is_priority && !outOfStock && (
                            <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed text-[10px] font-extrabold shadow-2xs">
                                Top
                            </span>
                        )}
                    </div>
                )}

                {outOfStock && (
                    <div className="absolute inset-0 bg-white/80 backdrop-blur-[1px] flex items-center justify-center">
                        <span className="px-3 py-1 rounded-full bg-error text-white text-[11px] font-extrabold tracking-wide shadow-xs">
                            Agotado
                        </span>
                    </div>
                )}
            </div>

            {/* CUERPO DE LA TARJETA */}
            <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                    {product.category_name && (
                        <span className="text-[11px] font-bold text-primary block truncate">
                            {product.category_name}
                        </span>
                    )}
                    <h3 className="font-display text-[13px] sm:text-sm font-extrabold text-[#10201B] leading-snug line-clamp-2 min-h-[2.3rem]">
                        {product.name}
                    </h3>
                    {product.active_substance && (
                        <p className="text-[11px] text-[#4B6059] line-clamp-1">
                            {product.active_substance}
                            {product.pharmaceutical_form ? ` · ${product.pharmaceutical_form}` : ''}
                        </p>
                    )}
                </div>

                {/* PRECIO, STOCK Y ACCIÓN */}
                <div className="pt-2.5 border-t border-[#DCE5E1]/70 space-y-2.5">
                    <div className="flex items-end justify-between gap-2">
                        <div className="min-w-0">
                            {directDiscount ? (
                                <>
                                    <div className="flex flex-wrap items-baseline gap-1.5 font-mono tabular-nums">
                                        <span className="text-base sm:text-lg font-extrabold text-error leading-none">
                                            {formatPublicBs(directDiscount.finalPriceCents)}
                                        </span>
                                        <span className="text-[11px] text-slate-400 line-through">
                                            {formatPublicBs(product.price_cents)}
                                        </span>
                                    </div>
                                    <span className="text-[10px] text-primary font-bold block truncate mt-0.5">
                                        {directDiscount.promo.title}
                                    </span>
                                </>
                            ) : (
                                <>
                                    <span className="text-base sm:text-lg font-extrabold font-mono tabular-nums text-[#10201B] block leading-none">
                                        {formatPublicBs(product.price_cents)}
                                    </span>
                                    {product.box_price_cents && product.box_price_cents > 0 ? (
                                        <span className="text-[10px] text-[#4B6059] font-medium block mt-0.5 font-mono tabular-nums">
                                            Caja: {formatPublicBs(product.box_price_cents)}
                                        </span>
                                    ) : null}
                                </>
                            )}
                        </div>

                        <span className={`text-[10px] font-bold shrink-0 ${outOfStock ? 'text-error' : 'text-primary'}`}>
                            {outOfStock ? 'Sin stock' : `${product.stock} disp.`}
                        </span>
                    </div>

                    {cartItem && !outOfStock ? (
                        <div className="flex items-center justify-between gap-1 bg-emerald-50 border border-primary/30 rounded-xl p-1 h-9 sm:h-10">
                            <button
                                type="button"
                                onClick={handleDecrement}
                                className="w-8 h-7 sm:h-8 rounded-lg bg-white hover:bg-slate-50 text-[#10201B] flex items-center justify-center shadow-2xs transition-colors cursor-pointer"
                                aria-label={`Quitar una unidad de ${product.name}`}
                            >
                                <span className="material-symbols-outlined text-[16px]">
                                    {cartItem.quantity <= 1 ? 'delete' : 'remove'}
                                </span>
                            </button>
                            <span className="text-xs font-extrabold font-mono tabular-nums text-primary">
                                {cartItem.quantity} en carrito
                            </span>
                            <button
                                type="button"
                                onClick={handleAdd}
                                disabled={reachedMax}
                                className="w-8 h-7 sm:h-8 rounded-lg bg-primary hover:bg-[#00523A] text-white disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer"
                                aria-label={`Agregar otra unidad de ${product.name}`}
                            >
                                <span className="material-symbols-outlined text-[16px]">add</span>
                            </button>
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={handleAdd}
                            disabled={outOfStock || reachedMax}
                            className={`w-full h-9 sm:h-10 flex items-center justify-center gap-1.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                outOfStock || reachedMax
                                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                    : directDiscount
                                    ? 'bg-error hover:bg-rose-700 text-white shadow-xs active:scale-[0.98]'
                                    : 'bg-primary hover:bg-[#00523A] text-white shadow-xs active:scale-[0.98]'
                            }`}
                        >
                            <span className="material-symbols-outlined text-[16px]">shopping_bag</span>
                            <span>{outOfStock ? 'Agotado' : 'Agregar'}</span>
                        </button>
                    )}
                </div>
            </div>
        </article>
    );
}
