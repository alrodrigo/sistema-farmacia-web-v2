import { useState, useMemo, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
    usePublicCategories,
    usePublicProducts,
    useActiveAutomaticPromotions,
} from './useStorefrontCatalog';
import { getBestDirectProductDiscount } from '../cart/cartCalculations';
import ProductCard from './ProductCard';

type SortOption = 'priority' | 'price_asc' | 'price_desc' | 'name_asc';

export default function CatalogPage() {
    const [searchParams, setSearchParams] = useSearchParams();

    const initialQ = searchParams.get('q') || '';
    const initialCat = searchParams.get('cat') || '';
    const initialOffers = searchParams.get('ofertas') === '1';

    const [searchTerm, setSearchTerm] = useState(initialQ);
    const [debouncedSearch, setDebouncedSearch] = useState(initialQ);
    const [selectedCategory, setSelectedCategory] = useState(initialCat);
    const [onlyOffers, setOnlyOffers] = useState(initialOffers);
    const [onlyInStock, setOnlyInStock] = useState(true);
    const [sortBy, setSortBy] = useState<SortOption>('priority');

    // Sincronizar cambios externos de URL (ej. búsqueda desde cabecera o Ofertas=1)
    useEffect(() => {
        const q = searchParams.get('q') || '';
        const cat = searchParams.get('cat') || '';
        const offers = searchParams.get('ofertas') === '1';
        setSearchTerm(q);
        setDebouncedSearch(q);
        setSelectedCategory(cat);
        setOnlyOffers(offers);
    }, [searchParams]);

    // Debounce del buscador predictivo local
    useEffect(() => {
        const t = setTimeout(() => setDebouncedSearch(searchTerm), 220);
        return () => clearTimeout(t);
    }, [searchTerm]);

    const { data: categories = [] } = usePublicCategories();
    const { data: autoPromos = [] } = useActiveAutomaticPromotions();
    const { data: rawProducts = [], isLoading } = usePublicProducts({
        search: debouncedSearch,
        categoryId: selectedCategory || undefined,
        onlyInStock,
    });

    const sortedProducts = useMemo(() => {
        const filtered = onlyOffers
            ? rawProducts.filter((p) => getBestDirectProductDiscount(p, autoPromos) !== null)
            : rawProducts;
        const list = [...filtered];
        switch (sortBy) {
            case 'price_asc':
                return list.sort((a, b) => a.price_cents - b.price_cents);
            case 'price_desc':
                return list.sort((a, b) => b.price_cents - a.price_cents);
            case 'name_asc':
                return list.sort((a, b) => a.name.localeCompare(b.name));
            case 'priority':
            default:
                return list;
        }
    }, [rawProducts, onlyOffers, autoPromos, sortBy]);

    const handleCategorySelect = (catId: string) => {
        setSelectedCategory(catId);
        const next = new URLSearchParams(searchParams);
        if (catId) next.set('cat', catId);
        else next.delete('cat');
        setSearchParams(next, { replace: true });
    };

    const handleToggleOffers = () => {
        const nextVal = !onlyOffers;
        setOnlyOffers(nextVal);
        const next = new URLSearchParams(searchParams);
        if (nextVal) next.set('ofertas', '1');
        else next.delete('ofertas');
        setSearchParams(next, { replace: true });
    };

    const clearAllFilters = () => {
        setSearchTerm('');
        setDebouncedSearch('');
        setSelectedCategory('');
        setOnlyOffers(false);
        setOnlyInStock(false);
        setSearchParams({}, { replace: true });
    };

    return (
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 sm:space-y-6">
            {/* CABECERA DEL CATÁLOGO Y FILTROS */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#DCE5E1] shadow-xs space-y-3.5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                        <h1 className="font-display text-lg sm:text-xl font-bold text-[#10201B] tracking-tight">
                            Catálogo farmacéutico
                        </h1>
                        <p className="text-xs text-[#4B6059] mt-0.5 font-mono tabular-nums">
                            {sortedProducts.length} {sortedProducts.length === 1 ? 'resultado' : 'resultados'} por nombre comercial o principio activo
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5">
                        <button
                            type="button"
                            onClick={handleToggleOffers}
                            className={`h-9 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                                onlyOffers
                                    ? 'bg-error text-white border-error shadow-xs'
                                    : 'bg-rose-50 text-error border-rose-200 hover:bg-rose-100'
                            }`}
                        >
                            <span className="material-symbols-outlined text-[15px]">local_fire_department</span>
                            <span>Solo ofertas</span>
                        </button>

                        <label className="flex items-center gap-2 text-xs font-medium text-[#10201B] cursor-pointer select-none py-1">
                            <input
                                type="checkbox"
                                checked={onlyInStock}
                                onChange={(e) => setOnlyInStock(e.target.checked)}
                                className="rounded accent-[#00684A] w-4 h-4 cursor-pointer"
                            />
                            <span>Solo disponibles</span>
                        </label>

                        <select
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value as SortOption)}
                            aria-label="Ordenar catálogo"
                            className="h-9 px-3 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] text-xs font-semibold text-[#10201B] focus:outline-none focus:border-[#00684A] cursor-pointer"
                        >
                            <option value="priority">Destacados primero</option>
                            <option value="price_asc">Menor precio</option>
                            <option value="price_desc">Mayor precio</option>
                            <option value="name_asc">Nombre (A-Z)</option>
                        </select>
                    </div>
                </div>

                {/* BUSCADOR PREDICTIVO EN CATÁLOGO */}
                <div className="relative">
                    <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[#4B6059] text-[19px] pointer-events-none">
                        search
                    </span>
                    <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Filtrar por medicamento, principio activo (ej. Ibuprofeno) o descripción..."
                        aria-label="Filtrar catálogo"
                        className="w-full h-10 sm:h-11 pl-10 pr-10 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] text-xs sm:text-sm text-[#10201B] placeholder:text-[#4B6059]/70 focus:bg-white focus:outline-none focus:border-[#00684A]"
                    />
                    {searchTerm && (
                        <button
                            type="button"
                            onClick={() => setSearchTerm('')}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4B6059] hover:text-[#10201B] cursor-pointer"
                            aria-label="Limpiar filtro"
                        >
                            <span className="material-symbols-outlined text-lg">close</span>
                        </button>
                    )}
                </div>

                {/* PILLS DE CATEGORÍAS */}
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-none">
                    <button
                        type="button"
                        onClick={() => handleCategorySelect('')}
                        className={`h-8 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                            selectedCategory === ''
                                ? 'bg-[#00684A] text-white shadow-2xs'
                                : 'bg-[#F6F9F8] text-[#4B6059] border border-[#DCE5E1] hover:bg-[#E7F4EF] hover:text-[#10201B]'
                        }`}
                    >
                        Todas las categorías
                    </button>
                    {categories.map((cat) => (
                        <button
                            key={cat.id}
                            type="button"
                            onClick={() => handleCategorySelect(cat.id)}
                            className={`h-8 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 ${
                                selectedCategory === cat.id
                                    ? 'bg-[#00684A] text-white shadow-2xs'
                                    : 'bg-[#F6F9F8] text-[#4B6059] border border-[#DCE5E1] hover:bg-[#E7F4EF] hover:text-[#10201B]'
                            }`}
                        >
                            {cat.icon && (
                                <span className="material-symbols-outlined text-[15px]">
                                    {cat.icon}
                                </span>
                            )}
                            <span>{cat.name}</span>
                        </button>
                    ))}
                </div>
            </div>

            {/* RESULTADOS */}
            {isLoading ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                        <div
                            key={n}
                            className="h-72 rounded-2xl bg-white border border-[#DCE5E1] animate-pulse"
                        />
                    ))}
                </div>
            ) : sortedProducts.length === 0 ? (
                <div className="p-8 sm:p-12 text-center bg-white rounded-2xl border border-[#DCE5E1] space-y-3">
                    <span className="material-symbols-outlined text-5xl text-[#4B6059]/35">
                        search_off
                    </span>
                    <h2 className="font-display text-sm sm:text-base font-bold text-[#10201B]">
                        No encontramos medicamentos con esos filtros
                    </h2>
                    <p className="text-xs text-[#4B6059] max-w-md mx-auto leading-relaxed">
                        Prueba buscando por el principio activo o envíanos tu receta médica para verificar disponibilidad en sucursal.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                        <button
                            type="button"
                            onClick={clearAllFilters}
                            className="px-4 py-2 rounded-xl border border-[#DCE5E1] text-xs font-semibold text-[#10201B] hover:bg-[#F6F9F8] cursor-pointer"
                        >
                            Limpiar filtros
                        </button>
                        <Link
                            to="/receta"
                            className="px-4 py-2 rounded-xl bg-[#00684A] hover:bg-[#00523A] text-white text-xs font-semibold"
                        >
                            Cotizar por receta
                        </Link>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                    {sortedProducts.map((product) => (
                        <ProductCard key={product.id} product={product} />
                    ))}
                </div>
            )}
        </div>
    );
}
