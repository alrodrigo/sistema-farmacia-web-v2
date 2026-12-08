import { supabase } from '@/lib/supabase';
import { optimizeImageToWebp } from '@/lib/imageOptimizer';
import type {
    OnlineOrder,
    OrderStatus,
    StoreBanner,
    Promotion,
    DeliveryZone,
    QuoteRequest,
    ProductImage,
} from '@/features/storefront/types/ecommerce.types';

// ==============================================================================
// HELPERS DE ALMACENAMIENTO (SUPABASE STORAGE)
// ==============================================================================

/**
 * Extrae la ruta relativa interna de un archivo dentro de un bucket
 * a partir de una URL completa o ruta relativa.
 */
export function extractStoragePath(urlOrPath: string, bucketName: string): string {
    if (!urlOrPath) return '';
    if (!urlOrPath.startsWith('http://') && !urlOrPath.startsWith('https://')) {
        return urlOrPath;
    }
    const marker = `/${bucketName}/`;
    const idx = urlOrPath.indexOf(marker);
    if (idx !== -1) {
        return urlOrPath.substring(idx + marker.length).split('?')[0];
    }
    return urlOrPath;
}

/**
 * Obtiene una URL firmada temporal para visualizar archivos en buckets privados
 * (como comprobantes de transferencias o recetas médicas en 'order-attachments').
 */
export async function getReceiptSignedUrl(
    pathOrUrl: string,
    expiresInSeconds: number = 3600
): Promise<string | null> {
    if (!pathOrUrl) return null;
    const path = extractStoragePath(pathOrUrl, 'order-attachments');
    if (!path) return null;

    const { data, error } = await supabase.storage
        .from('order-attachments')
        .createSignedUrl(path, expiresInSeconds);

    if (error) {
        console.error('Error generando URL firmada para comprobante:', error.message);
        return null;
    }

    return data.signedUrl;
}

// ==============================================================================
// 1. BANDEJA DE PEDIDOS ONLINE (ONLINE ORDERS)
// ==============================================================================

export interface OnlineOrdersFilter {
    status?: OrderStatus | 'all';
    paymentStatus?: string;
    dateFrom?: string; // YYYY-MM-DD
    dateTo?: string;   // YYYY-MM-DD
    searchTerm?: string;
}

/**
 * Consulta la lista de pedidos web con sus ítems asociados y datos de medicamentos.
 */
export async function getOnlineOrders(filters?: OnlineOrdersFilter): Promise<OnlineOrder[]> {
    let query = supabase
        .from('online_orders')
        .select(`
            *,
            items:online_order_items (
                id,
                order_id,
                product_id,
                quantity,
                unit_price_cents,
                subtotal_cents,
                product:products (
                    id,
                    name,
                    sku,
                    stock
                )
            )
        `)
        .order('created_at', { ascending: false });

    if (filters?.status && filters.status !== 'all') {
        query = query.eq('status', filters.status);
    }

    if (filters?.paymentStatus && filters.paymentStatus !== 'all') {
        query = query.eq('payment_status', filters.paymentStatus);
    }

    if (filters?.dateFrom) {
        query = query.gte('created_at', `${filters.dateFrom}T00:00:00.000Z`);
    }

    if (filters?.dateTo) {
        query = query.lte('created_at', `${filters.dateTo}T23:59:59.999Z`);
    }

    const { data, error } = await query;

    if (error) {
        console.error('Error obteniendo pedidos online:', error.message);
        throw new Error(`Error al cargar pedidos: ${error.message}`);
    }

    // Normalizar la respuesta para aplanar el nombre del producto en items
    const orders: OnlineOrder[] = (data || []).map((row: any) => ({
        ...row,
        items: (row.items || []).map((it: any) => ({
            id: it.id,
            order_id: it.order_id,
            product_id: it.product_id,
            quantity: it.quantity,
            unit_price_cents: it.unit_price_cents,
            subtotal_cents: it.subtotal_cents,
            product_name: it.product?.name || 'Medicamento',
            current_stock: it.product?.stock,
            sku: it.product?.sku || undefined,
        })),
    }));

    // Búsqueda en memoria por número de orden o nombre de cliente
    if (filters?.searchTerm && filters.searchTerm.trim() !== '') {
        const term = filters.searchTerm.toLowerCase().trim();
        return orders.filter(
            (o) =>
                o.order_number?.toLowerCase().includes(term) ||
                o.customer_name?.toLowerCase().includes(term) ||
                o.customer_phone?.includes(term)
        );
    }

    return orders;
}

