# ARQUITECTURA DEL SISTEMA: FARMACIA POS v2 + E-COMMERCE

> **Fecha de Auditoría:** 17 de Noviembre de 2026 (Actualizado: 26 de Noviembre de 2026)  
> **Estado del Repositorio:** Sincronizado en tiempo real con Supabase Cloud y verificado contra código real.

---

## 1. Reglas Estrictas del Sistema (Inquebrantables)

1. **Integridad Monetaria en Centavos (`_cents`):**  
   Todo valor monetario (`price_cents`, `cost_cents`, `total_cents`, `discount_cents`, `difference_cents`, `fee_cents`, etc.) se maneja obligatoriamente como número entero (`INTEGER` en DB, `number` en TypeScript). Se prohíbe el uso de punto flotante para dinero; la conversión visual a Bolivianos (Bs.) se hace exclusivamente en la capa de renderizado dividiendo entre 100.
2. **Lógica de Despacho FEFO (First Expired, First Out):**  
   Toda deducción de stock comercial debe consumir preferentemente el lote con fecha de caducidad más próxima (`product_batches.expiration_date ASC`). Las ventas no descuentan inventario directamente desde el frontend; lo hacen mediante la RPC atómica `create_sale` o `confirm_online_order`.
3. **Control de Acceso Basado en Permisos (RBAC Dinámico):**  
   El acceso a módulos y botones depende de permisos ortogonales (`permissions`), no de nombres de roles cableados en duro. Todo registro público espontáneo en la web nace obligatoriamente con rol `cliente`.
4. **Aislamiento de Costos y Datos Confidenciales:**  
   La tienda pública jamás consulta directamente la tabla `products` para leer costos (`cost_cents`) ni proveedores (`supplier_id`). El catálogo público se expone exclusivamente a través de la vista `public_products`.

---

## 2. Auditoría de Base de Datos (`src/types/database.types.ts`)

### 2.1 Tablas Reales en Producción (21 Tablas Sincronizadas)

| Tabla | Clave Primaria | Propósito y Relaciones Clave |
| :--- | :--- | :--- |
| **`roles`** | `id (UUID)` | Catálogo de roles del sistema (`admin`, `cajero`, `personalizado`, `cliente`). |
| **`permissions`** | `id (UUID)` | 37 permisos ortogonales categorizados (incluye categoría *Tienda Virtual*). |
| **`role_permissions`** | `(role_id, permission_id)` | Matriz asociativa N:M que define permisos por rol. |
| **`user_profiles`** | `id (UUID -> auth.users)` | Perfiles de usuario: `full_name`, `role_id`, `is_active`. |
| **`categories`** | `id (UUID)` | Clasificación terapéutica (`name`, `icon`, `description`, `image_url`, `is_active`). |
| **`suppliers`** | `id (UUID)` | Directorio de laboratorios y distribuidores (`name`, `contact_name`, `contact_phone`, `nit`). |
| **`products`** | `id (UUID)` | Catálogo maestro de medicamentos (`sku`, `name`, `price_cents`, `box_price_cents`, `cost_cents`, `stock`, `min_stock`, `expiration_date`, `active_substance`, `requires_prescription`, `search_vector`). |
| **`product_batches`** | `id (UUID)` | Control granular de lotes: `product_id`, `lot_number`, `expiration_date`, `stock`, `cost_cents`. |
| **`product_images`** | `id (UUID)` | Galería multimedia de productos (`product_id`, `image_url`, `is_primary`, `sort_order`). |
| **`cash_shifts`** | `id (UUID)` | Arqueos y turnos de caja: `user_id`, `opening_amount_cents`, `closing_amount_cents`, `expected_amount_cents`, `difference_cents`, `status`. |
| **`sales`** | `id (UUID)` | Ventas formales del POS: `user_id`, `cash_shift_id`, `total_cents`, `payment_method`, `status`, `discount_cents`, `client_nit`, `client_name`. |
| **`sale_details`** | `id (UUID)` | Renglones de venta: `sale_id`, `product_id`, `batch_id`, `quantity`, `unit_price_cents`, `unit_cost_cents`, `subtotal_cents`. |
| **`inventory_movements`**| `id (UUID)` | Kardex inmutable: `product_id`, `batch_id`, `movement_type` (`IN`, `OUT`, `ADJUSTMENT`), `quantity`, `reference_id`. |
| **`store_banners`** | `id (UUID)` | Carrusel promocional: `title`, `subtitle`, `image_url`, `link_url`, `starts_at`, `ends_at`, `is_active`. |
| **`promotions`** | `id (UUID)` | Ofertas y cupones de descuento: `title`, `coupon_code`, `discount_type`, `discount_value`, `min_purchase_cents`, `starts_at`, `ends_at`. |
| **`promotion_products`** | `(promotion_id, product_id)` | Asociación N:M de productos con promociones aplicables. |
| **`delivery_zones`** | `id (UUID)` | Zonas de envío en La Paz: `name`, `fee_cents`, `min_free_delivery_cents`, `estimated_minutes`, `is_active`. |
| **`online_orders`** | `id (UUID)` | Pedidos web separados de `sales`: `order_number`, `customer_id`, `delivery_type`, `delivery_address`, `payment_method: 'qr'`, `payment_receipt_url`, `payment_status`, `status`, `sale_id`. |
| **`online_order_items`** | `id (UUID)` | Renglones de pedido online: `order_id`, `product_id`, `quantity`, `unit_price_cents`, `subtotal_cents`. |
| **`quote_requests`** | `id (UUID)` | Cotización de recetas médicas y listas: `customer_name`, `customer_phone`, `prescription_image_url`, `notes`, `status`, `quoted_total_cents`. |
| **`store_settings`** | `id (UUID)` | Configuración institucional y QR bancario (`business_name`, `nit`, `address`, `phone`, `ticket_footer`, `payment_qr_url`). |

