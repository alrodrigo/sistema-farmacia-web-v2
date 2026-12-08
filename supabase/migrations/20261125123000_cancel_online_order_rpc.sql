-- ==============================================================================
-- RPC ATÓMICA: cancel_online_order
-- Permite a personal autorizado anular/devolver un pedido web confirmado o pendiente:
-- 1. Valida public.is_staff().
-- 2. Bloquea la fila de online_orders con FOR UPDATE.
-- 3. Si el pedido ya tenía sale_id asociado (confirmado con descuento FEFO),
--    invoca cancel_sale(sale_id, p_user_id, p_reason) para revertir inventario y Kardex.
-- 4. Marca online_orders.status = 'cancelled' en la misma transacción.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.cancel_online_order(
    p_order_id UUID,
    p_user_id UUID,
    p_reason TEXT DEFAULT 'Anulación solicitada por farmacia'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_order RECORD;
    v_cancel_sale_result JSONB := NULL;
BEGIN
    IF NOT public.is_staff() THEN
        RAISE EXCEPTION 'Acceso denegado: solo personal autorizado puede anular pedidos web.';
    END IF;

    IF COALESCE(TRIM(p_reason), '') = '' THEN
        RAISE EXCEPTION 'Debes proporcionar un motivo de anulación.';
    END IF;

    SELECT * INTO v_order
    FROM public.online_orders
    WHERE id = p_order_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pedido web no encontrado con ID %', p_order_id;
    END IF;

    IF v_order.status = 'cancelled' THEN
        RAISE EXCEPTION 'El pedido #% ya fue anulado previamente.', v_order.order_number;
    END IF;

    -- Si ya había generado una venta formal (confirmed / delivered), revertir stock y Kardex vía cancel_sale
    IF v_order.sale_id IS NOT NULL THEN
        v_cancel_sale_result := public.cancel_sale(
            v_order.sale_id,
            p_user_id,
            '[Pedido Web #' || COALESCE(v_order.order_number, p_order_id::TEXT) || '] ' || TRIM(p_reason)
        );
    END IF;

    -- Actualizar estado del pedido web a cancelled
    UPDATE public.online_orders
    SET
        status = 'cancelled',
        payment_status = CASE
            WHEN v_order.payment_status = 'verified' THEN 'rejected'
            ELSE v_order.payment_status
        END,
        rejection_reason = TRIM(p_reason),
        verified_by = COALESCE(verified_by, p_user_id),
        verified_at = COALESCE(verified_at, NOW()),
        updated_at = NOW()
    WHERE id = p_order_id;

    RETURN jsonb_build_object(
        'success', true,
        'order_id', p_order_id,
        'order_number', v_order.order_number,
        'sale_cancelled', v_order.sale_id IS NOT NULL,
        'sale_cancel_result', v_cancel_sale_result
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.cancel_online_order(UUID, UUID, TEXT) TO authenticated;