export class StoreAdminError extends Error {
    code: 'OUT_OF_STOCK' | 'ORDER_ALREADY_PROCESSED' | 'GENERAL_ERROR';
    rawMessage: string;

    constructor(
        code: 'OUT_OF_STOCK' | 'ORDER_ALREADY_PROCESSED' | 'GENERAL_ERROR',
        message: string,
        rawMessage: string = ''
    ) {
        super(message);
        this.name = 'StoreAdminError';
        this.code = code;
        this.rawMessage = rawMessage;
    }
}

/**
 * Aprueba un pedido web ejecutando la función atómica confirm_online_order.
 * Valida stock real en mostrador, descuenta con algoritmo FEFO y genera la venta oficial.
 * Atrapa errores de stock y lanza StoreAdminError con código OUT_OF_STOCK normalizado.
 */
export async function approveOnlineOrder(
    orderId: string,
    userId: string,
    cashShiftId?: string | null
): Promise<{ success: boolean; data: any }> {
    const payload: {
        p_order_id: string;
        p_user_id: string;
        p_cash_shift_id?: string;
    } = {
        p_order_id: orderId,
        p_user_id: userId,
    };

    if (cashShiftId) {
        payload.p_cash_shift_id = cashShiftId;
    }

    const { data, error } = await supabase.rpc('confirm_online_order', payload);

    if (error) {
        console.error('Error aprobando pedido online:', error);
        const msg = error.message || '';
        const lowerMsg = msg.toLowerCase();

        // Normalizar error de falta de existencias (lógica FEFO en PostgreSQL)
        if (
            lowerMsg.includes('stock insuficiente') ||
            lowerMsg.includes('insufficient stock') ||
            lowerMsg.includes('disponible:')
        ) {
            throw new StoreAdminError(
                'OUT_OF_STOCK',
                'Stock insuficiente en inventario para completar este pedido.',
                msg
            );
        }

        // Si la orden ya fue procesada previamente
        if (lowerMsg.includes('ya fue confirmado') || lowerMsg.includes('ya fue cancelado')) {
            throw new StoreAdminError('ORDER_ALREADY_PROCESSED', msg, msg);
        }

        throw new StoreAdminError('GENERAL_ERROR', msg || 'Error al aprobar el pedido online.', msg);
    }

    return { success: true, data };
}

/**
 * Rechaza un pedido online guardando el motivo obligatorio sin alterar inventario.
 */
export async function rejectOnlineOrder(
    orderId: string,
    userId: string,
    reason: string
): Promise<{ success: boolean; data: any }> {
    const cleanReason = reason?.trim();
    if (!cleanReason || cleanReason.length < 3) {
        throw new Error('Debe proporcionar un motivo de rechazo claro (mínimo 3 caracteres).');
    }

    const { data, error } = await supabase
        .from('online_orders')
        .update({
            status: 'cancelled',
            payment_status: 'rejected',
            rejection_reason: cleanReason,
            verified_by: userId,
            verified_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        })
        .eq('id', orderId)
        .select()
        .single();

    if (error) {
        console.error('Error rechazando pedido online:', error.message);
        throw new Error(`Error al rechazar pedido: ${error.message}`);
    }

    return { success: true, data };
}

/**
 * Marca un pedido confirmado como entregado/despachado (solo UPDATE de estado;
 * el stock FEFO ya fue descontado al aprobar).
 */