### 2.2 Vistas Reales en Producción (1 Vista Activa)

* **`public_products`**: Vista pública y segura que expone medicamentos activos con sus fotos, categorías y stock comercial, ocultando deliberadamente `cost_cents` y `supplier_id`.

### 2.3 Funciones RPC Reales en Producción (6 Funciones Activas)

1. **`create_sale`**: Venta atómica con bloqueo `FOR UPDATE`, deducción FEFO multi-lote, actualización de fecha de vencimiento y registro en Kardex.
2. **`confirm_online_order(p_order_id, p_user_id, p_cash_shift_id)`**: Bloquea la orden online, valida stock remanente en mostrador, ejecuta `create_sale` (FEFO) y vincula la orden a la venta formal.
3. **`cancel_sale(p_sale_id, p_user_id, p_reason)`**: Anulación atómica con restitución exacta a los lotes originales y generación de movimientos `IN` en Kardex.
4. **`cancel_online_order(p_order_id, p_user_id, p_reason)`**: Anulación atómica de pedidos web aprobados (`is_staff()`), restituye stock y Kardex mediante `cancel_sale` si existe `sale_id` vinculado y marca `online_orders.status = 'cancelled'`.
5. **`admin_reset_user_password(p_new_password, p_target_user_id)`**: Actualización administrativa de contraseñas de personal mediante `crypt(..., gen_salt('bf'))`.
6. **`is_staff()`**: Función de seguridad `SECURITY DEFINER` que verifica si el usuario autenticado tiene rol `admin` o `cajero` activo para control de RLS.

### 2.4 Buckets de Almacenamiento (Supabase Storage)

* **`store-media`**: Bucket público para fotos de productos, banners del carrusel, logotipos y QR bancario oficial. Políticas RLS:
  * `SELECT`: Lectura pública para visitantes anónimos y autenticados (`anon`, `authenticated`).
  * `INSERT`, `UPDATE`, `DELETE`: Exclusivo para usuarios autenticados con rol de personal (`is_staff()`).
