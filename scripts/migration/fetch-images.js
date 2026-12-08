const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '.env') });

const SERPER_ENDPOINT = 'https://google.serper.dev/images';
const REQUEST_TIMEOUT_MS = 8000;
const RATE_DELAY_MS = 200;
const MIN_IMAGE_BYTES = 5 * 1024; // 5 KB

const BLOCKED_DOMAINS = [
    'lookaside.fbsbx.com',
    'lookaside.instagram.com',
    'facebook.com',
    'fbcdn.net',
    'instagram.com',
    'tiktok.com',
    'shutterstock.com',
    'istockphoto.com',
    'alamy.com',
    'dreamstime.com',
    '123rf.com',
    'depositphotos.com',
    'gettyimages.com',
];

function parseLimitFlag() {
    const eqArg = process.argv.find((arg) => arg.startsWith('--limit='));
    if (eqArg) {
        const val = parseInt(eqArg.split('=')[1], 10);
        if (!Number.isFinite(val) || val <= 0) {
            throw new Error(`Valor inválido para --limit: "${eqArg}"`);
        }
        return val;
    }
    const idx = process.argv.indexOf('--limit');
    if (idx !== -1 && process.argv[idx + 1]) {
        const val = parseInt(process.argv[idx + 1], 10);
        if (!Number.isFinite(val) || val <= 0) {
            throw new Error(`Valor inválido para --limit: "${process.argv[idx + 1]}"`);
        }
        return val;
    }
    return null;
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeFileName(name) {
    const normalized = String(name || 'producto')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    const sliced = normalized.slice(0, 40).replace(/_+$/g, '');
    return sliced || 'producto';
}

function isAllowedImageUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    let parsed;
    try {
        parsed = new URL(rawUrl);
    } catch {
        return false;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return false;
    }
    const hostname = parsed.hostname.toLowerCase();
    return !BLOCKED_DOMAINS.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

function detectImageExtension(buffer, contentType = '', url = '') {
    if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        return 'jpg';
    }
    if (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
    ) {
        return 'png';
    }
    if (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
        return 'webp';
    }
    if (buffer.length >= 4 && buffer.subarray(0, 3).toString('ascii') === 'GIF') {
        return 'gif';
    }

    const ct = contentType.toLowerCase();
    if (ct.includes('image/jpeg') || ct.includes('image/jpg')) return 'jpg';
    if (ct.includes('image/png')) return 'png';
    if (ct.includes('image/webp')) return 'webp';
    if (ct.includes('image/gif')) return 'gif';
    if (ct.includes('image/avif')) return 'avif';

    // Si parece HTML/texto y no tiene magic bytes de imagen, descartar
    const headText = buffer.subarray(0, 64).toString('utf8').trim().toLowerCase();
    if (headText.startsWith('<!doctype') || headText.startsWith('<html') || headText.startsWith('<svg')) {
        return null;
    }

    const urlMatch = url.toLowerCase().match(/\.(jpe?g|png|webp|gif|avif)(?:[?#]|$)/);
    if (urlMatch) {
        return urlMatch[1] === 'jpeg' ? 'jpg' : urlMatch[1];
    }

    return null;
}

async function searchSerperImages(apiKey, productName) {
    const query = `${productName} farmacia`;
    const response = await fetch(SERPER_ENDPOINT, {
        method: 'POST',
        headers: {
            'X-API-KEY': apiKey,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            q: query,
            gl: 'bo',
            hl: 'es',
            num: 3,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        throw new Error(`Serper HTTP ${response.status}: ${errorText.slice(0, 200)}`);
    }

    const data = await response.json();
    return {
        query,
        candidates: Array.isArray(data.images) ? data.images : [],
    };
}

async function downloadValidImage(candidates) {
    for (const candidate of candidates) {
        const url = candidate?.imageUrl;
        if (!isAllowedImageUrl(url)) {
            continue;
        }

        try {
            const response = await fetch(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                    'Accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
                },
                redirect: 'follow',
                signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
            });

            if (!response.ok) {
                continue;
            }

            const contentType = response.headers.get('content-type') || '';
            if (contentType && !contentType.toLowerCase().startsWith('image/')) {
                continue;
            }
            if (contentType.toLowerCase().includes('svg')) {
                continue;
            }

            const arrayBuffer = await response.arrayBuffer();
            const buffer = Buffer.from(arrayBuffer);
            if (buffer.length < MIN_IMAGE_BYTES) {
                continue;
            }

            const ext = detectImageExtension(buffer, contentType, url);
            if (!ext) {
                continue;
            }

            return { buffer, ext, sourceUrl: url };
        } catch {
            // Probar el siguiente candidato si falla timeout o red
        }
    }
    return null;
}

function loadJsonFile(filePath, required = true) {
    if (!fs.existsSync(filePath)) {
        if (required) {
            throw new Error(`Archivo requerido no encontrado: ${filePath}`);
        }
        return null;
    }
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function buildPrioritizedProducts() {
    const cacheDir = path.resolve(__dirname, 'backup_cache');
    const products = loadJsonFile(path.join(cacheDir, 'products.json'));
    const sales = loadJsonFile(path.join(cacheDir, 'sales.json'));
    const idMap = loadJsonFile(path.resolve(__dirname, 'migration_id_map.json'));

    const soldQtyByFirebaseId = new Map();
    for (const sale of sales) {
        if (sale.status === 'anulada' || sale.status === 'cancelled') {
            continue;
        }
        const items = Array.isArray(sale.items) ? sale.items : [];
        for (const item of items) {
            const prodId = item.product_id || item.id || item.codigo;
            if (!prodId) continue;
            const qty = Math.max(0, parseInt(item.quantity ?? item.cantidad ?? 0, 10) || 0);
            soldQtyByFirebaseId.set(prodId, (soldQtyByFirebaseId.get(prodId) || 0) + qty);
        }
    }

    const mappedProducts = [];
    let missingFromMap = 0;

    for (const p of products) {
        const uuid = idMap[`products:${p.id}`];
        if (!uuid) {
            missingFromMap += 1;
            continue;
        }
        const name = String(p.name || p.nombre || '').trim();
        if (!name) continue;

        mappedProducts.push({
            firebaseId: p.id,
            uuid,
            name,
            soldQty: soldQtyByFirebaseId.get(p.id) || 0,
            stock: parseInt(p.current_stock ?? p.stock ?? 0, 10) || 0,
        });
    }

    if (missingFromMap > 0) {
        console.warn(`⚠️  ${missingFromMap} productos no tenían UUID en migration_id_map.json (ejecuta node migrate.js --dry-run si faltan).`);
    }

    mappedProducts.sort((a, b) => {
        if (b.soldQty !== a.soldQty) return b.soldQty - a.soldQty;
        if (b.stock !== a.stock) return b.stock - a.stock;
        return a.name.localeCompare(b.name);
    });

    return mappedProducts;
}

async function main() {
    const serperApiKey = process.env.SERPER_API_KEY;
    if (!serperApiKey) {
        throw new Error('Falta SERPER_API_KEY en scripts/migration/.env');
    }

    const limit = parseLimitFlag();
    const stagingDir = path.resolve(__dirname, 'images_staging');
    const progressPath = path.resolve(__dirname, 'images_progress.json');

    fs.mkdirSync(stagingDir, { recursive: true });
    const progress = loadJsonFile(progressPath, false) || {};
    const existingFiles = fs.readdirSync(stagingDir);

    const prioritized = buildPrioritizedProducts();
    const pending = [];
    let skippedCount = 0;

    for (const item of prioritized) {
        const alreadyInStaging = existingFiles.some((fileName) => fileName.includes(item.uuid));
        const alreadyInProgress = Boolean(progress[item.uuid]);
        if (alreadyInStaging || alreadyInProgress) {
            skippedCount += 1;
            continue;
        }
        pending.push(item);
    }

    const batch = limit ? pending.slice(0, limit) : pending;
    console.log(`📦 Productos totales: ${prioritized.length} | Omitidos (caché/progreso): ${skippedCount} | Pendientes: ${pending.length}`);
    console.log(`🚀 Procesando tanda de ${batch.length} productos${limit ? ` (--limit=${limit})` : ''}...\n`);

    if (batch.length === 0) {
        console.log('No hay productos pendientes por procesar.');
        return;
    }

    let downloadedCount = 0;
    let failedCount = 0;

    for (let i = 0; i < batch.length; i += 1) {
        const item = batch[i];
        const labelIndex = `[${i + 1}/${batch.length}]`;

        try {
            const { query, candidates } = await searchSerperImages(serperApiKey, item.name);
            const result = await downloadValidImage(candidates);

            if (result) {
                const cleanName = sanitizeFileName(item.name);
                const fileName = `${cleanName}__${item.uuid}.${result.ext}`;
                const filePath = path.join(stagingDir, fileName);
                fs.writeFileSync(filePath, result.buffer);

                progress[item.uuid] = {
                    status: 'downloaded',
                    name: item.name,
                    soldQty: item.soldQty,
                    fileName,
                    sourceUrl: result.sourceUrl,
                    query,
                    bytes: result.buffer.length,
                    updatedAt: new Date().toISOString(),
                };
                downloadedCount += 1;
                console.log(`${labelIndex} ✓ ${item.name} (vendidos: ${item.soldQty}) -> ${fileName}`);
            } else {
                progress[item.uuid] = {
                    status: 'not_found',
                    name: item.name,
                    soldQty: item.soldQty,
                    query,
                    updatedAt: new Date().toISOString(),
                };
                failedCount += 1;
                console.log(`${labelIndex} ✗ ${item.name} (sin imagen válida >= 5 KB)`);
            }
        } catch (err) {
            progress[item.uuid] = {
                status: 'error',
                name: item.name,
                soldQty: item.soldQty,
                error: err.message,
                updatedAt: new Date().toISOString(),
            };
            failedCount += 1;
            console.log(`${labelIndex} ✗ ${item.name} (error: ${err.message})`);
        }

        fs.writeFileSync(progressPath, JSON.stringify(progress, null, 2), 'utf8');

        if (i < batch.length - 1) {
            await sleep(RATE_DELAY_MS);
        }
    }

    console.log('\n================================================================');
    console.log(`✅ Tanda finalizada: ${downloadedCount} descargadas | ${failedCount} sin imagen/error | ${skippedCount} omitidas`);
    console.log(`📂 Carpeta de revisión: ${stagingDir}`);
    console.log(`📝 Registro de progreso: ${progressPath}`);
    console.log('================================================================');
}

main().catch((err) => {
    console.error('❌ Error fatal:', err.message);
    process.exit(1);
});
