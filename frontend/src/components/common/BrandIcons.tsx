import { useBrandingStore } from '@/stores/brandingStore';

/**
 * Ícono vectorial oficial de WhatsApp (teléfono dentro de globo de diálogo).
 */
export function WhatsAppIcon({ className = 'w-4 h-4' }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
            className={className}
        >
            <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2Zm5.8 14.12c-.24.68-1.41 1.31-1.95 1.39-.5.08-1.13.11-1.83-.11-.42-.14-.97-.32-1.67-.62-2.94-1.27-4.86-4.24-5.01-4.44-.15-.2-1.2-1.6-1.2-3.05s.76-2.16 1.03-2.46c.27-.3.59-.37.79-.37.2 0 .4.01.57.01.18 0 .43-.07.67.51.24.59.83 2.04.9 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.45.52-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.14 1.01 2.09 1.33 2.39 1.48.3.15.47.12.64-.08.18-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.49.22.56.34.08.13.08.73-.16 1.41Z" />
        </svg>
    );
}

/**
 * Emblema de marca de la farmacia:
 * 1. Usa el logo personalizado subido en Configuración (brandingStore.logoImage) si existe.
 * 2. De lo contrario renderiza un emblema vectorial clínico moderno con cruz farmacéutica y pulso.
 */
export function PharmacyLogoMark({
    size = 'md',
    variant = 'light',
}: {
    size?: 'sm' | 'md' | 'lg';
    variant?: 'light' | 'dark';
}) {
    const { logoType, logoImage } = useBrandingStore();

    const sizeClasses =
        size === 'sm'
            ? 'w-8 h-8 rounded-xl'
            : size === 'lg'
            ? 'w-12 h-12 rounded-2xl'
            : 'w-10 h-10 rounded-2xl';

    if (logoType === 'image' && logoImage) {
        return (
            <div
                className={`${sizeClasses} bg-white p-1 border border-[#DCE5E1] shadow-sm flex items-center justify-center overflow-hidden shrink-0`}
            >
                <img
                    src={logoImage}
                    alt="Logo de la farmacia"
                    className="w-full h-full object-contain"
                />
            </div>
        );
    }

    return (
        <div
            className={`${sizeClasses} flex items-center justify-center overflow-hidden shrink-0 shadow-sm ${
                variant === 'dark'
                    ? 'bg-primary/25 border border-primary/45'
                    : 'bg-gradient-to-br from-tertiary-container via-tertiary to-primary border border-white/20'
            }`}
        >
            <svg
                viewBox="0 0 48 48"
                fill="none"
                aria-hidden="true"
                className="w-[74%] h-[74%]"
            >
                <rect
                    x="18.5"
                    y="6"
                    width="11"
                    height="36"
                    rx="4"
                    fill="#ffffff"
                />
                <rect
                    x="6"
                    y="18.5"
                    width="36"
                    height="11"
                    rx="4"
                    fill="#ffffff"
                />
                <path
                    d="M12 24h5.5l2.5-5 3.5 10 3-6 2 1h7.5"
                    stroke="#00684A"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            </svg>
        </div>
    );
}