* **`order-attachments`**: Bucket privado con RLS para comprobantes de pago QR y fotos de recetas médicas (`SELECT` restringido a personal y al autor del archivo; `INSERT` permitido para registro de pedidos y recetas).

---

## 3. Estructura Real del Repositorio (`frontend/src/`)

```
frontend/src/
├── assets/                          # Recursos gráficos (hero, iconos svg)
├── components/
│   ├── common/                      # Componentes UI reutilizables
│   │   ├── BrandIcons.tsx           # Ícono vectorial WhatsApp + Emblema/Logo de la farmacia
│   │   ├── ConfirmModal.tsx         # Modal global de confirmación
│   │   ├── GlobalErrorBoundary.tsx  # Manejador de fallos de renderizado
│   │   ├── PageLoader.tsx           # Spinner de carga de página
│   │   ├── ToastContainer.tsx       # Contenedor de notificaciones flotantes
│   │   └── VersionUpdateBanner.tsx  # Aviso interactivo de actualización de versión
│   └── layout/
│       └── MainLayout.tsx           # Layout administrativo / POS con sidebar oscuro
│
├── config/                          # Parámetros estáticos de la aplicación
├── hooks/
│   ├── useOnlineStatus.ts           # Detección de conectividad online/offline
│   └── usePwaInstall.ts             # Instalador PWA para escritorio y móvil
│
├── lib/
│   ├── exportUtils.ts               # Exportador a hojas de cálculo / CSV
│   ├── imageOptimizer.ts            # Compresión WebP en canvas (product/banner/document)
│   ├── queryClient.ts               # TanStack Query + Persistencia en IndexedDB
│   ├── supabase.ts                  # Instancia cliente de Supabase
│   └── utils.ts                     # Funciones utilitarias y formateadores
│
├── stores/                          # Estados globales en Zustand
│   ├── authStore.ts                 # Sesión, usuario activo y rol detectado
│   ├── brandingStore.ts             # Paletas de color (emerald, ocean, etc.) en idb-keyval
│   ├── cartStore.ts                 # Carrito de ventas POS en memoria
│   ├── confirmModalStore.ts         # Estado del modal global de confirmación
│   ├── toastStore.ts                # Cola reactiva de toasts
│   └── versionStore.ts              # Control de versión y purga de caché SW
│
├── routes/
│   └── router.tsx                   # Enrutador central con React.lazy y ProtectedRoute
│
├── types/
│   └── database.types.ts            # Tipos canónicos 100% sincronizados con Supabase Cloud
│
└── features/                        # Módulos desacoplados por dominio
    ├── auth/                        # [COMPARTIDO] Autenticación y Login
    │   └── components/Login.tsx
    │
    ├── backoffice/                  # [SISTEMA INTERNO: POS, FARMACIA Y ADMINISTRACIÓN]
    │   ├── pos/                     # Venta rápida mostrador, tickets y turnos
    │   ├── products/                # Catálogo de medicamentos, lotes y kardex
    │   ├── categories/              # Líneas farmacéuticas y clasificación
    │   ├── suppliers/               # Laboratorios y distribuidoras
    │   ├── dashboard/               # Métricas operativas, horas pico y alertas
    │   ├── reports/                 # Balances de venta, arqueos consolidados
    │   ├── users/                   # Personal de farmacia y matriz RBAC
    │   ├── settings/                # Razón social, NIT y parámetros de ticket
    │   └── store-admin/             # GESTOR E-COMMERCE (FASE 2)
    │       ├── services/            # storeAdminService.ts (Pedidos, Banners, Cupones, Zonas, QR)
    │       ├── hooks/               # Hooks reactivos de gestión de tienda
    │       └── components/          # Vistas de pedidos, banners y cotizaciones
    │
    └── storefront/                  # [TIENDA VIRTUAL: CLIENTES EN INTERNET]
        ├── home/                    # Página principal comercial (Maqueta)
        ├── catalog/                 # Buscador predictivo por síntoma/principio activo
        ├── cart/                    # Carrito web y cálculo de envíos en La Paz
        ├── checkout/                # Checkout con Pago QR y comprobante
        ├── prescription/            # Módulo "¿Tienes Receta?" y cotizaciones
        └── types/                   # Tipos de datos TS (ecommerce.types.ts)
```

