-- ==============================================================================
-- FASE 2: AJUSTE MÍNIMO EN BD (STORE_SETTINGS) Y POLÍTICAS COMPLETAS DE STORAGE
-- ==============================================================================

-- 1. Agregar payment_qr_url a store_settings para almacenar la imagen del QR bancario de la farmacia
ALTER TABLE public.store_settings 
ADD COLUMN IF NOT EXISTS payment_qr_url TEXT;

COMMENT ON COLUMN public.store_settings.payment_qr_url IS 'URL de la imagen del código QR bancario oficial de la farmacia para cobros por Pago Simple QR';

-- 2. Asegurar permisos de lectura pública para la tienda web y edición para personal
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "store_settings lectura pública" ON public.store_settings;
CREATE POLICY "store_settings lectura pública"
    ON public.store_settings FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "store_settings solo staff edita" ON public.store_settings;
CREATE POLICY "store_settings solo staff edita"
    ON public.store_settings FOR ALL
    TO authenticated
    USING (public.is_staff())
    WITH CHECK (public.is_staff());

GRANT SELECT ON public.store_settings TO anon, authenticated;

-- 3. Políticas RLS completas en store-media para personal administrativo (INSERT, UPDATE, DELETE)
DROP POLICY IF EXISTS "store-media solo personal sube archivos" ON storage.objects;
DROP POLICY IF EXISTS "store-media solo personal actualiza archivos" ON storage.objects;
DROP POLICY IF EXISTS "store-media solo personal elimina archivos" ON storage.objects;

-- INSERT: Permite subir fotos de productos, banners, logo y QR bancario
CREATE POLICY "store-media solo personal sube archivos"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (bucket_id = 'store-media' AND public.is_staff());

-- UPDATE: Permite actualizar o reemplazar imágenes existentes
CREATE POLICY "store-media solo personal actualiza archivos"
    ON storage.objects FOR UPDATE
    TO authenticated
    USING (bucket_id = 'store-media' AND public.is_staff())
    WITH CHECK (bucket_id = 'store-media' AND public.is_staff());

-- DELETE: Permite eliminar fotos y banners dados de baja
CREATE POLICY "store-media solo personal elimina archivos"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (bucket_id = 'store-media' AND public.is_staff());
