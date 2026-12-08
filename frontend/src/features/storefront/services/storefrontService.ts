import { supabase } from '@/lib/supabase';
import { optimizeImageToWebp } from '@/lib/imageOptimizer';
import type {
    PublicProduct,
    ProductImage,
    StoreBanner,
    DeliveryZone,
    DeliveryType,
    OnlineOrder,
    OrderStatus,
    PaymentMethod,
    PaymentStatus,
} from '../types/ecommerce.types';
import type { PromotionWithProductIds } from '../cart/cartCalculations';
import type { StorefrontCartItem } from '../cart/storefrontCartStore';

export interface PublicCategory {
    id: string;
    name: string;
    description?: string | null;
    icon?: string | null;
    image_url?: string | null;
}

export interface CatalogFilters {
    search?: string;
    categoryId?: string;
    onlyInStock?: boolean;
    onlyPriority?: boolean;
    limit?: number;
}

/**
 * Obtiene los banners activos dentro de su ventana de vigencia (starts_at / ends_at).
 */
export async function getPublicBanners(): Promise<StoreBanner[]> {
    const { data, error } = await supabase
        .from('store_banners')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

    if (error) {
        console.error('Error cargando banners públicos:', error.message);
        throw new Error(`Error al cargar banners: ${error.message}`);
    }

    const now = Date.now();
    return (data || [])
        .filter((b) => {
            if (b.starts_at && new Date(b.starts_at).getTime() > now) return false;
            if (b.ends_at && new Date(b.ends_at).getTime() < now) return false;
            return true;
        })
        .map((b) => ({
            id: b.id,
            title: b.title,
            subtitle: b.subtitle,
            image_url: b.image_url,
            link_url: b.link_url,
            is_active: Boolean(b.is_active),
            sort_order: b.sort_order ?? 0,
            starts_at: b.starts_at,
            ends_at: b.ends_at,
            created_at: b.created_at || '',
        }));
}

/**
 * Obtiene las categorías activas visibles para el público.
 */
export async function getPublicCategories(): Promise<PublicCategory[]> {
    const { data, error } = await supabase
        .from('categories')
        .select('id, name, description, icon, image_url, is_active')
        .or('is_active.is.null,is_active.eq.true')
        .order('name', { ascending: true });

    if (error) {
        console.error('Error cargando categorías públicas:', error.message);
        throw new Error(`Error al cargar categorías: ${error.message}`);
    }

    return (data || []).map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        icon: c.icon,
        image_url: c.image_url,
    }));
}

/**
 * Adjunta las imágenes de `product_images` a una lista de `public_products`
 * evitando duplicados de tarjetas en la vista SQL.
 */
async function attachImagesToPublicProducts(
    rows: any[]
): Promise<PublicProduct[]> {
    if (!rows.length) return [];

    const productIds = rows.map((r) => r.id).filter(Boolean) as string[];
    const imagesByProduct = new Map<string, ProductImage[]>();

    if (productIds.length > 0) {
        const { data: imgs, error: imgError } = await supabase
            .from('product_images')
            .select('*')
            .in('product_id', productIds)
            .order('is_primary', { ascending: false })
            .order('sort_order', { ascending: true });

        if (!imgError && imgs) {
            for (const img of imgs) {
                const list = imagesByProduct.get(img.product_id) || [];
                list.push({
                    id: img.id,
                    product_id: img.product_id,
                    image_url: img.image_url,
                    is_primary: Boolean(img.is_primary),
                    sort_order: img.sort_order ?? 0,
                    created_at: img.created_at || '',
                });
                imagesByProduct.set(img.product_id, list);
            }
        }
    }

    return rows.map((r) => ({
        id: r.id,
        sku: r.sku ?? null,
        name: r.name || '',
        description: r.description ?? null,
        price_cents: r.price_cents ?? 0,
        box_price_cents: r.box_price_cents ?? null,
        stock: r.stock ?? 0,
        expiration_date: r.expiration_date ?? null,
        active_substance: r.active_substance ?? null,
        pharmaceutical_form: r.pharmaceutical_form ?? null,
        is_priority: r.is_priority ?? false,
        requires_prescription: r.requires_prescription ?? false,
        category_id: r.category_id ?? null,
        category_name: r.category_name ?? null,
        category_icon: r.category_icon ?? null,
        created_at: r.created_at ?? null,
        images: imagesByProduct.get(r.id) || [],
    }));
}