---

## 4. Estado de Implementación: Qué Existe y Qué Falta

### Ya Implementado (NO Duplicar ni Sobrescribir):
* **Base de Datos y Seguridad:** 21 tablas, 1 vista y 6 RPCs completamente migradas en Supabase Cloud y tipadas en `database.types.ts`.
* **Lógica Financiera y FEFO:** Procedimientos `create_sale`, `confirm_online_order`, `cancel_sale`, `cancel_online_order` e índices GIN.
* **Control de Acceso:** RBAC dinámico con 37 permisos y trigger seguro de nuevos usuarios (`handle_new_user`). Incluye los 4 permisos de **Tienda Virtual**:
  * `ecommerce:view_orders` ("Ver Pedidos Web")
  * `ecommerce:manage_orders` ("Gestionar y Aprobar Pedidos Web")
  * `ecommerce:manage_banners` ("Gestionar Banners y Ofertas")
  * `ecommerce:quotes` ("Gestionar Cotizaciones de Recetas")
* **Backoffice POS Físico, Reportes e Inventario:** Caja rápida, Arqueos, Kardex, Inventario, Categorías, Proveedores, Reportes y Usuarios activos.
  * **Diferenciación de Ventas Web en Reportes (`cashCloseApi.ts`, `ReportsPage.tsx`, `ReportDocumentPdfModal.tsx`):** `getConsolidatedCashClose` consulta `cash_shift_id`, `discount_reason` y la relación `online_orders!online_orders_sale_id_fkey` (`order_number`, `delivery_type`, `customer_name`), exponiendo `is_web_sale`, `sale_channel` (`WEB | POS`), `web_order_number` y `web_delivery_type`. En `ReportsPage.tsx`, `ReportDocumentPdfModal.tsx` (vista previa e impresión PDF) y exportaciones CSV se incluye el filtro **Origen** (`Todos`, `POS`, `Venta Web`), etiquetas **`Web #WEB-...`**, **`QR • Web`**, **`Aprobó Pedido Web`**, subtotales separados de ventas Web en el cuadre por cajero/tarjeta QR y columnas `Canal / Origen` y `Descripción / Observación` en CSV.
  * **Protección de Historial al Eliminar Productos (`productsApi.ts`, `ProductsPage.tsx`):** `deleteProduct` intercepta violaciones de clave foránea (`23503` sobre `sale_details`, `online_order_items`, `inventory_movements`) devolviendo el error tipado `PRODUCT_HAS_HISTORY` para proteger la integridad contable y del Kardex. En `ProductsPage.tsx`, si un medicamento ya tiene historial y su stock es mayor a `0`, se ofrece dejar el stock en `0` unidades para retirarlo de disponibilidad en POS y tienda web; si ya está en `0`, se notifica que permanece conservado por historial.
* **Tipos E-commerce en TypeScript:** `frontend/src/features/storefront/types/ecommerce.types.ts`.
* **Capa de Servicios de Store Admin (`storeAdminService.ts`):**
  * *Pedidos:* `getOnlineOrders`, `getReceiptSignedUrl`, `approveOnlineOrder` (vía `confirm_online_order`), `rejectOnlineOrder`. Normalización de errores de inventario (`StoreAdminError` con código `OUT_OF_STOCK`).
  * *Banners:* `getBanners`, `createBanner`, `updateBanner`, `deleteBanner`, `uploadBannerImage`.
  * *Promociones y Cupones:* `getPromotions`, `createPromotion`, `updatePromotion`, `deletePromotion`.
  * *Zonas de Delivery:* `getDeliveryZones`, `createDeliveryZone`, `updateDeliveryZone`, `deleteDeliveryZone`.
  * *Cotización de Recetas:* `getQuoteRequests`, `updateQuoteRequestStatus`.
  * *QR Bancario:* `uploadPaymentQr` (con purga automática de imagen anterior en `store-media`).
