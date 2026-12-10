import crypto from 'node:crypto';
import {
  analyzeImageWithAi,
  detectDuplicatesWithAi,
  generateEmbeddingWithAi,
  recommendAdoptionsWithAi,
} from '../config/aiClient.js';
import { AppError } from '../middleware/errorHandler.js';
import { defaultAnimalRepository } from '../repositories/animalRepository.js';
import { defaultEmbeddingRepository } from '../repositories/embeddingRepository.js';
import { defaultPreferenceRepository } from '../repositories/preferenceRepository.js';
import { defaultReportRepository } from '../repositories/reportRepository.js';
import { defaultSavedAnimalRepository } from '../repositories/savedAnimalRepository.js';
import { scoreDuplicateCandidateLocally } from './duplicateScoring.js';
import {
  defaultAdopterPreferences,
  RECOMMENDATION_WEIGHTS,
  scoreRecommendationsLocally,
} from './recommendationScoring.js';
import { approximateCoordinates } from '../utils/geoPrivacy.js';
import { deleteObjectFromStorage, toPublicMediaUrl, uploadImageToStorage } from '../utils/storageService.js';

const MAX_IMAGES_PER_ANIMAL = 6;

const ALLOWED_ANIMAL_TRANSITIONS = {
  AVAILABLE: new Set([
    'AVAILABLE',
    'PENDING',
    'ADOPTED',
    'FOSTERED',
    'RESCUED',
    'REUNITED',
    'CLOSED',
    'ARCHIVED',
  ]),
  PENDING: new Set([
    'AVAILABLE',
    'PENDING',
    'ADOPTED',
    'FOSTERED',
    'RESCUED',
    'REUNITED',
    'CLOSED',
    'ARCHIVED',
  ]),
  FOSTERED: new Set(['AVAILABLE', 'ADOPTED', 'CLOSED', 'ARCHIVED']),
  ADOPTED: new Set(['ARCHIVED']),
  RESCUED: new Set(['CLOSED', 'ARCHIVED']),
  REUNITED: new Set(['ARCHIVED']),
  CLOSED: new Set(['ARCHIVED']),
  ARCHIVED: new Set([]),
  REMOVED: new Set([]),
};

function assertValidAnimalStatusTransition(existing, nextStatus) {
  if (existing.status === 'REMOVED') {
    throw new AppError(409, 'Removed listings cannot change status');
  }
  const allowed = ALLOWED_ANIMAL_TRANSITIONS[existing.status];
  if (!allowed || !allowed.has(nextStatus)) {
    throw new AppError(
      409,
      `Invalid listing status transition from ${existing.status} to ${nextStatus}`
    );
  }
  if (nextStatus === 'REUNITED' && !['LOST', 'FOUND'].includes(existing.listing_type)) {
    throw new AppError(400, 'Only LOST or FOUND listings can be marked REUNITED');
  }
}

