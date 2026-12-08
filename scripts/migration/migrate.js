const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '.env') });

const isLive = process.argv.includes("--live");
const isSync = process.argv.includes("--sync");
const isDryRun = process.argv.includes("--dry-run");
const isExportOnly = process.argv.includes("--export-only");

//credenciales de supabase
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !supabaseKey) {
    throw new Error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el archivo .env');


}

function serializeFirestoreValue(value) {
    if (value === null || value === undefined) {
        return value;
    }
    if (typeof value.toDate === 'function') {
        return value.toDate().toISOString();
    }
    if (value instanceof Date) {
        return value.toISOString();
    }
    if (Array.isArray(value)) {
        return value.map((item) => serializeFirestoreValue(item));
    }
    if (typeof value === 'object') {
        if (typeof value.path === 'string' && value.firestore && typeof value.firestore === 'object') {
            return value.path;
        }
        const serialized = {};
        for (const [key, val] of Object.entries(value)) {
            if (val !== undefined) {
                serialized[key] = serializeFirestoreValue(val);
            }
        }
        return serialized;
    }
    return value;
}

async function exportFromFirebase() {
    const rawServiceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!rawServiceAccountPath) {
        throw new Error('Falta FIREBASE_SERVICE_ACCOUNT en el archivo .env');
    }

    const serviceAccountPath = path.resolve(__dirname, rawServiceAccountPath);
    if (!fs.existsSync(serviceAccountPath)) {
        throw new Error(`No se encontró el archivo de credenciales de Firebase en: ${serviceAccountPath}`);
    }

    const { initializeApp, getApps, getApp, cert } = require('firebase-admin/app');
    const { getFirestore } = require('firebase-admin/firestore');
    const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
    const firebaseApp = getApps().length
        ? getApp()
        : initializeApp({ credential: cert(serviceAccount) });

    const db = getFirestore(firebaseApp);
    const cacheDir = path.resolve(__dirname, 'backup_cache');
    fs.mkdirSync(cacheDir, { recursive: true });

    const collections = ['users', 'categorias', 'proveedores', 'products', 'sales'];
    const PAGE_SIZE = 500;
    let grandTotal = 0;

    for (const collectionName of collections) {
        const outputPath = path.join(cacheDir, `${collectionName}.json`);
        const partialPath = path.join(cacheDir, `${collectionName}.partial.json`);

        if (fs.existsSync(outputPath)) {
            const existingDocs = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
            const count = Array.isArray(existingDocs) ? existingDocs.length : 0;
            console.log(`\n⏭️  Colección "${collectionName}" ya existe en caché (${count} docs). Se omite para ahorrar lecturas.`);
            grandTotal += count;
            continue;
        }

        let exportedDocs = [];
        let lastDocId = null;
        let page = 0;

        if (fs.existsSync(partialPath)) {
            const partialData = JSON.parse(fs.readFileSync(partialPath, 'utf8'));
            exportedDocs = Array.isArray(partialData.docs) ? partialData.docs : [];
            lastDocId = partialData.lastDocId || (exportedDocs.length > 0 ? exportedDocs[exportedDocs.length - 1].id : null);
            page = typeof partialData.page === 'number' ? partialData.page : Math.ceil(exportedDocs.length / PAGE_SIZE);
            console.log(`\n🔄 Retomando colección "${collectionName}" desde checkpoint (página ${page}, ${exportedDocs.length} docs, lastDocId: ${lastDocId})...`);
        } else {
            console.log(`\nExportando colección "${collectionName}"...`);
        }

        while (true) {
            let query = db.collection(collectionName).orderBy('__name__').limit(PAGE_SIZE);
            if (lastDocId) {
                query = query.startAfter(lastDocId);
            }

            const snapshot = await query.get();
            if (snapshot.empty) {
                break;
            }

            page += 1;
            for (const doc of snapshot.docs) {
                exportedDocs.push({
                    id: doc.id,
                    ...serializeFirestoreValue(doc.data()),
                });
            }

            lastDocId = snapshot.docs[snapshot.docs.length - 1].id;
            fs.writeFileSync(
                partialPath,
                JSON.stringify({ lastDocId, page, docs: exportedDocs }, null, 2),
                'utf8'
            );

            console.log(`  [${collectionName}] Página ${page}: ${snapshot.size} docs (acumulado: ${exportedDocs.length}, lastDocId: ${lastDocId})`);

            if (snapshot.size < PAGE_SIZE) {
                break;
            }
        }

        fs.writeFileSync(outputPath, JSON.stringify(exportedDocs, null, 2), 'utf8');
        if (fs.existsSync(partialPath)) {
            fs.unlinkSync(partialPath);
        }
        console.log(`  ✓ Total "${collectionName}": ${exportedDocs.length} documentos -> ${outputPath}`);
        grandTotal += exportedDocs.length;
    }

    console.log(`\nExportación completada. Total de documentos exportados: ${grandTotal}`);
}