* **Configuración de QR Bancario (`SettingsPage.tsx`):**
  * Sección G: Cobros Digitales & Código QR Oficial de la Farmacia (previsualización, reemplazo y carga directa a `store-media` y persistencia en `store_settings.payment_qr_url`).
* **Bandeja de Pedidos Web (`OrderInbox.tsx` en `features/backoffice/store-admin/components`):**
  * Patrón Maestro-Detalle con pestañas de estado (`pending_verification` por defecto, `confirmed`, `delivered`, `cancelled`, `all`) y buscador en memoria.
  * Carga perezosa (lazy load) de URL firmada temporal para comprobantes de transferencias bancarias en el bucket privado `order-attachments` (`useReceiptSignedUrl`) y modal de ampliación con zoom.
  * Acciones con React Query (`useOrderActions`):
    * Aprobación con bloqueo de doble clic (`isPending`), invalidación en cascada de pedidos, inventario, lotes y métricas de venta.
    * Captura de error normalizado `OUT_OF_STOCK` con alerta visual y botón de redirección directa a WhatsApp (`https://wa.me/591{phone}`) para coordinar reemplazo o reembolso.
    * Rechazo obligatorio con modal de justificación (`rejection_reason`) y presets rápidos.
* **Galería Multimedia de Productos (`product_images`):**
  * Servicio de gestión fotográfica en `storeAdminService.ts` (`getProductImages`, `uploadProductImage`, `setPrimaryProductImage`, `deleteProductImage`).
  * Subida de imágenes al bucket público `store-media` bajo la ruta única `products/${productId}/${Date.now()}.${ext}`.
  * Regla estricta de unicidad principal: al marcar una foto con `is_primary = true`, todas las demás fotos del mismo `product_id` se restablecen a `false` para evitar duplicidad de tarjetas en la vista `public_products`.
  * Promoción automática de foto principal al eliminar la que estaba activa.
  * Componente `ProductGalleryModal.tsx` integrado en `ProductsPage.tsx` con acceso desde la grilla de productos (botón de fotos web) y desde el encabezado de edición.
  * Hook reactivo `useProductImages.ts` con invalidación de caché en React Query.
* **Gestión Comercial & Tienda Online (`StoreMarketingPage.tsx` y `useStoreMarketing.ts`):**
  * Pantalla unificada con 3 pestañas protegida en `/admin/store-marketing` bajo el permiso `ecommerce:manage_banners` (enlazada en `MainLayout.tsx` como "Tienda & Ofertas").
  * *Pestaña 1 — Banners:* CRUD completo con subida de imágenes al bucket `store-media`, orden y vigencia.
  * *Pestaña 2 — Promociones y Cupones:* CRUD con selector inteligente de productos/categorías (`promotion_products`), búsqueda sin tildes por nombre, principio activo, descripción, SKU y categoría, orden "Más recientes primero", botones rápidos de 1 clic por categoría completa (`+ Categoría`), chips de seleccionados, recarga automática al abrir, formateo de fechas en hora local (`datetime-local`), indicadores visuales de vigencia (`Inicia: ...` / `Expirada`) y propagación estricta de errores de asociación. Validación estricta de `discount_type` (`percentage`: entero 1–100 sin multiplicar por 100; `fixed`: `Math.round(Number(val) * 100)` en centavos) y `min_purchase_cents`.
  * *Pestaña 3 — Zonas de Delivery (La Paz):* CRUD de macrodistritos con tarifas (`fee_cents`), umbral de envío gratuito (`min_free_delivery_cents`) y tiempo estimado.
