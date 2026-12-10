import crypto from 'node:crypto';
import { generateEmbeddingWithAi, matchLostFoundWithAi } from '../config/aiClient.js';
import { AppError } from '../middleware/errorHandler.js';
import { defaultAnimalRepository } from '../repositories/animalRepository.js';
import { defaultEmbeddingRepository } from '../repositories/embeddingRepository.js';
import { defaultLostFoundRepository } from '../repositories/lostFoundRepository.js';
import { approximateCoordinates } from '../utils/geoPrivacy.js';
import { deleteObjectFromStorage, toPublicMediaUrl, uploadImageToStorage } from '../utils/storageService.js';
import { defaultNotificationService } from './notificationService.js';

const MAX_LF_IMAGES = 6;

const ALLOWED_TRANSITIONS = {
  ACTIVE: new Set(['POSSIBLE_MATCH', 'REUNITED', 'CLOSED']),
  POSSIBLE_MATCH: new Set(['ACTIVE', 'REUNITED', 'CLOSED']),
};

export function toLostFoundDto(row, includeExact = false) {
  if (!row) return null;
  const dto = {
    id: row.id,
    animalId: row.animal_id,
    reporterId: row.reporter_id,
    reportType: row.report_type,
    name: row.animal_name || null,
    species: row.species,
    breed: row.breed || 'Unknown',
    color: row.color || 'Unknown',
    gender: row.gender || 'UNKNOWN',
    ageMonths: row.age_months ?? null,
    eventTimestamp: row.event_timestamp,
    distinguishingFeatures: row.distinguishing_features,
    additionalObservations: row.additional_observations || null,
    status: row.status,
    reunitedWithReportId: row.reunited_with_report_id || null,
    reunitedAt: row.reunited_at || null,
    distanceMeters: row.distance_meters != null ? Number(row.distance_meters) : null,
    location: {
      latitude: Number(row.public_latitude),
      longitude: Number(row.public_longitude),
      areaLabel: row.area_label,
      isApproximate: true,
    },
    reporter: {
      id: row.reporter_id,
      fullName: row.reporter_name,
      verificationStatus: row.reporter_verification_status || null,
    },
    primaryImageUrl: toPublicMediaUrl(row.primary_image_url || row.images?.[0]?.image_url || null),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (includeExact && row.exact_latitude !== undefined) {
    dto.exactLocation = {
      latitude: Number(row.exact_latitude),
      longitude: Number(row.exact_longitude),
    };
  }

  if (row.images) {
    dto.images = row.images.map((img) => ({
      id: img.id,
      imageUrl: toPublicMediaUrl(img.image_url),
      isPrimary: img.is_primary,
      uploadedAt: img.uploaded_at,
    }));
  }

  return dto;
}

export function createLostFoundService({
  lostFoundRepo = defaultLostFoundRepository,
  animalRepo = defaultAnimalRepository,
  embeddingRepo = defaultEmbeddingRepository,
  notificationService = defaultNotificationService,
  uploadImage = uploadImageToStorage,
  deleteImageObject = deleteObjectFromStorage,
  generateEmbedding = generateEmbeddingWithAi,
  matchLostFound = matchLostFoundWithAi,
} = {}) {
  return {
    async createReport(payload, currentUser) {
      const approx = approximateCoordinates(
        payload.latitude,
        payload.longitude,
        currentUser.id
      );

      const reportId = await lostFoundRepo.create({
        ...payload,
        exactLatitude: payload.latitude,
        exactLongitude: payload.longitude,
        publicLatitude: approx.latitude,
        publicLongitude: approx.longitude,
        reporterId: currentUser.id,
      });

      const oppositeType = payload.reportType === 'LOST' ? 'FOUND' : 'LOST';
      const candidates = await lostFoundRepo
        .findCandidateMatches({
          id: reportId,
          oppositeType,
          species: payload.species,
          publicLatitude: approx.latitude,
          publicLongitude: approx.longitude,
        })
        .catch(() => []);

      if (candidates.length > 0) {
        await notificationService
          .notifyUser({
            userId: currentUser.id,
            title: `Possible Nearby ${oppositeType} Match`,
            message: `${candidates.length} nearby ${oppositeType.toLowerCase()} report(s) may match. Please review manually.`,
            notificationType: 'LOST_FOUND_MATCH',
            relatedEntityType: 'LOST_FOUND_REPORT',
            relatedEntityId: reportId,
          })
          .catch(() => {});
      }

      const created = await lostFoundRepo.findByIdWithDetails(reportId, true);
      return toLostFoundDto(created, true);
    },

    async listReports(filters) {
      const result = await lostFoundRepo.findMany(filters);
      return {
        items: result.items.map((row) => toLostFoundDto(row, false)),
        pagination: result.pagination,
      };
    },

    async getReportById(id, currentUser = null) {
      const raw = await lostFoundRepo.findRawById(id);
      if (!raw) {
        throw new AppError(404, 'Lost or found report not found');
      }
      const includeExact = Boolean(
        currentUser && (currentUser.id === raw.reporter_id || currentUser.role === 'ADMIN')
      );
      const full = await lostFoundRepo.findByIdWithDetails(id, includeExact);
      return toLostFoundDto(full, includeExact);
    },

    async getCandidateMatches(id) {
      const raw = await lostFoundRepo.findRawById(id);
      if (!raw) {
        throw new AppError(404, 'Lost or found report not found');
      }
      const oppositeType = raw.report_type === 'LOST' ? 'FOUND' : 'LOST';
      const rows = await lostFoundRepo.findCandidateMatches({
        id,
        oppositeType,
        species: raw.species,
        publicLatitude: Number(raw.public_latitude),
        publicLongitude: Number(raw.public_longitude),
      });

      const queryReport = await lostFoundRepo.findByIdWithDetails(id, false);
      const queryEmbRow = await embeddingRepo.getPrimaryEmbeddingForAnimal(raw.animal_id).catch(() => null);
      const candEmbMap = await embeddingRepo
        .getEmbeddingsMapForAnimals(rows.map((r) => r.animal_id))
        .catch(() => new Map());

      const seenTags = new Set();
      if (queryEmbRow?.embedding_model) {
        seenTags.add(`${queryEmbRow.embedding_model}:${queryEmbRow.embedding_version || 'v1'}`);
      }
      for (const candEmb of candEmbMap.values()) {
        if (candEmb?.model) {
          seenTags.add(`${candEmb.model}:${candEmb.version || 'v1'}`);
        }
      }
      if (seenTags.size > 1) {
        throw new AppError(
          409,
          `Mixed embedding models detected (${Array.from(seenTags).join(', ')}). Run scripts/reembed_images.js to re-embed images cleanly.`
        );
      }

      const aiMatchRes = rows.length
        ? await matchLostFound({
            query_embedding: queryEmbRow?.embedding_vector || null,
            query_embedding_model: queryEmbRow?.embedding_model || null,
            query_embedding_version: queryEmbRow?.embedding_version || null,
            query_metadata: {
              species: queryReport?.species || raw.species,
              color: queryReport?.color || 'Unknown',
              breed: queryReport?.breed || 'Unknown',
              description: queryReport?.distinguishing_features || '',
              event_timestamp: queryReport?.event_timestamp || null,
            },
            candidates: rows.map((r) => {
              const candEmb = candEmbMap.get(r.animal_id);
              return {
                animal_id: r.animal_id,
                report_id: r.id,
                embedding: candEmb?.embedding || null,
                embedding_model: candEmb?.model || null,
                embedding_version: candEmb?.version || null,
                species: r.species,
                color: r.color || 'Unknown',
                breed: r.breed || 'Unknown',
                distance_meters: r.distance_meters != null ? Number(r.distance_meters) : null,
                event_timestamp: r.event_timestamp,
                distinguishing_features: r.distinguishing_features || '',
              };
            }),
            top_k: 10,
          })
        : { aiAvailable: true, matches: [] };

      const aiScoreByAnimalId = new Map(
        (aiMatchRes.matches || []).map((m) => [m.animal_id, m])
      );

      const items = rows.map((row) => {
        const aiMeta = aiScoreByAnimalId.get(row.animal_id);
        const fallbackScore =
          row.distance_meters != null
            ? Math.max(0.1, Number((1 - Math.min(Number(row.distance_meters), 25000) / 28000).toFixed(2)))
            : 0.5;
        return {
          ...toLostFoundDto(row, false),
          visualSimilarity: aiMeta?.visual_similarity ?? null,
          similarityScore: aiMeta ? aiMeta.combined_score : fallbackScore,
          scoreLabel: aiMeta?.score_label || 'Location & attribute similarity score (not identity probability)',
          explanation:
            aiMeta?.explanation ||
            (row.distance_meters != null
              ? `~${(Number(row.distance_meters) / 1000).toFixed(1)} km apart`
              : 'Nearby candidate report'),
        };
      });

      items.sort((a, b) => b.similarityScore - a.similarityScore);

      return {
        aiAvailable: aiMatchRes.aiAvailable,
        model: aiMatchRes.model || null,
        disclaimer:
          'Model similarity scores indicate visual/metadata closeness for human review only. PawConnect never auto-reunites animals.',
        items,
      };
    },

    async uploadImages(id, validatedImages, currentUser) {
      const raw = await lostFoundRepo.findRawById(id);
      if (!raw) {
        throw new AppError(404, 'Lost or found report not found');
      }
      if (raw.reporter_id !== currentUser.id && currentUser.role !== 'ADMIN') {
        throw new AppError(403, 'Only the reporter or an administrator can upload report photos');
      }
      const currentCount = await animalRepo.countImages(raw.animal_id);
      if (currentCount + validatedImages.length > MAX_LF_IMAGES) {
        throw new AppError(400, `A lost/found report can have at most ${MAX_LF_IMAGES} photos`);
      }

      const uploaded = [];
      const pendingEmbeddings = [];
      try {
        for (const { file, detected } of validatedImages) {
          const [stored, embRes] = await Promise.all([
            uploadImage({
              folder: 'lost-found',
              ownerId: id,
              buffer: file.buffer,
              mimeType: detected.mime,
              ext: detected.ext,
            }),
            generateEmbedding({
              buffer: file.buffer,
              filename: file.originalname,
              mimeType: detected.mime,
            }).catch(() => ({ aiAvailable: false, embedding: null })),
          ]);
          const imageSha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
          uploaded.push({ ...stored, imageSha256 });
          pendingEmbeddings.push(embRes);
        }
        const rows = await animalRepo.addImages(raw.animal_id, uploaded);
        await Promise.allSettled(
          rows.map((row, idx) => {
            const emb = pendingEmbeddings[idx];
            if (!emb?.aiAvailable || !emb.embedding) return Promise.resolve();
            return embeddingRepo.saveImageEmbedding({
              animalId: raw.animal_id,
              imageId: row.id,
              model: emb.model,
              version: emb.version,
              dimension: emb.dimension,
              vector: emb.embedding,
            });
          })
        );
        return rows.map((img) => ({
          id: img.id,
          imageUrl: toPublicMediaUrl(img.image_url),
          isPrimary: img.is_primary,
          uploadedAt: img.uploaded_at,
        }));
      } catch (err) {
        await Promise.allSettled(uploaded.map((item) => deleteImageObject(item.objectKey)));
        throw err;
      }
    },

    async updateStatus(id, { status: nextStatus, reunitedWithReportId }, currentUser) {
      const raw = await lostFoundRepo.findRawById(id);
      if (!raw) {
        throw new AppError(404, 'Lost or found report not found');
      }
      if (raw.reporter_id !== currentUser.id && currentUser.role !== 'ADMIN') {
        throw new AppError(403, 'Only the reporter or an administrator can update this report');
      }
      if (['ARCHIVED', 'REMOVED'].includes(raw.animal_status)) {
        throw new AppError(409, `Linked animal listing is ${raw.animal_status} and cannot be updated`);
      }

      const allowed = ALLOWED_TRANSITIONS[raw.status];
      if (!allowed || !allowed.has(nextStatus)) {
        throw new AppError(
          409,
          `Invalid lost/found status transition from ${raw.status} to ${nextStatus}`
        );
      }

      if (reunitedWithReportId) {
        if (nextStatus !== 'REUNITED') {
          throw new AppError(400, 'reunitedWithReportId can only be used when marking a report as REUNITED');
        }
        if (reunitedWithReportId === id) {
          throw new AppError(400, 'Cannot link a report to itself');
        }
        const counterpart = await lostFoundRepo.findRawById(reunitedWithReportId);
        if (!counterpart) {
          throw new AppError(404, 'Counterpart report not found');
        }
        if (counterpart.report_type === raw.report_type) {
          throw new AppError(400, 'Reunited counterpart report must have the opposite type (LOST vs FOUND)');
        }
        if (
          counterpart.status === 'CLOSED' ||
          ['ARCHIVED', 'REMOVED'].includes(counterpart.animal_status) ||
          (counterpart.status === 'REUNITED' &&
            counterpart.reunited_with_report_id &&
            counterpart.reunited_with_report_id !== id)
        ) {
          throw new AppError(409, 'Counterpart report is already closed or reunited with another report');
        }
      }

      await lostFoundRepo.updateStatus({
        id,
        animalId: raw.animal_id,
        status: nextStatus,
        reunitedWithReportId,
      });

      return this.getReportById(id, currentUser);
    },
  };
}

export const defaultLostFoundService = createLostFoundService();