/**
 * Consulta exclusivamente la vista pública segura `public_products`
 * (sin cost_cents ni supplier_id) con filtros por nombre, principio activo o categoría.
 */
export async function getPublicProducts(
    filters: CatalogFilters = {}
): Promise<PublicProduct[]> {
    let query = supabase
        .from('public_products')
        .select('*')
        .order('is_priority', { ascending: false })
        .order('name', { ascending: true });

    if (filters.categoryId) {
        query = query.eq('category_id', filters.categoryId);
    }

    if (filters.onlyInStock) {
        query = query.gt('stock', 0);
    }

    if (filters.onlyPriority) {
        query = query.eq('is_priority', true);
    }

    const term = filters.search?.trim();
    if (term) {
        // Búsqueda predictiva por nombre comercial, principio activo o descripción
        const safeTerm = term.replace(/[,%()]/g, ' ').trim();
        if (safeTerm) {
            query = query.or(
                `name.ilike.%${safeTerm}%,active_substance.ilike.%${safeTerm}%,description.ilike.%${safeTerm}%`
            );
        }
    }

    if (filters.limit && filters.limit > 0) {
        query = query.limit(filters.limit);
    }

    const { data, error } = await query;
    if (error) {
        console.error('Error cargando catálogo público:', error.message);
        throw new Error(`Error al cargar productos: ${error.message}`);
    }

    return attachImagesToPublicProducts(data || []);
}

/**
 * Búsqueda predictiva rápida para el autocompletado de la cabecera comercial.
 */
export async function searchPredictiveProducts(
    term: string,
    limit: number = 6
): Promise<PublicProduct[]> {
    const clean = term.trim();
    if (clean.length < 2) return [];
    return getPublicProducts({ search: clean, limit });
}

// ==============================================================================
// ZONAS DE DELIVERY, CUPONES, QR DE FARMACIA Y CHECKOUT PÚBLICO
// ==============================================================================

/**
 * Obtiene las zonas de delivery activas en La Paz ordenadas por sort_order.
 */
export async function getPublicDeliveryZones(): Promise<DeliveryZone[]> {
    const { data, error } = await supabase
        .from('delivery_zones')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

    if (error) {
        console.error('Error cargando zonas de delivery:', error.message);
        throw new Error(`Error al cargar zonas de delivery: ${error.message}`);
    }

    return (data || []).map((z) => ({
        id: z.id,
        name: z.name,
        fee_cents: z.fee_cents,
        min_free_delivery_cents: z.min_free_delivery_cents ?? 0,
        estimated_minutes: z.estimated_minutes ?? 45,
        is_active: Boolean(z.is_active),
        sort_order: z.sort_order ?? 0,
        created_at: z.created_at || '',
    }));
}

/**
 * Valida un código de cupón promocional contra `promotions` (activo, vigencia y compra mínima).
 */