* **Bandeja de Cotizaciones de Recetas (`QuoteInbox.tsx` y `useQuotes.ts`):**
  * Flujo Maestro-Detalle protegido en `/admin/quotes` con `requiredPermission="ecommerce:quotes"` y enlazado en `MainLayout.tsx` ("Cotizar Recetas").
  * Filtros por estado (`pending`, `quoted`, `contacted`, `dismissed`, `all`) y búsqueda en tiempo real.
  * Visor perezoso con URL firmada sobre el bucket privado `order-attachments` (`useReceiptSignedUrl`) y modal de ampliación a pantalla completa.
  * Cálculo de cotización en Bs convertido a `quoted_total_cents`, notas farmacéuticas y botón directo a WhatsApp (`https://wa.me/591{phone}?text=...`) que marca automáticamente como contactada.
* **Navegación, Enrutamiento Protegido y Alertas Realtime (`router.tsx`, `MainLayout.tsx`):**
  * Todo el Backoffice POS y E-Commerce vive bajo `/admin` (`/admin/login` para personal, `/admin/dashboard`, `/admin/pos`, `/admin/orders`, `/admin/store-marketing`, `/admin/quotes`, `/admin/inventory`, `/admin/categories`, `/admin/suppliers`, `/admin/reports`, `/admin/users`, `/admin/settings`).
  * `ProtectedRoute` redirige a `/admin/login` si no hay sesión (`!user`) y a `/` si un usuario autenticado sin permiso (ej. cliente) intenta acceder a `/admin/...`.
  * `IndexRedirect` sin roles en duro (100% RBAC dinámico).
  * Elementos en el menú lateral de `MainLayout.tsx` condicionados estrictamente a sus respectivos permisos (`ecommerce:view_orders`, `ecommerce:manage_banners`, `ecommerce:quotes`, etc.).
  * **Alertas Realtime en `MainLayout.tsx` (`20261126110000_enable_realtime_orders_quotes.sql`):** Suscripción `postgres_changes` sobre `online_orders` (si `canViewOrders`) y `quote_requests` (si `canManageQuotes`) con contadores en vivo (badges en el menú lateral), aviso Toast e indicador sonoro suave Web Audio al recibir un nuevo `INSERT`.
* **Optimización Global de Imágenes (`src/lib/imageOptimizer.ts`):**
  * Helper `optimizeImageToWebp(file, profile)` mediante `<canvas>` con exportación `image/webp`: `product` (máx. 800px, calidad `0.80`, conserva transparencia), `banner` (máx. 1400px, calidad `0.82`) y `document` (máx. 1200px, calidad `0.78`). Conectado en `storeAdminService.ts` (`uploadProductImage`, `uploadBannerImage`) y `storefrontService.ts` (comprobante QR y receta médica); `uploadPaymentQr` permanece sin compresión para conservar nitidez bancaria.

* **Storefront Público — Bloque 1 (`features/storefront/`):**
  * Enrutamiento público independiente en la raíz `/` (`/`, `/catalogo`) en `router.tsx`, sin requerir autenticación.
  * **Sistema Visual Retail Clínico y Responsive (`index.html`, `index.css`, `BrandIcons.tsx`):** Tipografía display `Plus Jakarta Sans` (`--font-display`) + `Inter` + `JetBrains Mono` (`tabular-nums`), paleta retail farmacéutica (`#F6F9F8`, `#DCE5E1`, `#10201B`, `#4B6059`, `#00684A`, `--color-on-primary-fixed`, `--color-tertiary`), zoom móvil habilitado en `viewport`, utilidad `.scrollbar-none`, `focus-visible` y `@media (prefers-reduced-motion: reduce)`. En `BrandIcons.tsx`, `WhatsAppIcon` provee el SVG oficial de WhatsApp y `PharmacyLogoMark` renderiza el logo personalizado de `brandingStore` (o emblema vectorial cruz+pulso de respaldo).
  * `StorefrontLayout.tsx`: Cabecera comercial viva con franja superior de **"Envío Express"** (selector rápido de `delivery_zones` sincronizado con `storefrontCartStore` + acceso directo a WhatsApp vía `store_settings.phone`), logo `PharmacyLogoMark` con `store_settings.business_name` en mayúsculas (`SERVISALUD`), buscador predictivo en vivo (mostrando precios promocionales y badges de oferta automática), sub-navegación dinámica con enlace rojo `Ofertas & Descuentos` (`/catalogo?ofertas=1`) y las primeras 6 `categories` activas, botón flotante de WhatsApp y footer con enlace a `/admin/login`.
  * `storefrontService.ts`: Capa pública que consulta exclusivamente `public_products`, `store_banners` activos (filtrando por ventana `starts_at`/`ends_at`), `categories` activas y `product_images`.
  * `HomePage.tsx`, `CatalogPage.tsx` y `ProductCard.tsx`: Portada asimétrica `8 + 4` columnas (carrusel `store_banners` con degradado `from-tertiary-container via-tertiary to-primary` y CTA en menta brillante + 2 tarjetas promocionales derechas conectadas a `promotions` y WhatsApp), franja interactiva de 6 accesos rápidos (incluyendo tiempo/tarifa real de `delivery_zones`), vitrina **"Ofertas Relámpago"** de alto contraste para promociones automáticas vigentes, categorías circulares con foto en halo pastel o colores variados capitalizados, banner degradado de receta médica en 3 pasos con tarjeta blanca + botón WhatsApp (`#25D366`), filtro `?ofertas=1` / botón **"Solo ofertas"** en `CatalogPage.tsx` y tarjetas `ProductCard` (`2 cols` móvil → `4 cols` desktop) con precios en rojo (`text-error`), badge de porcentaje y stepper rápido `- / qty / +`.

