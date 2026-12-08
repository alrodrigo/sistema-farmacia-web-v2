import { useState, useRef } from 'react';
import { useProductImages } from '../hooks/useProductImages';
import { toast } from '@/stores/toastStore';
import { confirmDialog } from '@/stores/confirmModalStore';

interface ProductGalleryModalProps {
    product: any | null;
    onClose: () => void;
}

export default function ProductGalleryModal({ product, onClose }: ProductGalleryModalProps) {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [previewZoomUrl, setPreviewZoomUrl] = useState<string | null>(null);

    const {
        images = [],
        isLoading,
        uploadMutation,
        setPrimaryMutation,
        deleteMutation,
    } = useProductImages(product?.id || null);

    if (!product) return null;

    const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            toast.error('Solo se admiten archivos de imagen (PNG, JPG, WEBP)');
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            toast.warning('La imagen supera los 5 MB. Selecciona una imagen más liviana.');
            return;
        }

        uploadMutation.mutate(
            { file },
            {
                onSettled: () => {
                    if (fileInputRef.current) fileInputRef.current.value = '';
                },
            }
        );
    };

    const handleDelete = async (imageId: string, imageUrl: string, isPrimary: boolean) => {
        const ok = await confirmDialog({
            title: '¿Eliminar imagen del producto?',
            message: isPrimary
                ? 'Esta es la foto principal que se muestra en la tienda online. Si la eliminas, la siguiente foto de la lista pasará a ser la principal automáticamente.'
                : 'Esta imagen será retirada permanentemente del almacenamiento de la farmacia.',
            confirmText: 'Sí, eliminar',
            cancelText: 'Cancelar',
            type: 'danger',
        });

        if (ok) {
            deleteMutation.mutate({ imageId, imageUrl });
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-modal-backdrop">
            <div className="bg-surface-container-lowest max-w-3xl w-full rounded-3xl border border-surface-container shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
                {/* CABECERA */}
                <div className="p-6 border-b border-surface-container flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[26px]">photo_library</span>
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-base font-black text-on-surface">
                                    Galería de Fotografías
                                </h2>
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-surface-container-high text-secondary font-mono">
                                    {images.length} {images.length === 1 ? 'foto' : 'fotos'}
                                </span>
                            </div>
                            <p className="text-xs text-secondary mt-0.5">
                                <span className="font-bold text-on-surface">{product.name}</span>
                                {product.sku && <span className="font-mono ml-1.5 text-[11px]">({product.sku})</span>}
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        className="w-9 h-9 rounded-xl bg-surface-container-low hover:bg-surface-container text-secondary hover:text-on-surface flex items-center justify-center transition-colors cursor-pointer"
                        title="Cerrar ventana"
                    >
                        <span className="material-symbols-outlined text-[20px]">close</span>
                    </button>
                </div>

                {/* CUERPO DEL MODAL */}
                <div className="p-6 overflow-y-auto space-y-6 flex-1">
                    {/* ZONA DE SUBIDA */}
                    <div className="p-5 rounded-2xl bg-surface-container-low border border-surface-container space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <h3 className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                                    <span className="material-symbols-outlined text-primary text-[18px]">add_a_photo</span>
                                    <span>Agregar nueva fotografía</span>
                                </h3>
                                <p className="text-[11px] text-secondary mt-0.5">
                                    Formatos admitidos: WEBP, JPG, PNG (máx. 5 MB). Se alojará en el almacenamiento público oficial.
                                </p>
                            </div>

                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={handleFileSelected}
                                disabled={uploadMutation.isPending}
                                className="hidden"
                            />

                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={uploadMutation.isPending}
                                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-bold transition-all shadow-sm active:scale-95 disabled:opacity-50 cursor-pointer shrink-0"
                            >
                                {uploadMutation.isPending ? (
                                    <>
                                        <span className="material-symbols-outlined text-sm animate-spin">
                                            progress_activity
                                        </span>
                                        <span>Subiendo...</span>
                                    </>
                                ) : (
                                    <>
                                        <span className="material-symbols-outlined text-sm">upload</span>
                                        <span>Seleccionar Foto</span>
                                    </>
                                )}
                            </button>
                        </div>

                        {/* AVISO DE FOTO PRINCIPAL Y VISTA PÚBLICA */}
                        <div className="flex items-start gap-2 p-3 rounded-xl bg-primary/5 border border-primary/15 text-[11px] text-secondary">
                            <span className="material-symbols-outlined text-primary text-[16px] shrink-0 mt-0.5">
                                info
                            </span>
                            <p className="leading-relaxed">
                                <strong className="text-on-surface">Regla comercial:</strong> La foto con el distintivo{' '}
                                <span className="font-bold text-amber-700 bg-amber-100 px-1.5 py-0.2 rounded">
                                    ★ Principal
                                </span>{' '}
                                es la que se publica automáticamente en el catálogo y vitrina web pública de la farmacia.
                            </p>
                        </div>
                    </div>

                    {/* LISTA / GRID DE FOTOGRAFÍAS */}
                    <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-secondary mb-3">
                            Fotos en Catálogo ({images.length})
                        </h4>

                        {isLoading ? (
                            <div className="p-12 text-center text-secondary space-y-2">
                                <span className="material-symbols-outlined text-3xl animate-spin text-primary">
                                    progress_activity
                                </span>
                                <p className="text-xs">Cargando fotos del producto...</p>
                            </div>
                        ) : images.length === 0 ? (
                            <div className="p-10 text-center rounded-2xl border-2 border-dashed border-surface-container bg-surface-container-low/30 space-y-2">
                                <span className="material-symbols-outlined text-4xl text-secondary/40">
                                    hide_image
                                </span>
                                <p className="text-xs font-bold text-on-surface">
                                    Este producto aún no tiene fotografías registradas
                                </p>
                                <p className="text-[11px] text-secondary max-w-sm mx-auto">
                                    Sube la primera foto del medicamento para que aparezca disponible con imagen en la tienda web.
                                </p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                                {images.map((img) => (
                                    <div
                                        key={img.id}
                                        className={`rounded-2xl border overflow-hidden bg-surface-container-low flex flex-col transition-all group ${
                                            img.is_primary
                                                ? 'border-amber-400 ring-2 ring-amber-400/20 shadow-md'
                                                : 'border-surface-container hover:border-primary/40'
                                        }`}
                                    >
                                        {/* IMAGEN PREVIA */}
                                        <div className="relative h-44 bg-white flex items-center justify-center p-2 overflow-hidden border-b border-surface-container">
                                            <img
                                                src={img.image_url}
                                                alt={product.name}
                                                className="w-full h-full object-contain transition-transform group-hover:scale-105"
                                            />

                                            {/* BADGE PRINCIPAL */}
                                            {img.is_primary && (
                                                <div className="absolute top-2 left-2 flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500 text-white font-black text-[10px] shadow-sm tracking-wide">
                                                    <span className="material-symbols-outlined text-[13px]">star</span>
                                                    <span>PRINCIPAL</span>
                                                </div>
                                            )}

                                            {/* BOTÓN EXPANDIR */}
                                            <button
                                                type="button"
                                                onClick={() => setPreviewZoomUrl(img.image_url)}
                                                className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black"
                                                title="Ver tamaño completo"
                                            >
                                                <span className="material-symbols-outlined text-sm">fullscreen</span>
                                            </button>
                                        </div>

                                        {/* ACCIONES DE LA TARJETA */}
                                        <div className="p-3 bg-surface-container-lowest flex items-center justify-between gap-2 mt-auto">
                                            {img.is_primary ? (
                                                <span className="text-[11px] text-amber-700 font-bold flex items-center gap-1">
                                                    <span className="material-symbols-outlined text-[15px]">verified</span>
                                                    <span>En Tienda Web</span>
                                                </span>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => setPrimaryMutation.mutate(img.id)}
                                                    disabled={setPrimaryMutation.isPending}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-container hover:bg-primary/10 hover:text-primary text-secondary text-[11px] font-bold transition-colors cursor-pointer"
                                                >
                                                    <span className="material-symbols-outlined text-[14px]">star_border</span>
                                                    <span>Hacer Principal</span>
                                                </button>
                                            )}

                                            <button
                                                type="button"
                                                onClick={() => handleDelete(img.id, img.image_url, img.is_primary)}
                                                disabled={deleteMutation.isPending}
                                                className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
                                                title="Eliminar foto"
                                            >
                                                <span className="material-symbols-outlined text-[18px]">delete</span>
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* PIE DEL MODAL */}
                <div className="p-4 border-t border-surface-container bg-surface-container-low flex justify-end">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-5 py-2 rounded-xl bg-surface-container-high hover:bg-surface-container text-on-surface text-xs font-bold transition-all cursor-pointer"
                    >
                        Listo / Cerrar
                    </button>
                </div>
            </div>

            {/* MODAL DE ZOOM / VISTA PREVIA COMPLETA */}
            {previewZoomUrl && (
                <div
                    onClick={() => setPreviewZoomUrl(null)}
                    className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="relative max-w-3xl w-full max-h-[85vh] bg-surface-container-lowest rounded-3xl p-3 border border-surface-container flex flex-col items-center"
                    >
                        <button
                            type="button"
                            onClick={() => setPreviewZoomUrl(null)}
                            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black cursor-pointer"
                        >
                            <span className="material-symbols-outlined text-sm">close</span>
                        </button>
                        <img
                            src={previewZoomUrl}
                            alt="Foto ampliada"
                            className="max-h-[75vh] w-auto object-contain rounded-2xl"
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