function parseDateValue(val) {
    if (!val) return null;
    let d = null;
    if (typeof val.toDate === 'function') {
        d = val.toDate();
    } else if (typeof val._seconds === 'number') {
        d = new Date(val._seconds * 1000);
    } else if (typeof val.seconds === 'number') {
        d = new Date(val.seconds * 1000);
    } else if (val instanceof Date) {
        d = val;
    } else if (typeof val === 'number') {
        d = new Date(val);
    } else if (typeof val === 'string') {
        const trimmed = val.trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
            const [y, m, day] = trimmed.split('-').map(Number);
            d = new Date(y, m - 1, day, 12, 0, 0);
        } else {
            d = new Date(trimmed);
        }
    }
    return d && !isNaN(d.getTime()) ? d : null;
}

function toISODateString(val) {
    const d = parseDateValue(val);
    return d ? d.toISOString().split('T')[0] : null;
}

function toISOTimestamp(val, fallback = new Date()) {
    const d = parseDateValue(val);
    return (d || fallback).toISOString();
}

function toCents(val) {
    const num = Number(val ?? 0);
    if (!Number.isFinite(num)) return 0;
    return Math.max(0, Math.round(num * 100));
}

function normalizeCategoryIcon(icon) {
    if (!icon) return 'category';
    const lower = String(icon).toLowerCase().trim();
    if (lower.includes('baby') || lower.includes('child') || lower.includes('matern')) return 'child_care';
    if (lower.includes('eye-dropper') || lower.includes('dropper') || lower.includes('flask')) return 'science';
    if (lower.includes('pill') || lower.includes('capsule') || lower.includes('tablets') || lower.includes('med')) return 'medication';
    if (lower.includes('syringe') || lower.includes('needle') || lower.includes('inject')) return 'vaccines';
    if (lower.includes('heart')) return 'cardiology';
    if (lower.includes('shield') || lower.includes('protect') || lower.includes('care')) return 'health_and_safety';
    if (lower.includes('soap') || lower.includes('bath') || lower.includes('spa') || lower.includes('skin')) return 'spa';
    if (lower.includes('bandage') || lower.includes('aid') || lower.includes('clean')) return 'sanitizer';
    if (lower.includes('tooth') || lower.includes('teeth') || lower.includes('dental')) return 'dentistry';
    if (lower.includes('apple') || lower.includes('nutrition') || lower.includes('diet') || lower.includes('vitamin') || lower.includes('leaf')) return 'nutrition';
    if (lower.includes('drink') || lower.includes('beverage') || lower.includes('bebida')) return 'local_cafe';
    if (lower.includes('condom') || lower.includes('preservativo')) return 'favorite';
    if (lower.includes('lab') || lower.includes('quimic') || lower.includes('reactiv') || lower.includes('mortar')) return 'biotech';
    if (lower.startsWith('fa-') || lower.includes('-') || lower.includes('#')) return 'category';
    return lower.slice(0, 50) || 'category';
}

function normalizePaymentMethod(method) {
    const lower = String(method ?? '').toLowerCase().trim();
    if (lower === 'card' || lower.includes('tarjeta')) return 'card';
    if (lower === 'qr' || lower.includes('transfer') || lower.includes('transf')) return 'qr';
    return 'cash';
}

function loadBackupCollection(cacheDir, collectionName) {
    const filePath = path.join(cacheDir, `${collectionName}.json`);
    if (!fs.existsSync(filePath)) {
        throw new Error(`No existe el archivo de caché ${filePath}. Ejecuta primero: node migrate.js --export-only`);
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!Array.isArray(parsed)) {
        throw new Error(`Formato inválido en ${filePath}: se esperaba un arreglo JSON.`);
    }
    return parsed;
}

