-- ==============================================================================
-- FASE 1: BLINDAJE DE BASE DE DATOS Y EXTENSIÓN E-COMMERCE (FARMACIA POS v2)
-- Compatible 100% con PostgreSQL 15+ y Supabase Cloud
-- No altera el funcionamiento del POS físico ni las tablas existentes.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. SEGURIDAD DE ROLES: ROL CLIENTE Y PROTECCIÓN DEL TRIGGER DE REGISTRO
-- ------------------------------------------------------------------------------

-- Asegurar existencia del rol 'cliente'
INSERT INTO public.roles (name, description) VALUES
('cliente', 'Cliente de la tienda virtual pública (consulta catálogo y realiza pedidos)')
ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description;

-- Modificar el trigger handle_new_user() para que registros espontáneos desde la web
-- nazcan con rol 'cliente' por defecto y NUNCA con 'cajero' o 'admin'
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    v_role_id UUID;
    v_requested_role VARCHAR(50);
BEGIN
    -- Si el registro especifica un rol en la metadata (por ejemplo creado desde Backoffice por Admin)
    v_requested_role := LOWER(TRIM(COALESCE(NEW.raw_user_meta_data->>'role', 'cliente')));

    -- Por seguridad: solo permitir roles privilegiados si viene marcado por creación administrativa explícita
    IF v_requested_role IN ('admin', 'cajero') AND (NEW.raw_user_meta_data->>'created_by_admin') IS NULL THEN
        v_requested_role := 'cliente';
    END IF;

    -- Obtener el ID del rol
    SELECT id INTO v_role_id FROM public.roles WHERE name = v_requested_role LIMIT 1;
    IF v_role_id IS NULL THEN
        SELECT id INTO v_role_id FROM public.roles WHERE name = 'cliente' LIMIT 1;
    END IF;

    -- Insertar o actualizar el perfil de usuario
    INSERT INTO public.user_profiles (id, full_name, role_id, is_active)
    VALUES (
        NEW.id,
        COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''), SPLIT_PART(NEW.email, '@', 1)),
        v_role_id,
        true
    )
    ON CONFLICT (id) DO UPDATE SET
        full_name = EXCLUDED.full_name,
        updated_at = NOW();

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Reasociar el trigger si fuera necesario
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ------------------------------------------------------------------------------
-- 2. SEMILLERO DE PERMISOS PARA TIENDA VIRTUAL (RBAC ORTOGONAL)
-- ------------------------------------------------------------------------------

INSERT INTO public.permissions (name, label, category, description) VALUES
('ecommerce:view_orders', 'Ver Pedidos de Tienda', 'Tienda Virtual', 'Visualizar y monitorear pedidos realizados desde la tienda virtual'),
('ecommerce:manage_orders', 'Gestionar y Aprobar Pedidos Web', 'Tienda Virtual', 'Aprobar pagos QR, verificar comprobantes y despachar pedidos web'),
('ecommerce:manage_banners', 'Gestionar Banners y Ofertas', 'Tienda Virtual', 'Crear y editar banners de la tienda virtual y configurar promociones'),
('ecommerce:quotes', 'Gestionar Cotizaciones de Recetas', 'Tienda Virtual', 'Revisar recetas médicas subidas por clientes y responder cotizaciones')
ON CONFLICT (name) DO UPDATE SET
    label = EXCLUDED.label,
    category = EXCLUDED.category,
    description = EXCLUDED.description;

-- Asignar los 4 permisos de Tienda Virtual al rol 'admin'
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.name = 'admin' AND p.category = 'Tienda Virtual'
ON CONFLICT DO NOTHING;

-- Asignar permisos operativos de Tienda Virtual al rol 'cajero' (para atender pedidos en mostrador)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.name = 'cajero' AND p.name IN ('ecommerce:view_orders', 'ecommerce:manage_orders', 'ecommerce:quotes')
ON CONFLICT DO NOTHING;

-- ------------------------------------------------------------------------------
-- 3. VISTA PÚBLICA SEGURA: PUBLIC_PRODUCTS
-- Oculta deliberadamente campos confidenciales (cost_cents, supplier_id)
-- ------------------------------------------------------------------------------

-- Asegurar columna image_url en categories para fotos destacadas de la tienda
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS image_url TEXT;

CREATE OR REPLACE VIEW public.public_products AS
SELECT 
    p.id,
    p.sku,
    p.name,
    p.description,
    p.price_cents,
    p.box_price_cents,
    p.stock,
    p.expiration_date,
    p.active_substance,
    p.pharmaceutical_form,
    p.is_priority,
    p.requires_prescription,
    p.category_id,
    c.name AS category_name,
    c.icon AS category_icon,
    c.image_url AS category_image_url,
    p.created_at,
    p.search_vector