export async function validatePromoCoupon(
    rawCode: string,
    subtotalCents: number,
    cartProductIds: string[]
): Promise<{ valid: true; promotion: PromotionWithProductIds } | { valid: false; error: string }> {
    const code = rawCode.trim().toUpperCase();
    if (!code) {
        return { valid: false, error: 'Ingresa un código de cupón.' };
    }

    const { data, error } = await supabase
        .from('promotions')
        .select(`
            *,
            promotion_products (
                product_id
            )
        `)
        .eq('is_active', true)
        .eq('coupon_code', code)
        .maybeSingle();

    if (error) {
        return { valid: false, error: 'No se pudo validar el cupón en este momento.' };
    }

    if (!data) {
        return { valid: false, error: `El cupón "${code}" no existe o no está activo.` };
    }

    const now = Date.now();
    if (data.starts_at && new Date(data.starts_at).getTime() > now) {
        return { valid: false, error: 'Este cupón aún no ha iniciado su vigencia.' };
    }
    if (data.ends_at && new Date(data.ends_at).getTime() < now) {
        return { valid: false, error: 'Este cupón ha expirado.' };
    }

    const minPurchase = data.min_purchase_cents ?? 0;
    if (subtotalCents < minPurchase) {
        return {
            valid: false,
            error: `Este cupón requiere una compra mínima de Bs ${(minPurchase / 100).toFixed(2)}.`,
        };
    }

    const appliedProductIds = ((data as any).promotion_products || []).map(
        (pp: any) => pp.product_id as string
    );

    if (appliedProductIds.length > 0) {
        const hasMatch = cartProductIds.some((id) => appliedProductIds.includes(id));
        if (!hasMatch) {
            return {
                valid: false,
                error: 'Este cupón aplica únicamente a productos específicos que no están en tu carrito.',
            };
        }
    }

    const promotion: PromotionWithProductIds = {
        id: data.id,
        title: data.title,
        description: data.description,
        coupon_code: data.coupon_code,
        min_purchase_cents: minPurchase,
        discount_type: data.discount_type as 'percentage' | 'fixed',
        discount_value: data.discount_value,
        is_active: Boolean(data.is_active),
        starts_at: data.starts_at || '',
        ends_at: data.ends_at,
        created_at: data.created_at || '',
        applied_product_ids: appliedProductIds,
    };

    return { valid: true, promotion };
}

/**
 * Obtiene las promociones automáticas activas (sin coupon_code) dentro de su ventana de vigencia.
 */
export async function getActiveAutomaticPromotions(): Promise<PromotionWithProductIds[]> {
    const { data, error } = await supabase
        .from('promotions')
        .select(`
            *,
            promotion_products (
                product_id
            )
        `)
        .eq('is_active', true)
        .is('coupon_code', null)
        .order('created_at', { ascending: false });

    if (error) {
        console.error('Error cargando promociones automáticas:', error.message);
        return [];
    }

    const now = Date.now();
    return (data || [])
        .filter((row: any) => {
            if (row.starts_at && new Date(row.starts_at).getTime() > now) return false;
            if (row.ends_at && new Date(row.ends_at).getTime() < now) return false;
            return true;
        })
        .map((row: any) => ({
            id: row.id,
            title: row.title,
            description: row.description,
            coupon_code: row.coupon_code,
            min_purchase_cents: row.min_purchase_cents ?? 0,
            discount_type: row.discount_type as 'percentage' | 'fixed',
            discount_value: row.discount_value,
            is_active: Boolean(row.is_active),
            starts_at: row.starts_at || '',
            ends_at: row.ends_at,
            created_at: row.created_at || '',
            applied_product_ids: (row.promotion_products || []).map(
                (pp: any) => pp.product_id as string
            ),
        }));
}

export interface PublicStoreSettings {
    business_name: string;
    address: string | null;
    phone: string | null;
    payment_qr_url: string | null;
}

/**
 * Obtiene los datos públicos de la farmacia incluyendo la URL oficial del QR bancario.
 */
export async function getPublicStoreSettings(): Promise<PublicStoreSettings | null> {
    const { data, error } = await supabase
        .from('store_settings')
        .select('business_name, address, phone, payment_qr_url')
        .limit(1)
        .maybeSingle();

    if (error) {
        console.error('Error cargando configuración pública:', error.message);
        return null;
    }

    return data;
}