async function transformAndAudit() {
    const cacheDir = path.resolve(__dirname, 'backup_cache');
    const idMapPath = path.resolve(__dirname, 'migration_id_map.json');

    if (!fs.existsSync(idMapPath)) {
        fs.writeFileSync(idMapPath, JSON.stringify({}, null, 2), 'utf8');
    }

    const idMap = JSON.parse(fs.readFileSync(idMapPath, 'utf8'));
    const getOrCreateUuid = (collection, firebaseId) => {
        const mapKey = `${collection}:${firebaseId}`;
        if (!idMap[mapKey]) {
            idMap[mapKey] = crypto.randomUUID();
        }
        return idMap[mapKey];
    };
    const lookupUuid = (collection, firebaseId) => {
        if (!firebaseId) return null;
        return idMap[`${collection}:${firebaseId}`] || null;
    };

    const rawUsers = loadBackupCollection(cacheDir, 'users');
    const rawCategories = loadBackupCollection(cacheDir, 'categorias');
    const rawSuppliers = loadBackupCollection(cacheDir, 'proveedores');
    const rawProducts = loadBackupCollection(cacheDir, 'products');
    const rawSales = loadBackupCollection(cacheDir, 'sales');

    const warnings = [];

    // 1. Usuarios (user_profiles + metadatos auth)
    const users = [];
    let fallbackUserId = null;
    for (const u of rawUsers) {
        const userId = getOrCreateUuid('users', u.id);
        let email = String(u.email ?? '').trim().toLowerCase();
        if (!email || !email.includes('@')) {
            email = `${String(u.id).toLowerCase()}@farmacia.local`;
        } else if (!email.includes('.')) {
            email = `${email}.com`;
        }
        const fullName = String(u.name || u.nombre || email.split('@')[0]).trim().slice(0, 150);
        const roleName = u.role === 'admin'
            ? 'admin'
            : (u.role === 'personalizado' ? 'personalizado' : 'cajero');
        const createdAt = toISOTimestamp(u.created_at || u.createdAt);
        const updatedAt = toISOTimestamp(u.updated_at || u.updatedAt, new Date(createdAt));

        if (!fallbackUserId || roleName === 'admin') {
            fallbackUserId = userId;
        }

        users.push({
            id: userId,
            firebase_id: u.id,
            email,
            role_name: roleName,
            full_name: fullName,
            is_active: u.activo !== false && u.active !== false,
            created_at: createdAt,
            updated_at: updatedAt,
        });
    }

    // 2. Categorías (categories)
    const categories = [];
    const seenCategoryNames = new Map();
    for (const c of rawCategories) {
        const name = String(c.nombre || c.name || 'Sin Categoría').trim().slice(0, 100);
        const dedupKey = name.toUpperCase();
        if (seenCategoryNames.has(dedupKey)) {
            idMap[`categorias:${c.id}`] = seenCategoryNames.get(dedupKey);
            warnings.push(`Categoría duplicada "${name}" (${c.id}) consolidada con UUID ${seenCategoryNames.get(dedupKey)}.`);
            continue;
        }
        const catId = getOrCreateUuid('categorias', c.id);
        seenCategoryNames.set(dedupKey, catId);

        const desc = c.descripcion ?? c.description ?? null;
        categories.push({
            id: catId,
            name,
            icon: normalizeCategoryIcon(c.icono ?? c.icon),
            description: desc !== null && String(desc).trim() !== '' ? String(desc).trim() : null,
            image_url: c.image_url ?? null,
            is_active: c.activa !== false && c.active !== false,
            created_at: toISOTimestamp(c.created_at || c.createdAt),
        });
    }

    // 3. Proveedores (suppliers)
    const suppliers = [];
    const seenSupplierNames = new Map();
    for (const s of rawSuppliers) {
        const name = String(s.nombre || s.name || 'Proveedor General').trim().slice(0, 150);
        const dedupKey = name.toUpperCase();
        if (seenSupplierNames.has(dedupKey)) {
            idMap[`proveedores:${s.id}`] = seenSupplierNames.get(dedupKey);
            warnings.push(`Proveedor duplicado "${name}" (${s.id}) consolidado con UUID ${seenSupplierNames.get(dedupKey)}.`);
            continue;
        }
        const supId = getOrCreateUuid('proveedores', s.id);
        seenSupplierNames.set(dedupKey, supId);

        const phone = s.telefono ?? s.contact_phone ?? null;
        const contactName = s.contacto ?? s.contact_name ?? null;
        const nit = s.nit ?? null;

        suppliers.push({
            id: supId,
            name,
            contact_phone: phone ? String(phone).trim().slice(0, 50) : null,
            contact_name: contactName ? String(contactName).trim().slice(0, 100) : null,
            nit: nit ? String(nit).trim().slice(0, 50) : null,
            is_active: s.activo !== false && s.active !== false,
            created_at: toISOTimestamp(s.created_at || s.createdAt),
        });
    }

    // 4. Productos y Lotes FEFO (products, product_batches)
    const products = [];
    const batches = [];
    const seenSkus = new Set();

    const historicProductId = getOrCreateUuid('products', '__HISTORIC__');
    products.push({
        id: historicProductId,
        category_id: null,
        supplier_id: null,
        sku: 'HIST-0000',
        name: 'Producto Histórico (Descatalogado)',
        description: 'Comodín para preservar detalles de venta cuyos productos fueron eliminados de Firestore',
        price_cents: 0,
        box_price_cents: 0,
        cost_cents: 0,
        stock: 0,
        min_stock: 0,
        expiration_date: null,
        active_substance: null,
        pharmaceutical_form: null,
        is_priority: false,
        requires_prescription: false,
        created_at: '2024-01-01T00:00:00.000Z',
        updated_at: '2024-01-01T00:00:00.000Z',
    });
    seenSkus.add('HIST-0000');

    for (const p of rawProducts) {
        const productId = getOrCreateUuid('products', p.id);

        const rawCategoryRef = p.category || p.categoriaId || p.categoria || null;
        let categoryId = lookupUuid('categorias', rawCategoryRef);
        if (rawCategoryRef && !categoryId) {
            warnings.push(`Producto "${p.name || p.id}": categoría huérfana "${rawCategoryRef}" -> category_id = null.`);
        }

        const rawSupplierRef = p.supplier || p.laboratorio || p.proveedorId || p.proveedor || null;
        let supplierId = lookupUuid('proveedores', rawSupplierRef);
        if (rawSupplierRef && !supplierId) {
            warnings.push(`Producto "${p.name || p.id}": proveedor huérfano "${rawSupplierRef}" -> supplier_id = null.`);
        }

        let sku = p.sku ? String(p.sku).trim().toUpperCase().slice(0, 50) : null;
        if (!sku || sku === 'NULL' || sku === 'UNDEFINED') {
            sku = null;
        } else if (seenSkus.has(sku)) {
            const suffixed = `${sku.slice(0, 41)}-DUP${productId.slice(0, 4).toUpperCase()}`;
            warnings.push(`Producto "${p.name || p.id}": SKU duplicado "${sku}" renombrado a "${suffixed}".`);
            sku = suffixed;
        }
        if (sku) seenSkus.add(sku);

        const rawStock = parseInt(p.current_stock ?? p.stock ?? 0, 10) || 0;
        if (rawStock < 0) {
            warnings.push(`Producto "${p.name || p.id}": stock negativo (${rawStock}) ajustado a 0.`);
        }
        const stock = Math.max(0, rawStock);
        const minStock = Math.max(0, parseInt(p.min_stock ?? p.stock_minimo ?? 3, 10) || 0);
        const priceCents = toCents(p.price ?? p.precio);
        const costCents = toCents(p.cost ?? p.costo);
        const boxPriceCents = toCents(p.price_per_box);
        const expirationDate = toISODateString(p.expiration_date || p.due_date || p.fecha_vencimiento);
        const createdAt = toISOTimestamp(p.created_at || p.fecha_creacion);
        const updatedAt = toISOTimestamp(p.updated_at, new Date(createdAt));

        products.push({
            id: productId,
            category_id: categoryId,
            supplier_id: supplierId,
            sku,
            name: String(p.name || p.nombre || 'Sin nombre').trim().slice(0, 200),
            description: (p.description ?? p.descripcion) ? String(p.description ?? p.descripcion).trim() : null,
            price_cents: priceCents,
            box_price_cents: boxPriceCents,
            cost_cents: costCents,
            stock,
            min_stock: minStock,
            expiration_date: expirationDate,
            active_substance: (p.active_substance ?? p.principio_activo)
                ? String(p.active_substance ?? p.principio_activo).trim().slice(0, 200)
                : null,
            pharmaceutical_form: (p.pharmaceutical_form ?? p.forma_farmaceutica)
                ? String(p.pharmaceutical_form ?? p.forma_farmaceutica).trim().slice(0, 50)
                : null,
            is_priority: p.priority_flag === 'urgent' || p.is_priority === true,
            requires_prescription: p.requires_prescription === true,
            created_at: createdAt,
            updated_at: updatedAt,
        });

        if (stock > 0 || expirationDate) {
            batches.push({
                id: getOrCreateUuid('product_batches', p.id),
                product_id: productId,
                lot_number: String(p.lot_number || p.lote || 'LOTE-INICIAL').trim().slice(0, 50),
                expiration_date: expirationDate,
                stock,
                cost_cents: costCents,
                created_at: createdAt,
            });
        }
    }

    // 5. Ventas y Detalles (sales, sale_details)
    const sales = [];
    const saleDetails = [];
    let totalSalesCents = 0;
    let completedSalesCents = 0;
    let cancelledSalesCents = 0;

    for (const s of rawSales) {
        const saleId = getOrCreateUuid('sales', s.id);
        const createdAt = toISOTimestamp(s.created_at || s.fecha || s.fecha_venta);

        const rawSellerId = s.seller_id || s.vendedor_id || null;
        let userId = lookupUuid('users', rawSellerId);
        if (!userId) {
            warnings.push(`Venta ${s.id}: seller_id huérfano "${rawSellerId ?? 'null'}" -> asignado a usuario respaldo (${fallbackUserId}).`);
            userId = fallbackUserId;
        }

        const status = (s.status === 'anulada' || s.status === 'cancelled') ? 'cancelled' : 'completed';
        const totalCents = toCents(s.total);
        const receivedAmountCents = toCents(s.amount_received ?? s.monto_recibido ?? s.total);
        const changeAmountCents = toCents(s.change ?? s.cambio);
        const discountCents = toCents(s.discount_amount ?? s.descuento);
        const discountType = s.discount_type
            ? String(s.discount_type).trim().slice(0, 20)
            : (discountCents > 0 ? 'fixed' : 'none');
        const discountPercent = s.discount_type === 'percent'
            ? Number(s.discount_value ?? s.discount_percent ?? 0) || 0
            : Number(s.discount_percent ?? 0) || 0;

        let cancelledBy = null;
        if (status === 'cancelled' && s.cancelled_by) {
            cancelledBy = lookupUuid('users', s.cancelled_by);
            if (!cancelledBy) {
                warnings.push(`Venta anulada ${s.id}: cancelled_by huérfano "${s.cancelled_by}" -> null.`);
            }
        }

        sales.push({
            id: saleId,
            user_id: userId,
            total_cents: totalCents,
            payment_method: normalizePaymentMethod(s.payment_method),
            status,
            cash_shift_id: null,
            client_name: String(s.client_name || s.cliente_nombre || 'Sin Nombre').trim().slice(0, 150),
            client_nit: String(s.client_nit || s.cliente_nit || '0').trim().slice(0, 50),
            received_amount_cents: receivedAmountCents,
            change_amount_cents: changeAmountCents,
            discount_cents: discountCents,
            discount_type: discountType,
            discount_percent: discountPercent,
            discount_reason: String(s.discount_reason || s.motivo_descuento || '').trim().slice(0, 150),
            cancelled_at: status === 'cancelled'
                ? toISOTimestamp(s.cancelled_at || s.fecha_anulacion || s.updated_at, new Date(createdAt))
                : null,
            cancelled_by: cancelledBy,
            cancellation_reason: status === 'cancelled'
                ? (s.cancel_reason || s.motivo_anulacion || null)
                : null,
            created_at: createdAt,
        });

        totalSalesCents += totalCents;
        if (status === 'cancelled') {
            cancelledSalesCents += totalCents;
        } else {
            completedSalesCents += totalCents;
        }

        const items = Array.isArray(s.items) ? s.items : [];
        items.forEach((item, idx) => {
            const rawProdId = item.product_id || item.id || item.codigo || null;
            let productId = lookupUuid('products', rawProdId);
            if (!productId) {
                warnings.push(`Detalle venta ${s.id}[${idx}]: product_id huérfano "${rawProdId ?? 'null'}" (${item.product_name || 'sin nombre'}) -> Producto Histórico.`);
                productId = historicProductId;
            }

            const rawQty = parseInt(item.quantity ?? item.cantidad ?? 1, 10) || 0;
            if (rawQty <= 0) {
                warnings.push(`Detalle venta ${s.id}[${idx}]: cantidad inválida (${item.quantity}) ajustada a 1.`);
            }
            const quantity = Math.max(1, rawQty);

            const unitPriceRaw = item.unit_price ?? item.precio ?? (item.subtotal ? Number(item.subtotal) / quantity : 0);
            const unitPriceCents = toCents(unitPriceRaw);
            const subtotalCents = item.subtotal !== undefined && item.subtotal !== null
                ? toCents(item.subtotal)
                : unitPriceCents * quantity;

            saleDetails.push({
                id: getOrCreateUuid('sale_details', `${s.id}:${idx}`),
                sale_id: saleId,
                product_id: productId,
                batch_id: null,
                quantity,
                unit_price_cents: unitPriceCents,
                unit_cost_cents: 0,
                subtotal_cents: subtotalCents,
            });
        });
    }

    // Persistir mapa determinista de IDs
    fs.writeFileSync(idMapPath, JSON.stringify(idMap, null, 2), 'utf8');

    // Reporte de auditoría
    console.log('\n📊 RESUMEN DE AUDITORÍA Y TRANSFORMACIÓN:');
    console.table([
        { tabla: 'user_profiles (auth)', registros: users.length },
        { tabla: 'categories', registros: categories.length },
        { tabla: 'suppliers', registros: suppliers.length },
        { tabla: 'products', registros: products.length },
        { tabla: 'product_batches', registros: batches.length },
        { tabla: 'sales', registros: sales.length },
        { tabla: 'sale_details', registros: saleDetails.length },
    ]);

    console.log(`💰 Suma exacta total_cents (todas las ventas): ${totalSalesCents} (Bs. ${(totalSalesCents / 100).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`);
    console.log(`   ├─ Ventas completadas: ${completedSalesCents} cents (Bs. ${(completedSalesCents / 100).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`);
    console.log(`   └─ Ventas anuladas:    ${cancelledSalesCents} cents (Bs. ${(cancelledSalesCents / 100).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`);
    console.log(`🗝️  Mapa determinista guardado: ${Object.keys(idMap).length} claves en ${idMapPath}`);

    console.log(`\n⚠️  Advertencias / huérfanos detectados (${warnings.length}):`);
    if (warnings.length === 0) {
        console.log('   Ninguna advertencia.');
    } else {
        warnings.forEach((w, i) => console.log(`   ${i + 1}. ${w}`));
    }

    return {
        users,
        categories,
        suppliers,
        products,
        batches,
        sales,
        saleDetails,
        warnings,
        stats: {
            totalSalesCents,
            completedSalesCents,
            cancelledSalesCents,
        },
    };
}

