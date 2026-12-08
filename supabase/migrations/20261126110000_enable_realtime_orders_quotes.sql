-- Habilita Supabase Realtime (postgres_changes) para alertas en vivo en MainLayout
-- sobre nuevos pedidos web (online_orders) y solicitudes de cotización de recetas (quote_requests).

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'online_orders'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.online_orders;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'quote_requests'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.quote_requests;
    END IF;
END
$$;
