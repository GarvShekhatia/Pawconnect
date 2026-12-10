import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createAnimalService } from '../src/services/animalService.js';

describe('Duplicate listing detection fallback & exact photo SHA-256 matching', () => {
  it('flags duplicate listings by same name, proximity, and exact photo hash even when AI service is offline', async () => {
    const samePhoto = Buffer.from('identical-coco-golden-retriever-bytes');
    const expectedHash = crypto.createHash('sha256').update(samePhoto).digest('hex');

    const embeddingRepo = {
      async findNearbyAnimalCandidates() {
        return [
          {
            id: 'animal-coco-1',
            name: 'coco',
            species: 'DOG',
            breed: 'indie',
            color: 'golden',
            description: 'coco is a golden retriever male dog in raja park',
            listing_type: 'LOST',
            area_label: 'raja park, jaipur',
            created_by: 'user-1',
            poster_name: 'Dimpy Tanwar',
            distance_meters: 120,
            primary_image_url: 'https://res.cloudinary.com/demo/image/upload/coco.jpg',
            image_hashes: [expectedHash],
            embedding_model: null,
            embedding_version: null,
            embedding_vector: null,
          },
        ];
      },
    };

    const offlineService = createAnimalService({
      embeddingRepo,
      generateEmbedding: async () => ({ aiAvailable: false, embedding: null }),
      detectDuplicates: async () => ({ aiAvailable: false, potentialDuplicates: [] }),
    });

    const result = await offlineService.checkDuplicateListings(
      {
        name: 'coco',
        species: 'DOG',
        breed: 'golder retriever',
        color: 'Unknown',
        description: 'golder retirever',
        latitude: 26.8982,
        longitude: 75.8292,
      },
      { buffer: samePhoto, originalname: 'coco.jpg' },
      { mime: 'image/jpeg', ext: 'jpg' }
    );

    expect(result.aiAvailable).toBe(false);
    expect(result.warning).toMatch(/already have been reported nearby/i);
    expect(result.potentialDuplicates).toHaveLength(1);
    expect(result.potentialDuplicates[0].animalId).toBe('animal-coco-1');
    expect(result.potentialDuplicates[0].similarityScore).toBe(1);
    expect(result.potentialDuplicates[0].reasons).toContain('Identical photo already uploaded');
  });

  it('still catches name + nearby match when candidate has no saved image hash or embedding (AI online or offline)', async () => {
    const embeddingRepo = {
      async findNearbyAnimalCandidates() {
        return [
          {
            id: 'animal-coco-legacy',
            name: 'Coco',
            species: 'DOG',
            breed: 'Golden Retriever',
            color: 'Unknown',
            description: 'Lost near Raja Park',
            listing_type: 'LOST',
            area_label: 'Raja Park, Jaipur',
            created_by: 'user-1',
            poster_name: 'Dimpy Tanwar',
            distance_meters: 400,
            primary_image_url: null,
            image_hashes: [],
            embedding_model: null,
            embedding_version: null,
            embedding_vector: null,
          },
        ];
      },
    };

    const serviceWithAiOnline = createAnimalService({
      embeddingRepo,
      generateEmbedding: async () => ({
        aiAvailable: true,
        embedding: Array.from({ length: 384 }, () => 0.05),
        dimension: 384,
        model: 'dinov2-small',
        version: 'v1',
      }),
      detectDuplicates: async () => ({
        aiAvailable: true,
        model: 'dinov2-small',
        version: 'v1',
        potentialDuplicates: [], // AI returned empty because stored candidate had no embedding
      }),
    });

    const result = await serviceWithAiOnline.checkDuplicateListings(
      {
        name: 'coco',
        species: 'DOG',
        breed: 'Unknown',
        color: 'Unknown',
        description: 'golder retirever',
        latitude: 26.8982,
        longitude: 75.8292,
      },
      null,
      null
    );

    expect(result.aiAvailable).toBe(true);
    expect(result.potentialDuplicates).toHaveLength(1);
    expect(result.potentialDuplicates[0].animalId).toBe('animal-coco-legacy');
    expect(result.potentialDuplicates[0].reasons.some((r) => /Same animal name/i.test(r))).toBe(true);
  });
});