export async function markOnlineOrderDelivered(orderId: string): Promise<{ success: boolean }> {
    const { error } = await supabase
        .from('online_orders')
        .update({
            status: 'delivered',
            updated_at: new Date().toISOString(),
        })
        .eq('id', orderId)
        .eq('status', 'confirmed');

    if (error) {
        console.error('Error marcando pedido como entregado:', error.message);
        throw new Error(`Error al marcar como entregado: ${error.message}`);
    }

    return { success: true };
}

/**
 * Anula/devuelve un pedido web confirmado llamando a la RPC atómica `cancel_online_order`,
 * la cual revierte la venta (cancel_sale) y el inventario FEFO en una sola transacción.
 */
export async function cancelOnlineOrder(
    orderId: string,
    userId: string,
    reason: string
): Promise<{ success: boolean; data: any }> {
    const cleanReason = reason?.trim();
    if (!cleanReason || cleanReason.length < 3) {
        throw new Error('Debe proporcionar un motivo de anulación claro (mínimo 3 caracteres).');
    }

    const { data, error } = await supabase.rpc('cancel_online_order', {
        p_order_id: orderId,
        p_user_id: userId,
        p_reason: cleanReason,
    });

    if (error) {
        console.error('Error anulando pedido online:', error.message);
        throw new Error(error.message || 'Error al anular el pedido online.');
    }

    return { success: true, data };
}

// ==============================================================================
// 2. BANNERS PROMOCIONALES (STORE BANNERS)
// ==============================================================================