function getSupabaseClient() {
    const { createClient } = require('@supabase/supabase-js');
    return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
    });
}

async function fetchAllAuthUsers(supabase) {
    const authUsers = [];
    let page = 1;
    const perPage = 1000;
    while (true) {
        const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
        if (error) {
            throw new Error(`Error leyendo auth.users en Supabase: ${error.message}`);
        }
        const batch = data?.users || [];
        authUsers.push(...batch);
        if (batch.length < perPage) {
            break;
        }
        page += 1;
    }
    return authUsers;
}

async function reconcileSalesUsers(supabase, payloads) {
    console.log('\n👥 Reconciliando usuarios de ventas con user_profiles en Supabase...');
    const { data: profiles, error: profErr } = await supabase
        .from('user_profiles')
        .select('id, full_name, is_active, role_id, roles(name)');
    if (profErr) {
        throw new Error(`Error consultando user_profiles en Supabase: ${profErr.message}`);
    }
    if (!profiles || profiles.length === 0) {
        throw new Error('No existen registros en user_profiles en Supabase para reconciliar las ventas.');
    }

    const authUsers = await fetchAllAuthUsers(supabase);
    const emailByAuthId = new Map();
    for (const au of authUsers) {
        if (au.email) {
            emailByAuthId.set(au.id, au.email.trim().toLowerCase());
        }
    }

    const realUserByEmail = new Map();
    let fallbackAdminId = null;

    for (const p of profiles) {
        const roleName = String(p.roles?.name ?? '').toLowerCase();
        const email = emailByAuthId.get(p.id) || null;
        if (email) {
            realUserByEmail.set(email, { id: p.id, email, role: roleName, fullName: p.full_name });
        }
        if (roleName === 'admin' && (!fallbackAdminId || p.is_active !== false)) {
            fallbackAdminId = p.id;
        }
    }

    if (!fallbackAdminId) {
        fallbackAdminId = profiles[0].id;
    }

    const payloadUuidToRealUuid = new Map();
    for (const u of payloads.users) {
        const normalizedEmail = String(u.email ?? '').trim().toLowerCase();
        const matched = realUserByEmail.get(normalizedEmail);
        if (matched) {
            payloadUuidToRealUuid.set(u.id, matched.id);
            console.log(`  ✓ Usuario "${u.full_name}" (${normalizedEmail}) -> Supabase UUID ${matched.id} [${matched.role}]`);
        } else {
            payloadUuidToRealUuid.set(u.id, fallbackAdminId);
            console.log(`  ⚠️ Usuario "${u.full_name}" (${normalizedEmail}) sin match en Supabase -> respaldo admin ${fallbackAdminId}`);
        }
    }

    let reassignedCount = 0;
    for (const sale of payloads.sales) {
        const resolvedUserId = payloadUuidToRealUuid.get(sale.user_id) || fallbackAdminId;
        if (resolvedUserId !== sale.user_id) {
            reassignedCount += 1;
        }
        sale.user_id = resolvedUserId;

        if (sale.cancelled_by) {
            sale.cancelled_by = payloadUuidToRealUuid.get(sale.cancelled_by) || fallbackAdminId;
        }
    }

    console.log(`  ✓ Reconciliación completada (${reassignedCount} ventas actualizadas con UUID real de Supabase).`);
}