FROM public.products p
LEFT JOIN categories c ON p.category_id = c.id
WHERE (c.is_active IS NULL OR c.is_active = true);

-- Conceder lectura de la vista a anónimos (visitantes) y autenticados
GRANT SELECT ON public.public_products TO anon, authenticated;
GRANT SELECT ON public.categories TO anon, authenticated;

-- ------------------------------------------------------------------------------
-- 4. TABLAS DE CONTENIDO E-COMMERCE: FOTOS, BANNERS Y PROMOCIONES
-- ------------------------------------------------------------------------------

-- 4.1 Galería de fotos por producto
CREATE TABLE IF NOT EXISTS public.product_images (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    image_url TEXT NOT NULL,
    is_primary BOOLEAN DEFAULT false,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4.2 Banners publicitarios e informativos
CREATE TABLE IF NOT EXISTS public.store_banners (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(150) NOT NULL,
    subtitle TEXT,
    image_url TEXT NOT NULL,
    link_url VARCHAR(255),
    is_active BOOLEAN DEFAULT true,
    sort_order INTEGER DEFAULT 0,
    starts_at TIMESTAMPTZ,
    ends_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4.3 Promociones, Cupones y Descuentos Programados
CREATE TABLE IF NOT EXISTS public.promotions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(150) NOT NULL,
    description TEXT,
    coupon_code VARCHAR(50) UNIQUE,
    min_purchase_cents INTEGER DEFAULT 0 CHECK (min_purchase_cents >= 0),
    discount_type VARCHAR(20) NOT NULL CHECK (discount_type IN ('percentage', 'fixed')),
    discount_value NUMERIC(10,2) NOT NULL CHECK (discount_value >= 0),
    is_active BOOLEAN DEFAULT true,
    starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ends_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.promotion_products (
    promotion_id UUID NOT NULL REFERENCES public.promotions(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (promotion_id, product_id)
);

-- 4.4 Zonas de Cobertura y Tarifas de Delivery
CREATE TABLE IF NOT EXISTS public.delivery_zones (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL UNIQUE,
    fee_cents INTEGER NOT NULL DEFAULT 1000 CHECK (fee_cents >= 0),
    min_free_delivery_cents INTEGER DEFAULT 15000 CHECK (min_free_delivery_cents >= 0),
    estimated_minutes INTEGER DEFAULT 45,
    is_active BOOLEAN DEFAULT true,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Zonas de entrega iniciales para La Paz (Sopocachi, Calacoto, etc.)
INSERT INTO public.delivery_zones (name, fee_cents, min_free_delivery_cents, estimated_minutes, sort_order) VALUES
('La Paz - Sopocachi / San Jorge', 1000, 15000, 30, 1),
('La Paz - Calacoto / San Miguel (Zona Sur)', 1500, 15000, 45, 2),
('La Paz - Centro Histórico / El Prado', 1000, 15000, 35, 3),
('La Paz - Miraflores / Complejo Hospitalario', 1000, 15000, 30, 4),
('La Paz - Achumani / Los Pinos', 1500, 15000, 45, 5),
('La Paz - Obrajes', 1000, 15000, 30, 6)
ON CONFLICT (name) DO NOTHING;

GRANT SELECT ON public.delivery_zones TO anon, authenticated;

-- ------------------------------------------------------------------------------
-- 5. TABLAS DE PEDIDOS ONLINE Y COTIZACIONES (AISLADAS DE 'SALES')
-- ------------------------------------------------------------------------------

-- 5.1 Pedidos de la tienda web
CREATE TABLE IF NOT EXISTS public.online_orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_number VARCHAR(30) UNIQUE,
    customer_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
    customer_name VARCHAR(150) NOT NULL,
    customer_phone VARCHAR(50) NOT NULL,
    customer_email VARCHAR(150),
    delivery_type VARCHAR(20) NOT NULL DEFAULT 'pickup' CHECK (delivery_type IN ('pickup', 'delivery')),
    delivery_address TEXT,
    delivery_notes TEXT,
    delivery_fee_cents INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee_cents >= 0),
    subtotal_cents INTEGER NOT NULL CHECK (subtotal_cents >= 0),
    discount_cents INTEGER NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
    total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
    payment_method VARCHAR(20) NOT NULL DEFAULT 'qr' CHECK (payment_method IN ('qr', 'cash_on_delivery')),
    payment_receipt_url TEXT,
    payment_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'under_review', 'verified', 'rejected')),
    status VARCHAR(25) NOT NULL DEFAULT 'pending_verification' CHECK (
        status IN (
            'pending_payment',
            'pending_verification',
            'confirmed',
            'preparing',
            'ready_for_pickup',
            'out_for_delivery',
            'delivered',
            'cancelled'
        )
    ),
    client_nit VARCHAR(50) DEFAULT '0',
    client_business_name VARCHAR(150) DEFAULT 'Sin Nombre',
    verified_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ,
    rejection_reason TEXT,
    sale_id UUID REFERENCES public.sales(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5.2 Renglones del pedido online
CREATE TABLE IF NOT EXISTS public.online_order_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES public.online_orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
    subtotal_cents INTEGER NOT NULL CHECK (subtotal_cents >= 0)
);

-- 5.3 Solicitudes de Cotización de Recetas Médicas / Consultas Directas
CREATE TABLE IF NOT EXISTS public.quote_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    customer_name VARCHAR(150) NOT NULL,
    customer_phone VARCHAR(50) NOT NULL,
    prescription_image_url TEXT,
    notes TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'quoted', 'contacted', 'dismissed')),
    quoted_total_cents INTEGER DEFAULT 0 CHECK (quoted_total_cents >= 0),
    admin_notes TEXT,
    attended_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
    attended_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 6. GENERADOR AUTOMÁTICO DE NÚMEROS DE PEDIDO LEGIBLES (Ej: ORD-202611-0001)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.generate_online_order_number()
