import { describe, it, expect } from 'vitest';
import {
    IMAGE_OPTIMIZATION_PROFILES,
    optimizeImageToWebp,
} from './imageOptimizer';

describe('imageOptimizer', () => {
    it('defines expected WebP compression profiles', () => {
        expect(IMAGE_OPTIMIZATION_PROFILES.product).toEqual({
            maxDimension: 800,
            quality: 0.80,
        });
        expect(IMAGE_OPTIMIZATION_PROFILES.banner).toEqual({
            maxDimension: 1400,
            quality: 0.82,
        });
        expect(IMAGE_OPTIMIZATION_PROFILES.document).toEqual({
            maxDimension: 1200,
            quality: 0.78,
        });
    });

    it('returns non-raster or SVG files untouched as a safe fallback', async () => {
        const pdfFile = new File(['%PDF-1.4'], 'receta.pdf', { type: 'application/pdf' });
        const svgFile = new File(['<svg></svg>'], 'logo.svg', { type: 'image/svg+xml' });

        await expect(optimizeImageToWebp(pdfFile, 'document')).resolves.toBe(pdfFile);
        await expect(optimizeImageToWebp(svgFile, 'product')).resolves.toBe(svgFile);
    });
});
