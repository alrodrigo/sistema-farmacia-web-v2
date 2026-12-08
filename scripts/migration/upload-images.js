const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const sharp = require('sharp');
const { createClient } = require('@supabase/supabase-js');

dotenv.config({ path: path.resolve(__dirname, '.env') });

const BUCKET_NAME = 'store-media';
const MAX_DIMENSION = 800;
const WEBP_QUALITY = 80;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.bmp', '.tiff']);

function formatBytes(bytes) {
    const abs = Math.abs(bytes);
    if (abs >= 1024 * 1024) {
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }
    return `${(bytes / 1024).toFixed(1)} KB`;
}

function extractProductUuid(fileName) {
    const ext = path.extname(fileName).toLowerCase();
    if (!IMAGE_EXTENSIONS.has(ext)) {
        return null;
    }
    const baseName = path.basename(fileName, ext);
    const parts = baseName.split('__');
    if (parts.length < 2) {
        return null;
    }
    const candidate = parts[parts.length - 1].trim();
    return UUID_REGEX.test(candidate) ? candidate.toLowerCase() : null;
}

async function optimizeToWebp(inputBuffer) {
    return sharp(inputBuffer)
        .rotate()
        .resize(MAX_DIMENSION, MAX_DIMENSION, {
            fit: 'inside',
            withoutEnlargement: true,
        })
        .webp({ quality: WEBP_QUALITY })
        .toBuffer();
}

async function upsertPrimaryProductImageRecord(supabase, productId, publicUrl) {
    // Buscar si ya existe registro para esta misma URL
    const { data: existingRows, error: selectErr } = await supabase
        .from('product_images')
        .select('id, is_primary')
        .eq('product_id', productId)
        .eq('image_url', publicUrl)
        .limit(1);

    if (selectErr) {
        throw new Error(`Error consultando product_images: ${selectErr.message}`);
    }

    // Regla de unicidad: desmarcar cualquier otra imagen principal del producto
    const { error: resetErr } = await supabase
        .from('product_images')
        .update({ is_primary: false })
        .eq('product_id', productId);

    if (resetErr) {
        throw new Error(`Error actualizando is_primary previo en product_images: ${resetErr.message}`);
    }

    if (existingRows && existingRows.length > 0) {
        const { error: updateErr } = await supabase
            .from('product_images')
            .update({ is_primary: true, sort_order: 0 })
            .eq('id', existingRows[0].id);

        if (updateErr) {
            throw new Error(`Error actualizando registro en product_images: ${updateErr.message}`);
        }
        return 'updated';
    }

    const { error: insertErr } = await supabase
        .from('product_images')
        .insert({
            product_id: productId,
            image_url: publicUrl,
            is_primary: true,
            sort_order: 0,
        });

    if (insertErr) {
        throw new Error(`Error insertando registro en product_images: ${insertErr.message}`);
    }
    return 'inserted';
}

async function main() {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseKey) {
        throw new Error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en scripts/migration/.env');
    }

    const supabase = createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false },
    });

    const stagingDir = path.resolve(__dirname, 'images_staging');
    const uploadedDir = path.resolve(__dirname, 'images_uploaded');

    if (!fs.existsSync(stagingDir)) {
        console.log(`📂 No existe la carpeta ${stagingDir}. No hay imágenes pendientes por subir.`);
        return;
    }

    fs.mkdirSync(uploadedDir, { recursive: true });

    const allEntries = fs.readdirSync(stagingDir, { withFileTypes: true });
    const candidateFiles = allEntries
        .filter((entry) => entry.isFile())
        .map((entry) => ({
            fileName: entry.name,
            productId: extractProductUuid(entry.name),
        }))
        .filter((item) => item.productId !== null);

    if (candidateFiles.length === 0) {
        console.log(`📂 No se encontraron imágenes válidas (<nombre>__<uuid>.<ext>) en ${stagingDir}.`);
        return;
    }

    console.log(`🚀 Procesando ${candidateFiles.length} imágenes de ${stagingDir} -> bucket "${BUCKET_NAME}"...\n`);

    let uploadedCount = 0;
    let errorCount = 0;
    let totalOriginalBytes = 0;
    let totalWebpBytes = 0;
    const errors = [];

    for (let i = 0; i < candidateFiles.length; i += 1) {
        const { fileName, productId } = candidateFiles[i];
        const sourcePath = path.join(stagingDir, fileName);
        const destPath = path.join(uploadedDir, fileName);
        const storagePath = `${productId}/main.webp`;
        const progressLabel = `[${i + 1}/${candidateFiles.length}]`;

        try {
            const originalBuffer = fs.readFileSync(sourcePath);
            const webpBuffer = await optimizeToWebp(originalBuffer);

            const { error: uploadError } = await supabase.storage
                .from(BUCKET_NAME)
                .upload(storagePath, webpBuffer, {
                    upsert: true,
                    contentType: 'image/webp',
                    cacheControl: '3600',
                });

            if (uploadError) {
                throw new Error(`Storage upload falló: ${uploadError.message}`);
            }

            const { data: urlData } = supabase.storage
                .from(BUCKET_NAME)
                .getPublicUrl(storagePath);

            const publicUrl = urlData?.publicUrl;
            if (!publicUrl) {
                throw new Error('No se pudo obtener publicUrl desde Supabase Storage');
            }

            await upsertPrimaryProductImageRecord(supabase, productId, publicUrl);

            fs.renameSync(sourcePath, destPath);

            uploadedCount += 1;
            totalOriginalBytes += originalBuffer.length;
            totalWebpBytes += webpBuffer.length;

            const savedPct = originalBuffer.length > 0
                ? (((originalBuffer.length - webpBuffer.length) / originalBuffer.length) * 100).toFixed(1)
                : '0.0';

            console.log(
                `${progressLabel} ✓ ${fileName} -> ${storagePath} (${formatBytes(originalBuffer.length)} -> ${formatBytes(webpBuffer.length)}, -${savedPct}%)`
            );
        } catch (err) {
            errorCount += 1;
            errors.push({ fileName, productId, message: err.message });
            console.error(`${progressLabel} ✗ ${fileName} (${err.message})`);
        }
    }

    const totalSavedBytes = totalOriginalBytes - totalWebpBytes;
    const totalSavedPct = totalOriginalBytes > 0
        ? ((totalSavedBytes / totalOriginalBytes) * 100).toFixed(1)
        : '0.0';

    console.log('\n================================================================');
    console.log(`✅ Subida finalizada: ${uploadedCount} subidas | ${errorCount} errores`);
    console.log(`📦 Peso original total: ${formatBytes(totalOriginalBytes)}`);
    console.log(`🖼️  Peso WebP total:     ${formatBytes(totalWebpBytes)}`);
    console.log(`💾 Peso total ahorrado: ${formatBytes(totalSavedBytes)} (${totalSavedPct}%)`);
    console.log(`📂 Imágenes procesadas movidas a: ${uploadedDir}`);
    if (errors.length > 0) {
        console.log('\n⚠️  Detalle de errores:');
        errors.forEach((e, idx) => console.log(`   ${idx + 1}. ${e.fileName} (${e.productId}): ${e.message}`));
    }
    console.log('================================================================');
}

main().catch((err) => {
    console.error('❌ Error fatal:', err.message);
    process.exit(1);
});