async function insertInChunks(supabase, tableName, rows, chunkSize = 500, { upsert = false } = {}) {
    const actionLabel = upsert ? 'Sincronizando (upsert)' : 'Insertando';
    console.log(`  -> ${actionLabel} ${rows.length} registros en "${tableName}" (lotes de ${chunkSize})...`);
    if (rows.length === 0) {
        console.log(`     ✓ "${tableName}": 0 registros.`);
        return;
    }

    const totalChunks = Math.ceil(rows.length / chunkSize);
    for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex += 1) {
        const start = chunkIndex * chunkSize;
        const chunk = rows.slice(start, start + chunkSize);
        const query = upsert
            ? supabase.from(tableName).upsert(chunk, { onConflict: 'id' })
            : supabase.from(tableName).insert(chunk);
        const { error } = await query;
        if (error) {
            console.error(
                `\n❌ Error PostgREST al ${upsert ? 'hacer upsert' : 'insertar'} en tabla "${tableName}" (lote ${chunkIndex + 1}/${totalChunks}, filas ${start}..${start + chunk.length - 1}): ${error.message}`
            );
            if (error.details) console.error(`   Detalles: ${error.details}`);
            if (error.hint) console.error(`   Sugerencia: ${error.hint}`);
            throw new Error(`Fallo en "${tableName}" lote ${chunkIndex + 1}: ${error.message}`);
        }
        process.stdout.write(`     [${tableName}] ${Math.min(start + chunk.length, rows.length)}/${rows.length}\r`);
    }
    console.log(`\n     ✓ "${tableName}": ${rows.length} registros procesados.`);
}

