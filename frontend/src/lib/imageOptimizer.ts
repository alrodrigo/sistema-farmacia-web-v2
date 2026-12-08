export type ImageOptimizationProfile = 'product' | 'banner' | 'document';

export const IMAGE_OPTIMIZATION_PROFILES: Record<
    ImageOptimizationProfile,
    { maxDimension: number; quality: number }
> = {
    product: { maxDimension: 800, quality: 0.80 },
    banner: { maxDimension: 1400, quality: 0.82 },
    document: { maxDimension: 1200, quality: 0.78 },
};

function stripExtension(fileName: string): string {
    const idx = fileName.lastIndexOf('.');
    return idx > 0 ? fileName.slice(0, idx) : fileName;
}

/**
 * Optimiza y redimensiona una imagen en el navegador usando <canvas>,
 * exportando a formato WebP según el perfil elegido:
 * - product: máx. 800px, calidad 0.80 (conserva transparencia)
 * - banner: máx. 1400px, calidad 0.82
 * - document: máx. 1200px, calidad 0.78 (comprobantes QR y recetas médicas)
 *
 * Si el archivo no es una imagen rasterizada o el entorno no soporta canvas/WebP,
 * devuelve el File original de forma segura sin interrumpir la carga.
 */
export async function optimizeImageToWebp(
    file: File,
    profile: ImageOptimizationProfile
): Promise<File> {
    if (
        !file ||
        !file.type.startsWith('image/') ||
        file.type === 'image/svg+xml' ||
        typeof document === 'undefined' ||
        typeof URL === 'undefined' ||
        typeof URL.createObjectURL !== 'function'
    ) {
        return file;
    }

    const { maxDimension, quality } = IMAGE_OPTIMIZATION_PROFILES[profile];
    const objectUrl = URL.createObjectURL(file);

    try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error('No se pudo decodificar la imagen'));
            image.src = objectUrl;
        });

        const srcWidth = img.naturalWidth || img.width;
        const srcHeight = img.naturalHeight || img.height;
        if (!srcWidth || !srcHeight) {
            return file;
        }

        const scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
        const targetWidth = Math.max(1, Math.round(srcWidth * scale));
        const targetHeight = Math.max(1, Math.round(srcHeight * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
            return file;
        }

        // Limpiar con transparencia para conservar canal alfa en productos PNG/WebP
        ctx.clearRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

        const webpBlob = await new Promise<Blob | null>((resolve) => {
            canvas.toBlob((blob) => resolve(blob), 'image/webp', quality);
        });

        if (!webpBlob) {
            return file;
        }

        const optimizedName = `${stripExtension(file.name || 'image')}.webp`;
        return new File([webpBlob], optimizedName, {
            type: 'image/webp',
            lastModified: Date.now(),
        });
    } catch {
        return file;
    } finally {
        URL.revokeObjectURL(objectUrl);
    }
}