export function toPublicAnimalSummaryDto(row) {
  return {
    id: row.id,
    name: row.name,
    species: row.species,
    breed: row.breed,
    ageMonths: row.age_months,
    gender: row.gender,
    size: row.size,
    color: row.color,
    description: row.description,
    healthStatus: row.health_status,
    vaccinated: row.vaccinated,
    dewormed: row.dewormed,
    sterilized: row.sterilized,
    temperament: Array.isArray(row.temperament) ? row.temperament : [],
    activityLevel: row.activity_level,
    goodWithDogs: row.good_with_dogs,
    goodWithCats: row.good_with_cats,
    goodWithKids: row.good_with_kids,
    location: {
      latitude: Number(row.public_latitude),
      longitude: Number(row.public_longitude),
      areaLabel: row.area_label,
      isApproximate: true,
    },
    distanceMeters:
      row.distance_meters !== null && row.distance_meters !== undefined
        ? Number(row.distance_meters)
        : null,
    listingType: row.listing_type,
    status: row.status,
    createdBy: row.created_by,
    primaryImageUrl: toPublicMediaUrl(row.primary_image_url || row.images?.[0]?.image_url || null),
    poster: {
      id: row.created_by,
      fullName: row.poster_full_name,
      profileImageUrl: toPublicMediaUrl(row.poster_profile_image_url || null),
      city: row.poster_city || null,
      role: row.poster_role,
      verificationStatus: row.poster_verification_status,
    },
    isSaved: Boolean(row.is_saved),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toPublicAnimalDetailDto(row) {
  return {
    ...toPublicAnimalSummaryDto(row),
    version: Number(row.version || 0),
    archivedAt: row.archived_at || null,
    images: (row.images || []).map((img) => ({
      id: img.id,
      imageUrl: toPublicMediaUrl(img.image_url),
      isPrimary: img.is_primary,
      aiSpeciesSuggestion: img.ai_species_suggestion ?? null,
      aiConfidence: img.ai_confidence ?? null,
      qualityAcceptable: img.quality_acceptable ?? null,
      qualityMessage: img.quality_message ?? null,
      uploadedAt: img.uploaded_at,
    })),
  };
}

function assertOwnershipOrAdmin(rawAnimal, currentUser) {
  if (!rawAnimal) {
    throw new AppError(404, 'Animal listing not found');
  }
  if (rawAnimal.created_by !== currentUser.id && currentUser.role !== 'ADMIN') {
    throw new AppError(403, 'You do not have permission to modify this listing');
  }
}

export function createAnimalService({
  animalRepo = defaultAnimalRepository,
  embeddingRepo = defaultEmbeddingRepository,
  prefRepo = defaultPreferenceRepository,
  savedRepo = defaultSavedAnimalRepository,
  reportRepo = defaultReportRepository,
  uploadImage = uploadImageToStorage,
  deleteImageObject = deleteObjectFromStorage,
  analyzeImage = analyzeImageWithAi,
  generateEmbedding = generateEmbeddingWithAi,
  detectDuplicates = detectDuplicatesWithAi,
  recommendAdoptions = recommendAdoptionsWithAi,
} = {}) {
  return {
    async createListing(payload, currentUser) {
      const approx = approximateCoordinates(
        payload.latitude,
        payload.longitude,
        currentUser.id
      );

      const created = await animalRepo.create({
        ...payload,
        exactLatitude: payload.latitude,
        exactLongitude: payload.longitude,
        publicLatitude: approx.latitude,
        publicLongitude: approx.longitude,
        createdBy: currentUser.id,
      });

      return toPublicAnimalDetailDto(created);
    },

    async listListings(filters, viewerId = null) {
      const result = await animalRepo.findMany(filters, viewerId);
      return {
        items: result.items.map(toPublicAnimalSummaryDto),
        pagination: result.pagination,
      };
    },

    async getListingById(id, viewerId = null) {
      const row = await animalRepo.findByIdWithDetails(id, viewerId);
      if (!row || row.status === 'REMOVED') {
        throw new AppError(404, 'Animal listing not found');
      }
      if (row.status === 'ARCHIVED' && row.created_by !== viewerId) {
        throw new AppError(404, 'Animal listing not found');
      }
      return toPublicAnimalDetailDto(row);
    },

    async updateListing(id, payload, currentUser) {
      const existing = await animalRepo.findRawById(id);
      assertOwnershipOrAdmin(existing, currentUser);

      const updateData = { ...payload };
      if (payload.latitude !== undefined && payload.longitude !== undefined) {
        const approx = approximateCoordinates(payload.latitude, payload.longitude, id);
        updateData.exactLatitude = payload.latitude;
        updateData.exactLongitude = payload.longitude;
        updateData.publicLatitude = approx.latitude;
        updateData.publicLongitude = approx.longitude;
      }

      const updated = await animalRepo.update(id, updateData, currentUser.id);
      return toPublicAnimalDetailDto(updated);
    },

    async archiveListing(id, currentUser) {
      const existing = await animalRepo.findRawById(id);
      assertOwnershipOrAdmin(existing, currentUser);
      assertValidAnimalStatusTransition(existing, 'ARCHIVED');
      const updated = await animalRepo.updateStatus(id, 'ARCHIVED', currentUser.id);
      return toPublicAnimalDetailDto(updated);
    },

    async updateListingStatus(id, status, currentUser) {
      const existing = await animalRepo.findRawById(id);
      assertOwnershipOrAdmin(existing, currentUser);
      assertValidAnimalStatusTransition(existing, status);
      const updated = await animalRepo.updateStatus(id, status, currentUser.id);
      return toPublicAnimalDetailDto(updated);
    },

    async uploadListingImages(id, validatedImages, currentUser) {
      const existing = await animalRepo.findRawById(id);
      assertOwnershipOrAdmin(existing, currentUser);

      const currentCount = await animalRepo.countImages(id);
      if (currentCount + validatedImages.length > MAX_IMAGES_PER_ANIMAL) {
        throw new AppError(
          400,
          `A listing can have at most ${MAX_IMAGES_PER_ANIMAL} images (currently has ${currentCount})`
        );
      }

      const uploaded = [];
      const pendingEmbeddings = [];
      try {
        for (const { file, detected } of validatedImages) {
          const [stored, aiAnalysis, embResult] = await Promise.all([
            uploadImage({
              folder: 'animals',
              ownerId: id,
              buffer: file.buffer,
              mimeType: detected.mime,
              ext: detected.ext,
            }),
            analyzeImage({
              buffer: file.buffer,
              filename: file.originalname,
              mimeType: detected.mime,
            }).catch(() => ({ aiAvailable: false, classification: null, quality: null })),
            generateEmbedding({
              buffer: file.buffer,
              filename: file.originalname,
              mimeType: detected.mime,
            }).catch(() => ({ aiAvailable: false, embedding: null })),
          ]);

          const imageSha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
          uploaded.push({
            ...stored,
            imageSha256,
            aiSpeciesSuggestion: aiAnalysis.classification?.species ?? null,
            aiConfidence: aiAnalysis.classification?.confidence ?? null,
            qualityAcceptable: aiAnalysis.quality?.is_acceptable ?? null,
            qualityMessage: aiAnalysis.quality?.message ?? null,
          });
          pendingEmbeddings.push(embResult);
        }
        const rows = await animalRepo.addImages(id, uploaded);
        await Promise.allSettled(
          rows.map((row, idx) => {
            const emb = pendingEmbeddings[idx];
            if (!emb?.aiAvailable || !emb.embedding) return Promise.resolve();
            return embeddingRepo.saveImageEmbedding({
              animalId: id,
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
          aiSpeciesSuggestion: img.ai_species_suggestion ?? null,
          aiConfidence: img.ai_confidence ?? null,
          qualityAcceptable: img.quality_acceptable ?? null,
          qualityMessage: img.quality_message ?? null,
          uploadedAt: img.uploaded_at,
        }));
      } catch (err) {
        await Promise.allSettled(uploaded.map((item) => deleteImageObject(item.objectKey)));
        throw err;
      }
    },

    async analyzeImageSuggestion(file, detectedImage) {
      return analyzeImage({
        buffer: file.buffer,
        filename: file.originalname,
        mimeType: detectedImage.mime,
      });
    },

    async checkDuplicateListings(payload, file, detectedImage) {
      const latitude = Number(payload.latitude);
      const longitude = Number(payload.longitude);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        throw new AppError(400, 'Valid latitude and longitude are required');
      }

      const candidates = await embeddingRepo.findNearbyAnimalCandidates({
        species: payload.species || 'UNKNOWN',
        latitude,
        longitude,
        radiusMeters: 5000,
        excludeAnimalId: payload.excludeAnimalId || null,
      });

      if (candidates.length === 0) {
        return { aiAvailable: true, potentialDuplicates: [] };
      }

      const queryImageSha256 = file?.buffer
        ? crypto.createHash('sha256').update(file.buffer).digest('hex')
        : null;

      let queryEmbedding = null;
      let queryEmbeddingModel = null;
      let queryEmbeddingVersion = null;
      if (file && detectedImage) {
        const embRes = await generateEmbedding({
          buffer: file.buffer,
          filename: file.originalname,
          mimeType: detectedImage.mime,
        });
        if (embRes.aiAvailable && embRes.embedding) {
          queryEmbedding = embRes.embedding;
          queryEmbeddingModel = embRes.model || null;
          queryEmbeddingVersion = embRes.version || null;
        }
      }

      const candidateModels = new Set(
        candidates
          .filter((c) => Array.isArray(c.embedding_vector) && c.embedding_model)
          .map((c) => `${c.embedding_model}:${c.embedding_version || 'v1'}`)
      );
      if (candidateModels.size > 1) {
        throw new AppError(
          409,
          `Mixed embedding models detected (${Array.from(candidateModels).join(', ')}). Run scripts/reembed_images.js to align stored embeddings.`
        );
      }
      if (queryEmbeddingModel && candidateModels.size === 1) {
        const expectedTag = `${queryEmbeddingModel}:${queryEmbeddingVersion || 'v1'}`;
        const existingTag = Array.from(candidateModels)[0];
        if (existingTag !== expectedTag) {
          throw new AppError(
            409,
            `Embedding model mismatch: query uses ${expectedTag} but stored candidates use ${existingTag}. Run scripts/reembed_images.js to re-embed images.`
          );
        }
      }

      const queryMeta = {
        name: payload.name || '',
        species: payload.species || 'UNKNOWN',
        color: payload.color || 'Unknown',
        breed: payload.breed || 'Unknown',
        description: payload.description || '',
      };

      const aiDupRes = await detectDuplicates({
        query_embedding: queryEmbedding,
        query_embedding_model: queryEmbeddingModel,
        query_embedding_version: queryEmbeddingVersion,
        query_metadata: queryMeta,
        candidates: candidates.map((c) => ({
          animal_id: c.id,
          name: c.name || '',
          embedding: c.embedding_vector || null,
          embedding_model: c.embedding_model || null,
          embedding_version: c.embedding_version || null,
          species: c.species,
          color: c.color,
          breed: c.breed,
          description: c.description,
          distance_meters: c.distance_meters != null ? Number(c.distance_meters) : null,
        })),
        threshold: queryEmbedding ? 0.68 : 0.45,
      });

      const byId = new Map(candidates.map((c) => [c.id, c]));
      const mergedByAnimalId = new Map();

      if (aiDupRes.aiAvailable) {
        for (const d of aiDupRes.potentialDuplicates || []) {
          mergedByAnimalId.set(d.animal_id, d);
        }
      }

      // Always check exact photo SHA-256 hashes and local name/breed/color/distance fallback
      // when AI is offline or a stored candidate has no embedding vector.
      for (const c of candidates) {
        const localMatch = scoreDuplicateCandidateLocally(queryMeta, c, {
          queryImageSha256,
          threshold: 0.45,
        });
        if (!localMatch) continue;

        const existing = mergedByAnimalId.get(c.id);
        const canAddLocally =
          !aiDupRes.aiAvailable ||
          localMatch.visual_similarity === 1.0 ||
          !Array.isArray(c.embedding_vector);

        if (!existing && canAddLocally) {
          mergedByAnimalId.set(c.id, localMatch);
        } else if (existing && localMatch.similarity_score > existing.similarity_score) {
          mergedByAnimalId.set(c.id, {
            ...existing,
            similarity_score: localMatch.similarity_score,
            visual_similarity: existing.visual_similarity ?? localMatch.visual_similarity,
            reasons: Array.from(new Set([...localMatch.reasons, ...(existing.reasons || [])])),
          });
        }
      }

      const duplicateEntries = Array.from(mergedByAnimalId.values())
        .sort((a, b) => (b.similarity_score || 0) - (a.similarity_score || 0))
        .slice(0, 5)
        .map((d) => {
          const c = byId.get(d.animal_id);
          if (!c) return null;
          return {
            animalId: c.id,
            name: c.name,
            species: c.species,
            breed: c.breed,
            color: c.color,
            listingType: c.listing_type,
            areaLabel: c.area_label,
            distanceMeters: c.distance_meters != null ? Number(c.distance_meters) : null,
            primaryImageUrl: toPublicMediaUrl(c.primary_image_url || null),
            createdBy: c.created_by,
            posterName: c.poster_name,
            similarityScore: d.similarity_score,
            visualSimilarity: d.visual_similarity ?? null,
            reasons: d.reasons || [],
          };
        })
        .filter(Boolean);

      return {
        aiAvailable: aiDupRes.aiAvailable,
        warning:
          duplicateEntries.length > 0
            ? 'This animal may already have been reported nearby.'
            : null,
        potentialDuplicates: duplicateEntries,
      };
    },

    async deleteListingImage(id, imageId, currentUser) {
      const existing = await animalRepo.findRawById(id);
      assertOwnershipOrAdmin(existing, currentUser);

      const deleted = await animalRepo.deleteImage(id, imageId);
      if (!deleted) {
        throw new AppError(404, 'Image not found on this listing');
      }
      await deleteImageObject(deleted.object_key).catch(() => {});
      return { message: 'Image removed' };
    },

    async setPrimaryImage(id, imageId, currentUser) {
      const existing = await animalRepo.findRawById(id);
      assertOwnershipOrAdmin(existing, currentUser);

      const updated = await animalRepo.setPrimaryImage(id, imageId);
      if (!updated) {
        throw new AppError(404, 'Image not found on this listing');
      }
      return { message: 'Primary image updated' };
    },

    async saveAnimal(userId, animalId) {
      const existing = await animalRepo.findRawById(animalId);
      if (!existing || existing.status === 'REMOVED' || existing.status === 'ARCHIVED') {
        throw new AppError(404, 'Animal listing not found');
      }
      await savedRepo.save(userId, animalId);
      return { saved: true };
    },

    async unsaveAnimal(userId, animalId) {
      await savedRepo.unsave(userId, animalId);
      return { saved: false };
    },

    async getSavedAnimals(userId, pagination) {
      const res = await savedRepo.findByUser(userId, pagination);
      return {
        items: res.items.map(toPublicAnimalSummaryDto),
        pagination: res.pagination,
      };
    },

    async reportListing(animalId, { reason, description }, currentUser) {
      const existing = await animalRepo.findRawById(animalId);
      if (!existing || existing.status === 'REMOVED') {
        throw new AppError(404, 'Animal listing not found');
      }
      if (existing.created_by === currentUser.id) {
        throw new AppError(400, 'You cannot report your own listing');
      }
      return reportRepo.createListingReport({
        reporterId: currentUser.id,
        animalId,
        reason,
        description,
      });
    },

    async getRecommendedAdoptions(userId, limit = 12) {
      const savedPrefs = await prefRepo.findByUserId(userId);
      const prefs = savedPrefs || defaultAdopterPreferences(userId);
      const candidates = await prefRepo.findAdoptionCandidates({
        userLatitude: prefs.latitude,
        userLongitude: prefs.longitude,
        excludeUserId: userId,
        limit: 80,
      });

      if (candidates.length === 0) {
        return {
          aiAvailable: true,
          hasSavedPreferences: Boolean(savedPrefs),
          weights: RECOMMENDATION_WEIGHTS,
          disclaimer:
            'Recommendation score is a matching aid based on weighted preferences; humans always make adoption decisions.',
          preferences: prefs,
          items: [],
        };
      }

      const aiPayload = {
        preferences: {
          preferred_species: prefs.preferredSpecies,
          preferred_size: prefs.preferredSize,
          min_age_months: prefs.minAgeMonths,
          max_age_months: prefs.maxAgeMonths,
          living_environment: prefs.livingEnvironment,
          activity_level: prefs.activityLevel,
          has_other_pets: prefs.hasOtherPets,
          has_dogs: prefs.hasDogs,
          has_cats: prefs.hasCats,
          has_children: prefs.hasChildren,
          pet_experience: prefs.petExperience,
          preferred_distance_km: prefs.preferredDistanceKm,
        },
        candidates: candidates.map((c) => ({
          animal_id: c.id,
          name: c.name,
          species: c.species,
          size: c.size,
          age_months: c.age_months,
          activity_level: c.activity_level,
          good_with_dogs: c.good_with_dogs,
          good_with_cats: c.good_with_cats,
          good_with_kids: c.good_with_kids,
          distance_km: c.distance_km != null ? Number(c.distance_km) : null,
        })),
        limit: Math.min(Math.max(Number(limit) || 12, 1), 50),
      };

      const aiRes = await recommendAdoptions(aiPayload);
      const scoredSource = aiRes.aiAvailable
        ? aiRes
        : scoreRecommendationsLocally(prefs, candidates, aiPayload.limit);

      const byId = new Map(candidates.map((c) => [c.id, c]));
      const items = scoredSource.recommendations
        .map((rec) => {
          const animal = byId.get(rec.animal_id);
          if (!animal) return null;
          return {
            animalId: animal.id,
            name: animal.name,
            species: animal.species,
            breed: animal.breed,
            ageMonths: animal.age_months,
            gender: animal.gender,
            size: animal.size,
            color: animal.color,
            activityLevel: animal.activity_level,
            vaccinated: animal.vaccinated,
            sterilized: animal.sterilized,
            areaLabel: animal.area_label,
            distanceKm: animal.distance_km != null ? Number(animal.distance_km) : null,
            primaryImageUrl: toPublicMediaUrl(animal.primary_image_url || null),
            posterName: animal.poster_name,
            posterRole: animal.poster_role,
            matchScore: rec.match_score,
            reasons: rec.reasons || [],
            scoreBreakdown: rec.score_breakdown || null,
          };
        })
        .filter(Boolean);

      return {
        aiAvailable: aiRes.aiAvailable,
        hasSavedPreferences: Boolean(savedPrefs),
        weights: scoredSource.weights || RECOMMENDATION_WEIGHTS,
        disclaimer: scoredSource.disclaimer,
        preferences: prefs,
        items,
      };
    },
  };
}

export const defaultAnimalService = createAnimalService();