export interface SubmitOnlineOrderPayload {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    deliveryType: DeliveryType;
    deliveryAddress?: string;
    deliveryNotes?: string;
    clientNit?: string;
    clientBusinessName?: string;
    subtotalCents: number;
    discountCents: number;
    deliveryFeeCents: number;
    totalCents: number;
    items: StorefrontCartItem[];
    receiptFile: File;
}

/**
 * Flujo completo de Checkout QR:
 * 1. Sube captura de pago al bucket privado `order-attachments`.
 * 2. Inserta cabecera en `online_orders` con status `pending_verification`.
 * 3. Inserta renglones en `online_order_items`.
 */
export async function submitOnlineOrder(
    payload: SubmitOnlineOrderPayload
): Promise<{ orderId: string; orderNumber: string }> {
    if (!payload.items.length) {
        throw new Error('Tu carrito está vacío.');
    }
    if (!payload.receiptFile) {
        throw new Error('Debes adjuntar el comprobante de pago QR.');
    }

    const orderId = crypto.randomUUID();
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const timePart = Date.now().toString().slice(-5);
    const orderNumber = `WEB-${timePart}-${randomSuffix}`;

    // 1. Optimizar comprobante a WebP (máx 1200px, calidad 0.78) y subir a order-attachments
    const optimizedReceipt = await optimizeImageToWebp(payload.receiptFile, 'document');
    const ext = optimizedReceipt.name.split('.').pop()?.toLowerCase() || 'webp';
    const receiptPath = `receipts/${orderId}-${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
        .from('order-attachments')
        .upload(receiptPath, optimizedReceipt, {
            cacheControl: '3600',
            contentType: optimizedReceipt.type || 'image/webp',
            upsert: false,
        });

    if (uploadError) {
        throw new Error(`Error al subir el comprobante de pago: ${uploadError.message}`);
    }

    // 2. Insertar cabecera en online_orders (sin .select() para respetar RLS de anon)
    const { error: orderError } = await supabase.from('online_orders').insert({
        id: orderId,
        order_number: orderNumber,
        customer_id: payload.customerId || null,
        customer_name: payload.customerName.trim(),
        customer_phone: payload.customerPhone.trim(),
        customer_email: payload.customerEmail?.trim() || null,
        delivery_type: payload.deliveryType,
        delivery_address:
            payload.deliveryType === 'delivery' ? payload.deliveryAddress?.trim() || null : null,
        delivery_notes:
            payload.deliveryType === 'delivery' ? payload.deliveryNotes?.trim() || null : null,
        delivery_fee_cents: payload.deliveryFeeCents,
        subtotal_cents: payload.subtotalCents,
        discount_cents: payload.discountCents,
        total_cents: payload.totalCents,
        payment_method: 'qr',
        payment_receipt_url: receiptPath,
        payment_status: 'under_review',
        status: 'pending_verification',
        client_nit: payload.clientNit?.trim() || '0',
        client_business_name: payload.clientBusinessName?.trim() || 'Sin Nombre',
    });

    if (orderError) {
        throw new Error(`Error al registrar el pedido: ${orderError.message}`);
    }

    // 3. Insertar ítems en online_order_items
    const orderItems = payload.items.map((item) => ({
        order_id: orderId,
        product_id: item.productId,
        quantity: item.quantity,
        unit_price_cents: item.priceCents,
        subtotal_cents: item.priceCents * item.quantity,
    }));

    const { error: itemsError } = await supabase
        .from('online_order_items')
        .insert(orderItems);

    if (itemsError) {
        throw new Error(`Error al registrar los productos del pedido: ${itemsError.message}`);
    }

    return { orderId, orderNumber };
}

/**
 * Obtiene el historial de pedidos del cliente autenticado (/tienda/mis-pedidos).
 */
export async function getMyOnlineOrders(customerId: string): Promise<OnlineOrder[]> {
    if (!customerId) return [];

    const { data, error } = await supabase
        .from('online_orders')
        .select(`
            *,
            online_order_items (
                id,
                order_id,
                product_id,
                quantity,
                unit_price_cents,
                subtotal_cents,
                products (
                    name,
                    sku
                )
            )
        `)
        .eq('customer_id', customerId)
        .order('created_at', { ascending: false });

    if (error) {
        console.error('Error cargando mis pedidos:', error.message);
        throw new Error(`No se pudieron cargar tus pedidos: ${error.message}`);
    }

    return (data || []).map((row: any) => ({
        id: row.id,
        order_number: row.order_number || row.id.slice(0, 8),
        customer_id: row.customer_id,
        customer_name: row.customer_name,
        customer_phone: row.customer_phone,
        customer_email: row.customer_email,
        delivery_type: row.delivery_type as DeliveryType,
        delivery_address: row.delivery_address,
        delivery_notes: row.delivery_notes,
        delivery_fee_cents: row.delivery_fee_cents,
        subtotal_cents: row.subtotal_cents,
        discount_cents: row.discount_cents,
        total_cents: row.total_cents,
        payment_method: row.payment_method as PaymentMethod,
        payment_receipt_url: row.payment_receipt_url,
        payment_status: row.payment_status as PaymentStatus,
        status: row.status as OrderStatus,
        client_nit: row.client_nit || '0',
        client_business_name: row.client_business_name || 'Sin Nombre',
        rejection_reason: row.rejection_reason,
        created_at: row.created_at || '',
        updated_at: row.updated_at || '',
        items: (row.online_order_items || []).map((it: any) => ({
            id: it.id,
            order_id: it.order_id,
            product_id: it.product_id,
            quantity: it.quantity,
            unit_price_cents: it.unit_price_cents,
            subtotal_cents: it.subtotal_cents,
            product_name: it.products?.name || 'Medicamento',
            sku: it.products?.sku || undefined,
        })),
    }));
}

export interface SubmitQuoteRequestPayload {
    customerName: string;
    customerPhone: string;
    notes?: string;
    prescriptionFile?: File | null;
}

/**
 * Envía una solicitud pública de cotización de receta médica (`quote_requests`).
 * Si adjunta fotografía, la sube al bucket privado `order-attachments`.
 */
export async function submitQuoteRequest(
    payload: SubmitQuoteRequestPayload
): Promise<{ success: boolean }> {
    if (!payload.customerName.trim() || !payload.customerPhone.trim()) {
        throw new Error('Nombre y celular de WhatsApp son obligatorios.');
    }
    if (!payload.prescriptionFile && !payload.notes?.trim()) {
        throw new Error('Adjunta una foto de tu receta o detalla los medicamentos que necesitas.');
    }

    let prescriptionPath: string | null = null;
    if (payload.prescriptionFile) {
        const optimizedPrescription = await optimizeImageToWebp(payload.prescriptionFile, 'document');
        const ext = optimizedPrescription.name.split('.').pop()?.toLowerCase() || 'webp';
        const filePath = `prescriptions/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

        const { error: uploadError } = await supabase.storage
            .from('order-attachments')
            .upload(filePath, optimizedPrescription, {
                cacheControl: '3600',
                contentType: optimizedPrescription.type || 'image/webp',
                upsert: false,
            });

        if (uploadError) {
            throw new Error(`Error al subir la fotografía de la receta: ${uploadError.message}`);
        }
        prescriptionPath = filePath;
    }

    const { error: insertError } = await supabase.from('quote_requests').insert({
        customer_name: payload.customerName.trim(),
        customer_phone: payload.customerPhone.trim(),
        prescription_image_url: prescriptionPath,
        notes: payload.notes?.trim() || null,
        status: 'pending',
    });

    if (insertError) {
        throw new Error(`Error al registrar la solicitud de cotización: ${insertError.message}`);
    }

    return { success: true };
}