async function loadToSupabase(payloads, { syncMode = false } = {}) {
    const supabase = getSupabaseClient();

    // 1. Reconciliar seller_id (user_id / cancelled_by) contra user_profiles reales
    await reconcileSalesUsers(supabase, payloads);

    // 2. Limpieza ordenada (hijas -> padres) sin tocar tablas de configuración/tienda/usuarios
    console.log(
        syncMode
            ? '\n🧹 Limpiando únicamente tablas transaccionales y lotes (preservando catálogo, product_images y promotion_products)...'
            : '\n🧹 Limpiando tablas operativas en Supabase (Clean-and-Reload)...'
    );
    const deleteOrder = syncMode
        ? [
            'online_order_items',
            'online_orders',
            'sale_details',
            'inventory_movements',
            'sales',
            'product_batches',
        ]
        : [
            'online_order_items',
            'online_orders',
            'sale_details',
            'inventory_movements',
            'sales',
            'product_batches',
            'products',
            'suppliers',
            'categories',
        ];
    for (const tableName of deleteOrder) {
        const { error } = await supabase
            .from(tableName)
            .delete()
            .neq('id', '00000000-0000-0000-0000-000000000000');
        if (error) {
            throw new Error(`Error limpiando tabla "${tableName}": ${error.message}`);
        }
        console.log(`  ✓ Tabla "${tableName}" limpia.`);
    }

    // 3. Inserción por lotes (padres -> hijas) en bloques de 500
    console.log(syncMode ? '\n⚡ Sincronizando datos Día D en Supabase...' : '\n⚡ Insertando datos migrados en Supabase...');
    const categoriesToLoad = syncMode
        ? payloads.categories.map(({ image_url, ...rest }) => (image_url ? { ...rest, image_url } : rest))
        : payloads.categories;

    await insertInChunks(supabase, 'categories', categoriesToLoad, 500, { upsert: syncMode });
    await insertInChunks(supabase, 'suppliers', payloads.suppliers, 500, { upsert: syncMode });
    await insertInChunks(supabase, 'products', payloads.products, 500, { upsert: syncMode });
    await insertInChunks(supabase, 'product_batches', payloads.batches, 500, { upsert: false });
    await insertInChunks(supabase, 'sales', payloads.sales, 500, { upsert: false });
    await insertInChunks(supabase, 'sale_details', payloads.saleDetails, 500, { upsert: false });

    console.log(syncMode ? '\n✅ Sincronización Día D completada.' : '\n✅ Carga en vivo a Supabase completada.');
}

