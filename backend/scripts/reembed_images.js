import { GetObjectCommand } from '@aws-sdk/client-s3';
import { fetchAiHealth, generateEmbeddingWithAi } from '../src/config/aiClient.js';
import { pool } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { s3Client } from '../src/config/storage.js';
import { defaultEmbeddingRepository } from '../src/repositories/embeddingRepository.js';

const dryRun = process.argv.includes('--dry-run');
const force = process.argv.includes('--force');

async function streamToBuffer(body) {
  if (Buffer.isBuffer(body)) return body;
  if (typeof body?.transformToByteArray === 'function') {
    return Buffer.from(await body.transformToByteArray());
  }
  const chunks = [];
  for await (const chunk of body) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function main() {
  try {
    const [imagesCountRes, embCountRes, breakdownRes] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS total FROM animal_images'),
      pool.query('SELECT COUNT(*)::int AS total FROM animal_embeddings'),
      pool.query(
        `SELECT embedding_model, embedding_version, COUNT(*)::int AS count
         FROM animal_embeddings
         GROUP BY embedding_model, embedding_version
         ORDER BY embedding_model, embedding_version`
      ),
    ]);

    const totalImages = imagesCountRes.rows[0]?.total || 0;
    const totalEmbeddings = embCountRes.rows[0]?.total || 0;

    console.log(
      JSON.stringify(
        {
          dryRun,
          force,
          animal_images_count: totalImages,
          animal_embeddings_count: totalEmbeddings,
          existing_embeddings_by_model: breakdownRes.rows,
        },
        null,
        2
      )
    );

    if (dryRun) {
      return;
    }

    const aiHealth = await fetchAiHealth();
    const targetSpec = aiHealth?.models_loaded?.embedding;
    if (!targetSpec?.model || !targetSpec?.version) {
      throw new Error('AI /health did not return active models_loaded.embedding metadata');
    }

    const rowsRes = await pool.query(
      `SELECT ai.id AS image_id, ai.animal_id, ai.object_key, ai.image_url
       FROM animal_images ai
       WHERE $1::boolean = TRUE
          OR NOT EXISTS (
            SELECT 1 FROM animal_embeddings ae
            WHERE ae.image_id = ai.id
              AND ae.embedding_model = $2
              AND ae.embedding_version = $3
          )
       ORDER BY ai.uploaded_at ASC`,
      [force, targetSpec.model, targetSpec.version]
    );

    let processed = 0;
    let failed = 0;

    for (const row of rowsRes.rows) {
      try {
        let buffer;
        if (
          /^https?:\/\//i.test(row.image_url || '') &&
          (env.storage.provider === 'cloudinary' || String(row.object_key || '').includes(':'))
        ) {
          const res = await fetch(row.image_url);
          if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${row.image_url}`);
          buffer = Buffer.from(await res.arrayBuffer());
        } else {
          const obj = await s3Client.send(
            new GetObjectCommand({
              Bucket: env.storage.bucket,
              Key: row.object_key,
            })
          );
          buffer = await streamToBuffer(obj.Body);
        }
        const urlExtMatch = /\.([a-z0-9]{3,4})(?:\?|$)/i.exec(row.image_url || '');
        const ext = urlExtMatch?.[1]?.toLowerCase() || row.object_key.split('.').pop()?.toLowerCase() || 'jpg';
        const mimeType =
          ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

        const embRes = await generateEmbeddingWithAi({
          buffer,
          filename: `${row.image_id}.${ext}`,
          mimeType,
          timeoutMs: 30000,
        });

        if (!embRes.aiAvailable || !embRes.embedding) {
          throw new Error(embRes.fallbackReason || 'AI embedding call failed');
        }

        await defaultEmbeddingRepository.saveImageEmbedding({
          animalId: row.animal_id,
          imageId: row.image_id,
          model: embRes.model,
          version: embRes.version,
          dimension: embRes.dimension,
          vector: embRes.embedding,
        });
        processed += 1;
      } catch (err) {
        failed += 1;
        console.error(`Failed image ${row.image_id} (${row.object_key}): ${err.message}`);
      }
    }

    console.log(
      JSON.stringify(
        {
          target_model: targetSpec.model,
          target_version: targetSpec.version,
          candidates_to_reembed: rowsRes.rows.length,
          already_up_to_date_skipped: totalImages - rowsRes.rows.length,
          processed,
          failed,
        },
        null,
        2
      )
    );

    if (failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    await pool.end();
  }
}

void main();