* **Storefront Público — Bloque 2 (`CartPage.tsx`, `CheckoutPage.tsx`, `cartCalculations.ts`):**
  * `/carrito`: Stepper visual de compra (`1. Carrito y entrega` → `2. Datos y pago QR` → `3. Confirmación`), barra fija inferior en móvil y resumen `sticky` en desktop, controles de cantidad limitados al stock real, selector Retiro en farmacia (`fee_cents = 0`) vs Delivery en La Paz (`delivery_zones` con envío gratis automático si `subtotal >= min_free_delivery_cents`), validación de cupones promocionales (`promotions` + `promotion_products`), aplicación automática de ofertas vigentes sin cupón (con badges y precios tachados en `ProductCard.tsx`) y cálculos estrictos en enteros (`_cents`).
  * `/checkout`: Protegido con `CustomerProtectedRoute`; stepper de compra, captura de datos del cliente (`autoComplete`), visualización del QR oficial de la farmacia (`store_settings.payment_qr_url`) con botón **"Descargar QR"** (`fetch` + `Blob` para guardado directo en galería móvil), subida obligatoria de comprobante optimizado a WebP al bucket privado `order-attachments`, creación de `online_orders` (`status: 'pending_verification'`, vinculado a `customer_id`) + `online_order_items`, limpieza del carrito y pantalla de confirmación con `order_number`.

* **Ciclo de Vida Completo en `OrderInbox.tsx` y `cancel_online_order`:**
  * Botón **"Marcar como Entregado"** (`confirmed` → `delivered`).
  * RPC atómica `cancel_online_order` (`20261125123000_cancel_online_order_rpc.sql`, tipada en `database.types.ts`): valida `is_staff()`, revierte stock/Kardex vía `cancel_sale(sale_id, ...)` y marca `online_orders.status = 'cancelled'` en la misma transacción. Conectada al botón **"Anular / Devolver Pedido"**.

* **Storefront Público — Bloque 3 (`auth/`, `prescription/`):**
  * Autenticación de clientes en `/login` y `/registro` (rol automático `cliente` vía `handle_new_user()`, toggle ver/ocultar contraseña y `autoComplete`).
  * Protección de `/checkout` y `/mis-pedidos` con `CustomerProtectedRoute` + historial en tiempo real vinculado a `customer_id` con barra visual de 4 etapas de progreso sobre `CUSTOMER_STATUS_META`.
  * Módulo **"¿Tienes Receta?"** en `/receta` (`PrescriptionPage.tsx`): subida pública de receta médica a `order-attachments` y registro en `quote_requests`.