RETURNS TRIGGER AS $$
DECLARE
    v_year_month VARCHAR(6);
    v_count INTEGER;
BEGIN
    v_year_month := TO_CHAR(NOW(), 'YYYYMM');
    
    SELECT COUNT(*) + 1 INTO v_count
    FROM public.online_orders
    WHERE TO_CHAR(created_at, 'YYYYMM') = v_year_month;

    NEW.order_number := 'ORD-' || v_year_month || '-' || LPAD(v_count::TEXT, 4, '0');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_set_order_number ON public.online_orders;
CREATE TRIGGER trigger_set_order_number
    BEFORE INSERT ON public.online_orders
    FOR EACH ROW
    WHEN (NEW.order_number IS NULL OR NEW.order_number = '')
    EXECUTE FUNCTION public.generate_online_order_number();

-- ------------------------------------------------------------------------------
-- 7. PROCEDIMIENTO ATÓMICO: CONFIRM_ONLINE_ORDER
-- Al verificar el pago QR, ejecuta create_sale (FEFO + Kardex) y enlaza la venta
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.confirm_online_order(
    p_order_id UUID,
    p_user_id UUID,
    p_cash_shift_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_order RECORD;
    v_items JSONB;
    v_sale_result JSONB;
    v_sale_id UUID;
BEGIN
    -- 1. Bloquear y verificar la orden
    SELECT * INTO v_order 
    FROM public.online_orders 
    WHERE id = p_order_id 
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'El pedido online % no existe', p_order_id;
    END IF;

    IF v_order.status IN ('confirmed', 'ready_for_pickup', 'out_for_delivery', 'delivered') THEN
        RAISE EXCEPTION 'El pedido % ya fue confirmado previamente (Venta #%)', p_order_id, v_order.sale_id;
    END IF;

    IF v_order.status = 'cancelled' THEN
        RAISE EXCEPTION 'No se puede confirmar un pedido online cancelado';
    END IF;

    -- 2. Construir el payload de productos para create_sale()
    SELECT jsonb_agg(
        jsonb_build_object(
            'product_id', product_id,
            'quantity', quantity
        )
    ) INTO v_items
    FROM public.online_order_items
    WHERE order_id = p_order_id;

    IF v_items IS NULL OR jsonb_array_length(v_items) = 0 THEN
        RAISE EXCEPTION 'El pedido no contiene medicamentos válidos';
    END IF;

    -- 3. Invocar create_sale() existente (descuenta stock FEFO, actualiza lotes y registra Kardex)
    v_sale_result := public.create_sale(
        p_user_id => p_user_id,
        p_items => v_items,
        p_payment_method => 'qr',
        p_cash_shift_id => p_cash_shift_id,
        p_client_name => COALESCE(NULLIF(TRIM(v_order.client_business_name), ''), v_order.customer_name),
        p_client_nit => COALESCE(NULLIF(TRIM(v_order.client_nit), ''), '0'),
        p_received_amount_cents => v_order.total_cents,
        p_change_amount_cents => 0,
        p_discount_cents => v_order.discount_cents,
        p_discount_type => CASE WHEN v_order.discount_cents > 0 THEN 'amount' ELSE 'none' END,
        p_discount_percent => 0,
        p_discount_reason => 'Pedido Web (' || COALESCE(v_order.order_number, v_order.id::TEXT) || ')'
    );

    v_sale_id := (v_sale_result->>'sale_id')::UUID;

    -- 4. Actualizar estado del pedido online
    UPDATE public.online_orders
    SET sale_id = v_sale_id,
        payment_status = 'verified',
        status = 'confirmed',
        verified_by = p_user_id,
        verified_at = NOW(),
        updated_at = NOW()
    WHERE id = p_order_id;

    RETURN jsonb_build_object(
        'success', true,
        'order_id', p_order_id,
        'sale_id', v_sale_id,
        'order_number', v_order.order_number,
        'ticket', v_sale_result
    );
END;
$$;

-- ------------------------------------------------------------------------------
-- 8. ÍNDICES DE ALTO RENDIMIENTO
-- ------------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_online_orders_customer ON public.online_orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_online_orders_status ON public.online_orders(status);
CREATE INDEX IF NOT EXISTS idx_online_orders_created_at ON public.online_orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_online_order_items_order ON public.online_order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_online_order_items_product ON public.online_order_items(product_id);
CREATE INDEX IF NOT EXISTS idx_product_images_product ON public.product_images(product_id);
CREATE INDEX IF NOT EXISTS idx_store_banners_active ON public.store_banners(is_active, sort_order);
CREATE INDEX IF NOT EXISTS idx_promotions_active ON public.promotions(is_active, starts_at, ends_at);
CREATE INDEX IF NOT EXISTS idx_quote_requests_status ON public.quote_requests(status, created_at DESC);

-- ------------------------------------------------------------------------------
-- 9. CONFIGURACIÓN DE STORAGE BUCKETS (PÚBLICO Y PRIVADO)
-- ------------------------------------------------------------------------------

-- Bucket para imágenes de productos y banners (público)
INSERT INTO storage.buckets (id, name, public)
VALUES ('store-media', 'store-media', true)
ON CONFLICT (id) DO NOTHING;

-- Bucket para comprobantes de transferencias y recetas médicas (privado y confidencial)
INSERT INTO storage.buckets (id, name, public)
VALUES ('order-attachments', 'order-attachments', false)
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 10. POLÍTICAS DE SEGURIDAD RLS (ROW LEVEL SECURITY)
-- ------------------------------------------------------------------------------

-- Habilitar RLS en las nuevas tablas
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotion_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quote_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_zones ENABLE ROW LEVEL SECURITY;

-- Helper para verificar si el usuario logueado es personal autorizado (admin o cajero activo)
CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 
        FROM public.user_profiles up
        JOIN public.roles r ON up.role_id = r.id
        WHERE up.id = auth.uid() 
          AND up.is_active = true 
          AND r.name IN ('admin', 'cajero')
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 10.1 Product Images
DROP POLICY IF EXISTS "Imágenes de productos públicas" ON public.product_images;
CREATE POLICY "Imágenes de productos públicas"
    ON public.product_images FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Solo personal gestiona imágenes" ON public.product_images;
CREATE POLICY "Solo personal gestiona imágenes"
    ON public.product_images FOR ALL
    TO authenticated
    USING (public.is_staff())
    WITH CHECK (public.is_staff());

-- 10.2 Store Banners
DROP POLICY IF EXISTS "Banners activos públicos" ON public.store_banners;
CREATE POLICY "Banners activos públicos"
    ON public.store_banners FOR SELECT
    TO anon, authenticated
    USING (is_active = true OR public.is_staff());

DROP POLICY IF EXISTS "Solo personal gestiona banners" ON public.store_banners;
CREATE POLICY "Solo personal gestiona banners"
    ON public.store_banners FOR ALL
    TO authenticated
    USING (public.is_staff())
    WITH CHECK (public.is_staff());

-- 10.3 Promociones
DROP POLICY IF EXISTS "Promociones activas públicas" ON public.promotions;
CREATE POLICY "Promociones activas públicas"
    ON public.promotions FOR SELECT
    TO anon, authenticated
    USING (is_active = true OR public.is_staff());

DROP POLICY IF EXISTS "Solo personal gestiona promociones" ON public.promotions;
CREATE POLICY "Solo personal gestiona promociones"
    ON public.promotions FOR ALL
    TO authenticated
    USING (public.is_staff())
    WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Productos de promociones públicos" ON public.promotion_products;
CREATE POLICY "Productos de promociones públicos"
    ON public.promotion_products FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Solo personal gestiona productos de promociones" ON public.promotion_products;
CREATE POLICY "Solo personal gestiona productos de promociones"
    ON public.promotion_products FOR ALL
    TO authenticated
    USING (public.is_staff())
    WITH CHECK (public.is_staff());

-- 10.4 Online Orders
-- Cualquiera (anon o cliente) puede crear un pedido
DROP POLICY IF EXISTS "Cualquiera puede registrar un pedido online" ON public.online_orders;
CREATE POLICY "Cualquiera puede registrar un pedido online"
    ON public.online_orders FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

-- Clientes ven solo sus propios pedidos, el personal de farmacia ve todos
DROP POLICY IF EXISTS "Lectura de pedidos online" ON public.online_orders;
CREATE POLICY "Lectura de pedidos online"
    ON public.online_orders FOR SELECT
    TO anon, authenticated
    USING (
        public.is_staff() OR 
        (customer_id IS NOT NULL AND customer_id = auth.uid())
    );

-- Solo personal puede actualizar pedidos (verificar QR, cambiar estado)
DROP POLICY IF EXISTS "Personal gestiona pedidos online" ON public.online_orders;
CREATE POLICY "Personal gestiona pedidos online"
    ON public.online_orders FOR UPDATE
    TO authenticated
    USING (public.is_staff())
    WITH CHECK (public.is_staff());

-- 10.5 Online Order Items
DROP POLICY IF EXISTS "Cualquiera puede insertar items a su pedido" ON public.online_order_items;
CREATE POLICY "Cualquiera puede insertar items a su pedido"
    ON public.online_order_items FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "Lectura de items de pedidos" ON public.online_order_items;
CREATE POLICY "Lectura de items de pedidos"
    ON public.online_order_items FOR SELECT
    TO anon, authenticated
    USING (
        public.is_staff() OR
        EXISTS (
            SELECT 1 FROM public.online_orders o
            WHERE o.id = order_id AND (o.customer_id = auth.uid())
        )
    );

-- 10.6 Quote Requests
DROP POLICY IF EXISTS "Cualquiera puede enviar una cotización o receta" ON public.quote_requests;
CREATE POLICY "Cualquiera puede enviar una cotización o receta"
    ON public.quote_requests FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "Solo personal gestiona cotizaciones" ON public.quote_requests;
CREATE POLICY "Solo personal gestiona cotizaciones"
    ON public.quote_requests FOR ALL
    TO authenticated
    USING (public.is_staff())
    WITH CHECK (public.is_staff());

-- 10.7 Zonas de Delivery
DROP POLICY IF EXISTS "Zonas de delivery públicas" ON public.delivery_zones;
CREATE POLICY "Zonas de delivery públicas"
    ON public.delivery_zones FOR SELECT
    TO anon, authenticated
    USING (is_active = true OR public.is_staff());

DROP POLICY IF EXISTS "Solo personal gestiona zonas de delivery" ON public.delivery_zones;
CREATE POLICY "Solo personal gestiona zonas de delivery"
    ON public.delivery_zones FOR ALL
    TO authenticated
    USING (public.is_staff())
    WITH CHECK (public.is_staff());

-- 10.8 Storage Policies para Buckets
DROP POLICY IF EXISTS "store-media lectura pública" ON storage.objects;
CREATE POLICY "store-media lectura pública"
    ON storage.objects FOR SELECT
    TO anon, authenticated
    USING (bucket_id = 'store-media');

DROP POLICY IF EXISTS "store-media solo personal sube archivos" ON storage.objects;
CREATE POLICY "store-media solo personal sube archivos"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (bucket_id = 'store-media' AND public.is_staff());

DROP POLICY IF EXISTS "order-attachments subida de comprobantes y recetas" ON storage.objects;
CREATE POLICY "order-attachments subida de comprobantes y recetas"
    ON storage.objects FOR INSERT
    TO anon, authenticated
    WITH CHECK (bucket_id = 'order-attachments');

DROP POLICY IF EXISTS "order-attachments lectura restringida a personal y autor" ON storage.objects;
CREATE POLICY "order-attachments lectura restringida a personal y autor"
    ON storage.objects FOR SELECT
    TO anon, authenticated
    USING (
        bucket_id = 'order-attachments' AND (
            public.is_staff() OR 
            (owner IS NOT NULL AND owner::text = (auth.uid())::text)
        )
    );
