export type DeliveryType = 'pickup' | 'delivery';
export type PaymentMethod = 'qr' | 'cash_on_delivery';
export type PaymentStatus = 'pending' | 'under_review' | 'verified' | 'rejected';
export type OrderStatus =
    | 'pending_payment'
    | 'pending_verification'
    | 'confirmed'
    | 'preparing'
    | 'ready_for_pickup'
    | 'out_for_delivery'
    | 'delivered'
    | 'cancelled';

export interface ProductImage {
    id: string;
    product_id: string;
    image_url: string;
    is_primary: boolean;
    sort_order: number;
    created_at: string;
}

export interface StoreBanner {
    id: string;
    title: string;
    subtitle?: string | null;
    image_url: string;
    link_url?: string | null;
    is_active: boolean;
    sort_order: number;
    starts_at?: string | null;
    ends_at?: string | null;
    created_at: string;
}

export interface Promotion {
    id: string;
    title: string;
    description?: string | null;
    coupon_code?: string | null;
    min_purchase_cents: number;
    discount_type: 'percentage' | 'fixed';
    discount_value: number;
    is_active: boolean;
    starts_at: string;
    ends_at?: string | null;
    created_at: string;
}

export interface DeliveryZone {
    id: string;
    name: string;
    fee_cents: number;
    min_free_delivery_cents: number;
    estimated_minutes: number;
    is_active: boolean;
    sort_order: number;
    created_at: string;
}

export interface PublicProduct {
    id: string;
    sku: string | null;
    name: string;
    description: string | null;
    price_cents: number;
    box_price_cents: number | null;
    stock: number;
    expiration_date: string | null;
    active_substance: string | null;
    pharmaceutical_form: string | null;
    is_priority: boolean | null;
    requires_prescription: boolean | null;
    category_id: string | null;
    category_name: string | null;
    category_icon: string | null;
    created_at: string | null;
    images?: ProductImage[];
}

export interface OnlineOrder {
    id: string;
    order_number: string;
    customer_id?: string | null;
    customer_name: string;
    customer_phone: string;
    customer_email?: string | null;
    delivery_type: DeliveryType;
    delivery_address?: string | null;
    delivery_notes?: string | null;
    delivery_fee_cents: number;
    subtotal_cents: number;
    discount_cents: number;
    total_cents: number;
    payment_method: PaymentMethod;
    payment_receipt_url?: string | null;
    payment_status: PaymentStatus;
    status: OrderStatus;
    client_nit: string;
    client_business_name: string;
    verified_by?: string | null;
    verified_at?: string | null;
    rejection_reason?: string | null;
    sale_id?: string | null;
    created_at: string;
    updated_at: string;
    items?: OnlineOrderItem[];
}

export interface OnlineOrderItem {
    id: string;
    order_id: string;
    product_id: string;
    quantity: number;
    unit_price_cents: number;
    subtotal_cents: number;
    product_name?: string;
    current_stock?: number;
    sku?: string;
}

export interface QuoteRequest {
    id: string;
    customer_name: string;
    customer_phone: string;
    prescription_image_url?: string | null;
    notes?: string | null;
    status: 'pending' | 'quoted' | 'contacted' | 'dismissed';
    quoted_total_cents: number;
    admin_notes?: string | null;
    attended_by?: string | null;
    attended_at?: string | null;
    created_at: string;
}