export async function getBanners(includeInactive: boolean = true): Promise<StoreBanner[]> {
    let query = supabase.from('store_banners').select('*').order('sort_order', { ascending: true });

    if (!includeInactive) {
        query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (error) throw new Error(`Error obteniendo banners: ${error.message}`);
    return data || [];
}

export async function createBanner(
    banner: Omit<StoreBanner, 'id' | 'created_at'>
): Promise<StoreBanner> {
    const { data, error } = await supabase
        .from('store_banners')
        .insert({
            title: banner.title,
            subtitle: banner.subtitle || null,
            image_url: banner.image_url,
            link_url: banner.link_url || null,
            is_active: banner.is_active ?? true,
            sort_order: banner.sort_order ?? 0,
            starts_at: banner.starts_at || null,
            ends_at: banner.ends_at || null,
        })
        .select()
        .single();

    if (error) throw new Error(`Error creando banner: ${error.message}`);
    return data;
}

export async function updateBanner(
    id: string,
    updates: Partial<Omit<StoreBanner, 'id' | 'created_at'>>
): Promise<StoreBanner> {
    const { data, error } = await supabase
        .from('store_banners')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

    if (error) throw new Error(`Error actualizando banner: ${error.message}`);
    return data;
}

export async function deleteBanner(id: string, imageUrl?: string): Promise<boolean> {
    const { error } = await supabase.from('store_banners').delete().eq('id', id);
    if (error) throw new Error(`Error eliminando banner: ${error.message}`);

    // Si tiene imagen en store-media, eliminar archivo
    if (imageUrl) {
        const path = extractStoragePath(imageUrl, 'store-media');
        if (path) {
            await supabase.storage.from('store-media').remove([path]);
        }
    }

    return true;
}

export async function uploadBannerImage(file: File): Promise<string> {
    const optimizedFile = await optimizeImageToWebp(file, 'banner');
    const ext = optimizedFile.name.split('.').pop()?.toLowerCase() || 'webp';
    const filePath = `banners/banner-${Date.now()}-${Math.random().toString(36).substring(2, 7)}.${ext}`;

    const { error } = await supabase.storage.from('store-media').upload(filePath, optimizedFile, {
        cacheControl: '3600',
        contentType: optimizedFile.type || 'image/webp',
        upsert: false,
    });

    if (error) throw new Error(`Error al subir imagen de banner: ${error.message}`);

    const { data } = supabase.storage.from('store-media').getPublicUrl(filePath);
    return data.publicUrl;
}

// ==============================================================================
// 3. OFERTAS Y CUPONES (PROMOTIONS + PROMOTION_PRODUCTS)
// ==============================================================================

export interface PromotionWithProducts extends Promotion {
    applied_product_ids?: string[];
}

export async function getPromotions(includeInactive: boolean = true): Promise<PromotionWithProducts[]> {
    let query = supabase
        .from('promotions')
        .select(`
            *,
            promotion_products (
                product_id
            )
        `)
        .order('created_at', { ascending: false });

    if (!includeInactive) {
        query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (error) throw new Error(`Error obteniendo promociones: ${error.message}`);

    return (data || []).map((row: any) => ({
        ...row,
        applied_product_ids: (row.promotion_products || []).map((p: any) => p.product_id),
    }));
}

export async function createPromotion(
    promo: Omit<Promotion, 'id' | 'created_at'>,
    productIds: string[] = []
): Promise<Promotion> {
    const { data: newPromo, error: promoError } = await supabase
        .from('promotions')
        .insert({
            title: promo.title,
            description: promo.description || null,
            coupon_code: promo.coupon_code?.trim().toUpperCase() || null,
            min_purchase_cents: promo.min_purchase_cents || 0,
            discount_type: promo.discount_type,
            discount_value: promo.discount_value,
            is_active: promo.is_active ?? true,
            starts_at: promo.starts_at || new Date().toISOString(),
            ends_at: promo.ends_at || null,
        })
        .select()
        .single();

    if (promoError) throw new Error(`Error creando promoción: ${promoError.message}`);

    // Asociar productos seleccionados
    if (productIds.length > 0) {
        const relations = productIds.map((pId) => ({
            promotion_id: newPromo.id,
            product_id: pId,
        }));
        const { error: relError } = await supabase.from('promotion_products').insert(relations);
        if (relError) {
            throw new Error(`Promoción creada pero falló al vincular productos: ${relError.message}`);
        }
    }

    return newPromo;
}

export async function updatePromotion(
    id: string,
    updates: Partial<Omit<Promotion, 'id' | 'created_at'>>,
    productIds?: string[]
): Promise<Promotion> {
    const payload: any = { ...updates };
    if (payload.coupon_code) {
        payload.coupon_code = payload.coupon_code.trim().toUpperCase();
    }

    const { data, error } = await supabase
        .from('promotions')
        .update(payload)
        .eq('id', id)
        .select()
        .single();

    if (error) throw new Error(`Error actualizando promoción: ${error.message}`);

    // Si se especificó lista de productos, resincronizar
    if (productIds !== undefined) {
        const { error: delError } = await supabase
            .from('promotion_products')
            .delete()
            .eq('promotion_id', id);
        if (delError) {
            throw new Error(`Error limpiando productos de la promoción: ${delError.message}`);
        }
        if (productIds.length > 0) {
            const relations = productIds.map((pId) => ({
                promotion_id: id,
                product_id: pId,
            }));
            const { error: insError } = await supabase.from('promotion_products').insert(relations);
            if (insError) {
                throw new Error(`Error asociando productos a la promoción: ${insError.message}`);
            }
        }
    }

    return data;
}

export async function deletePromotion(id: string): Promise<boolean> {
    const { error } = await supabase.from('promotions').delete().eq('id', id);
    if (error) throw new Error(`Error eliminando promoción: ${error.message}`);
    return true;
}

// ==============================================================================
// 4. ZONAS DE COBERTURA Y DELIVERY EN LA PAZ (DELIVERY_ZONES)
// ==============================================================================

export async function getDeliveryZones(includeInactive: boolean = true): Promise<DeliveryZone[]> {
    let query = supabase.from('delivery_zones').select('*').order('sort_order', { ascending: true });

    if (!includeInactive) {
        query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (error) throw new Error(`Error obteniendo zonas de delivery: ${error.message}`);
    return data || [];
}

export async function createDeliveryZone(
    zone: Omit<DeliveryZone, 'id' | 'created_at'>
): Promise<DeliveryZone> {
    const { data, error } = await supabase
        .from('delivery_zones')
        .insert({
            name: zone.name,
            fee_cents: zone.fee_cents,
            min_free_delivery_cents: zone.min_free_delivery_cents || 15000,
            estimated_minutes: zone.estimated_minutes || 45,
            is_active: zone.is_active ?? true,
            sort_order: zone.sort_order ?? 0,
        })
        .select()
        .single();

    if (error) throw new Error(`Error creando zona de delivery: ${error.message}`);
    return data;
}

export async function updateDeliveryZone(
    id: string,
    updates: Partial<Omit<DeliveryZone, 'id' | 'created_at'>>
): Promise<DeliveryZone> {
    const { data, error } = await supabase
        .from('delivery_zones')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

    if (error) throw new Error(`Error actualizando zona de delivery: ${error.message}`);
    return data;
}

export async function deleteDeliveryZone(id: string): Promise<boolean> {
    const { error } = await supabase.from('delivery_zones').delete().eq('id', id);
    if (error) throw new Error(`Error eliminando zona de delivery: ${error.message}`);
    return true;
}

// ==============================================================================
// 5. BANDEJA DE COTIZACIONES DE RECETAS (QUOTE_REQUESTS)
// ==============================================================================

export async function getQuoteRequests(status?: string): Promise<QuoteRequest[]> {
    let query = supabase.from('quote_requests').select('*').order('created_at', { ascending: false });

    if (status && status !== 'all') {
        query = query.eq('status', status);
    }

    const { data, error } = await query;
    if (error) throw new Error(`Error obteniendo cotizaciones: ${error.message}`);
    return data || [];
}

export async function updateQuoteRequestStatus(
    id: string,
    updates: {
        status: 'pending' | 'quoted' | 'contacted' | 'dismissed';
        quoted_total_cents?: number;
        admin_notes?: string;
        attended_by?: string;
    }
): Promise<QuoteRequest> {
    const { data, error } = await supabase
        .from('quote_requests')
        .update({
            status: updates.status,
            quoted_total_cents: updates.quoted_total_cents ?? 0,
            admin_notes: updates.admin_notes || null,
            attended_by: updates.attended_by || null,
            attended_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

    if (error) throw new Error(`Error actualizando solicitud de cotización: ${error.message}`);
    return data;
}

// ==============================================================================
// 6. ACTUALIZACIÓN DEL CÓDIGO QR BANCARIO DE LA FARMACIA (STORE_SETTINGS)
// ==============================================================================

/**
 * Sube una nueva imagen del código QR bancario a 'store-media',
 * actualiza la URL en store_settings y purga la imagen anterior si existía.
 */
export async function uploadPaymentQr(
    file: File,
    previousQrUrl?: string | null
): Promise<{ success: boolean; publicUrl: string }> {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
    const filePath = `qr-bancario/qr-oficial-${Date.now()}.${ext}`;

    // 1. Subir nuevo archivo a store-media
    const { error: uploadError } = await supabase.storage
        .from('store-media')
        .upload(filePath, file, {
            cacheControl: '3600',
            upsert: true,
        });

    if (uploadError) {
        throw new Error(`Error al subir imagen del código QR: ${uploadError.message}`);
    }

    // 2. Obtener la nueva URL pública
    const { data: urlData } = supabase.storage.from('store-media').getPublicUrl(filePath);
    const newPublicUrl = urlData.publicUrl;

    // 3. Actualizar la fila en store_settings
    // Buscamos la fila única de configuración de la tienda
    const { data: existingSettings } = await supabase
        .from('store_settings')
        .select('id')
        .limit(1)
        .maybeSingle();

    if (existingSettings?.id) {
        const { error: updateError } = await supabase
            .from('store_settings')
            .update({
                payment_qr_url: newPublicUrl,
                updated_at: new Date().toISOString(),
            })
            .eq('id', existingSettings.id);

        if (updateError) {
            throw new Error(`Error al vincular el QR en configuración: ${updateError.message}`);
        }
    } else {
        // Si no existiera la fila, crearla
        const { error: insertError } = await supabase.from('store_settings').insert({
            business_name: 'Farmacia PharmaCore',
            payment_qr_url: newPublicUrl,
        });
        if (insertError) {
            throw new Error(`Error al inicializar configuración con QR: ${insertError.message}`);
        }
    }

    // 4. Si había un QR anterior en store-media, eliminarlo para no dejar basura
    if (previousQrUrl) {
        const oldPath = extractStoragePath(previousQrUrl, 'store-media');
        if (oldPath && oldPath !== filePath) {
            await supabase.storage.from('store-media').remove([oldPath]);
        }
    }

    return { success: true, publicUrl: newPublicUrl };
}

// ==============================================================================
// 7. GALERÍA DE FOTOS DE PRODUCTOS (PRODUCT_IMAGES EN STORE-MEDIA)
// ==============================================================================

/**
 * Obtiene todas las imágenes asociadas a un producto, ordenadas por principal y fecha.
 */
export async function getProductImages(productId: string): Promise<ProductImage[]> {
    if (!productId) return [];
    const { data, error } = await supabase
        .from('product_images')
        .select('*')
        .eq('product_id', productId)
        .order('is_primary', { ascending: false })
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });

    if (error) {
        console.error('Error cargando imágenes del producto:', error.message);
        throw new Error(`Error al obtener imágenes: ${error.message}`);
    }

    return (data || []).map((img) => ({
        id: img.id,
        product_id: img.product_id,
        image_url: img.image_url,
        is_primary: Boolean(img.is_primary),
        sort_order: img.sort_order ?? 0,
        created_at: img.created_at || '',
    }));
}

/**
 * Sube una fotografía al bucket público 'store-media' bajo la ruta:
 * products/${productId}/${Date.now()}.${ext}
 *
 * Regla de negocio:
 * Si es la primera foto o se indica isPrimary: true, desmarca todas las demás fotos
 * del mismo product_id como is_primary = false para evitar duplicados en public_products.
 */
export async function uploadProductImage(
    productId: string,
    file: File,
    isPrimary?: boolean
): Promise<ProductImage> {
    if (!productId) throw new Error('ID de producto requerido para subir imagen');
    if (!file) throw new Error('Archivo de imagen requerido');

    // 1. Determinar si esta foto debe ser principal
    let shouldBePrimary = isPrimary;
    if (shouldBePrimary === undefined) {
        // Consultar si el producto ya tiene alguna imagen
        const { count, error: countError } = await supabase
            .from('product_images')
            .select('id', { count: 'exact', head: true })
            .eq('product_id', productId);

        if (!countError && (count === 0 || count === null)) {
            shouldBePrimary = true; // Si es la primera imagen, marcar como principal por defecto
        } else {
            shouldBePrimary = false;
        }
    }

    // 2. Optimizar imagen a WebP (máx 800px, calidad 0.80) y generar nombre único
    const optimizedFile = await optimizeImageToWebp(file, 'product');
    const ext = optimizedFile.name.split('.').pop()?.toLowerCase() || 'webp';
    const filePath = `products/${productId}/${Date.now()}.${ext}`;

    // 3. Subir archivo a store-media
    const { error: uploadError } = await supabase.storage
        .from('store-media')
        .upload(filePath, optimizedFile, {
            cacheControl: '3600',
            contentType: optimizedFile.type || 'image/webp',
            upsert: false,
        });

    if (uploadError) {
        throw new Error(`Error al subir imagen a store-media: ${uploadError.message}`);
    }

    // 4. Obtener URL pública
    const { data: urlData } = supabase.storage.from('store-media').getPublicUrl(filePath);
    const publicUrl = urlData.publicUrl;

    // 5. Regla crítica: si esta foto es principal, desmarcar todas las anteriores
    if (shouldBePrimary) {
        await supabase
            .from('product_images')
            .update({ is_primary: false })
            .eq('product_id', productId);
    }

    // 6. Registrar en la tabla product_images
    const { data: inserted, error: insertError } = await supabase
        .from('product_images')
        .insert({
            product_id: productId,
            image_url: publicUrl,
            is_primary: shouldBePrimary,
            sort_order: 0,
        })
        .select('*')
        .single();

    if (insertError) {
        // En caso de fallo en BD, limpiar el archivo subido
        await supabase.storage.from('store-media').remove([filePath]);
        throw new Error(`Error al registrar la imagen en la base de datos: ${insertError.message}`);
    }

    return {
        id: inserted.id,
        product_id: inserted.product_id,
        image_url: inserted.image_url,
        is_primary: Boolean(inserted.is_primary),
        sort_order: inserted.sort_order ?? 0,
        created_at: inserted.created_at || '',
    };
}

/**
 * Marca una imagen específica como la foto principal del producto.
 * Garantiza de forma estricta que todas las demás fotos del producto pasen a is_primary = false.
 */
export async function setPrimaryProductImage(productId: string, imageId: string): Promise<boolean> {
    if (!productId || !imageId) throw new Error('Parámetros inválidos para establecer imagen principal');

    // Paso 1: Desmarcar todas las fotos del producto
    const { error: resetError } = await supabase
        .from('product_images')
        .update({ is_primary: false })
        .eq('product_id', productId);

    if (resetError) {
        throw new Error(`Error al restablecer foto principal: ${resetError.message}`);
    }

    // Paso 2: Marcar la foto seleccionada como principal
    const { error: setPrimaryError } = await supabase
        .from('product_images')
        .update({ is_primary: true })
        .eq('id', imageId)
        .eq('product_id', productId);

    if (setPrimaryError) {
        throw new Error(`Error al marcar imagen como principal: ${setPrimaryError.message}`);
    }

    return true;
}

/**
 * Elimina una imagen de la galería de un producto tanto en base de datos como en Supabase Storage.
 * Si la foto eliminada era la principal, promociona automáticamente la primera foto restante.
 */
export async function deleteProductImage(
    productId: string,
    imageId: string,
    imageUrl: string
): Promise<boolean> {
    if (!productId || !imageId) throw new Error('Parámetros inválidos para eliminar imagen');

    // 1. Consultar si la foto a borrar era principal antes de eliminarla
    const { data: targetImg } = await supabase
        .from('product_images')
        .select('is_primary')
        .eq('id', imageId)
        .single();

    const wasPrimary = Boolean(targetImg?.is_primary);

    // 2. Eliminar registro en base de datos
    const { error: deleteError } = await supabase
        .from('product_images')
        .delete()
        .eq('id', imageId)
        .eq('product_id', productId);

    if (deleteError) {
        throw new Error(`Error al eliminar registro de imagen: ${deleteError.message}`);
    }

    // 3. Eliminar archivo físico en store-media
    if (imageUrl) {
        const path = extractStoragePath(imageUrl, 'store-media');
        if (path) {
            await supabase.storage.from('store-media').remove([path]);
        }
    }

    // 4. Si la foto eliminada era la principal, promover la primera foto restante
    if (wasPrimary) {
        const { data: remaining } = await supabase
            .from('product_images')
            .select('id')
            .eq('product_id', productId)
            .order('sort_order', { ascending: true })
            .order('created_at', { ascending: true })
            .limit(1);

        if (remaining && remaining.length > 0) {
            await supabase
                .from('product_images')
                .update({ is_primary: true })
                .eq('id', remaining[0].id);
        }
    }

    return true;
}