async function verifyCutover(payloads) {
    const supabase = getSupabaseClient();
    console.log('\n🔍 Verificando integridad del cutover (Local vs Supabase)...');

    const tablesToCheck = [
        { table: 'categories', expected: payloads.categories.length },
        { table: 'suppliers', expected: payloads.suppliers.length },
        { table: 'products', expected: payloads.products.length },
        { table: 'product_batches', expected: payloads.batches.length },
        { table: 'sales', expected: payloads.sales.length },
        { table: 'sale_details', expected: payloads.saleDetails.length },
    ];

    const reportRows = [];
    let hasDiscrepancy = false;

    for (const item of tablesToCheck) {
        const { count, error } = await supabase
            .from(item.table)
            .select('*', { count: 'exact', head: true });
        if (error) {
            throw new Error(`Error contando filas en "${item.table}": ${error.message}`);
        }
        const match = count === item.expected;
        if (!match) hasDiscrepancy = true;
        reportRows.push({
            entidad: item.table,
            local: item.expected,
            supabase: count,
            estado: match ? 'OK' : 'DISCREPANCIA',
        });
    }

    // Sumar total_cents paginando todas las filas de sales (evita límite de 1000 filas de PostgREST)
    let supabaseTotalCents = 0;
    let from = 0;
    const pageSize = 1000;
    while (true) {
        const { data, error } = await supabase
            .from('sales')
            .select('total_cents')
            .order('id', { ascending: true })
            .range(from, from + pageSize - 1);
        if (error) {
            throw new Error(`Error sumando total_cents en "sales": ${error.message}`);
        }
        if (!data || data.length === 0) {
            break;
        }
        for (const row of data) {
            supabaseTotalCents += Number(row.total_cents || 0);
        }
        if (data.length < pageSize) {
            break;
        }
        from += pageSize;
    }

    const expectedTotalCents = payloads.stats.totalSalesCents;
    const totalsMatch = supabaseTotalCents === expectedTotalCents;
    if (!totalsMatch) hasDiscrepancy = true;

    reportRows.push({
        entidad: 'SUM(sales.total_cents)',
        local: expectedTotalCents,
        supabase: supabaseTotalCents,
        estado: totalsMatch ? 'OK' : 'DISCREPANCIA',
    });

    console.table(reportRows);

    if (hasDiscrepancy) {
        console.error('\n❌ VEREDICTO CUTOVER: SE DETECTARON DISCREPANCIAS entre el respaldo local y Supabase.');
        throw new Error('Verificación de cutover fallida por discrepancia de conteos o totales.');
    }

    console.log('\n🎉 VEREDICTO CUTOVER: ÉXITO TOTAL (100% de conteos y suma exacta de ventas verificados).');
}

async function main() {
    try {
        if (isExportOnly) {
            console.log("Modo: Exportando desde firebase...");
            await exportFromFirebase();
        } else if (isDryRun) {
            console.log("Modo: Dry Run (auditoria local)...");
            await transformAndAudit();
        } else if (isLive) {
            console.log("Modo: Migracion Live a SupaBase...");
            const payloads = await transformAndAudit();
            await loadToSupabase(payloads, { syncMode: false });
            await verifyCutover(payloads);
        } else if (isSync) {
            console.log("Modo: Sincronizacion Dia D (Sync)...");
            const payloads = await transformAndAudit();
            await loadToSupabase(payloads, { syncMode: true });
            await verifyCutover(payloads);
        } else {
            console.log("Uso: node migrate.js [--export-only | --dry-run | --live | --sync]");
        }
    } catch (error) {
        console.error(error); process.exit(1);
    }
}

main();