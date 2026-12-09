import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { createAnimalService } from '../src/services/animalService.js';
import { signAccessToken } from '../src/utils/jwt.js';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=',
  'base64'
);

describe('Phase 8 Adopter Preferences, Weighted Recommendations, Suggest-Info, and Admin Analytics (Real PostgreSQL)', () => {
  it('saves preferences, ranks recommendations via AI + offline fallback, exposes coat-color/species suggest-info without size, and enforces Admin RBAC on analytics', async () => {
    const createdUserIds = [];
    const createdAnimalIds = [];

    const createTestUser = async (name, role = 'USER') => {
      const email = `p8-${crypto.randomUUID().slice(0, 8)}@example.com`;
      const res = await pool.query(
        `INSERT INTO users (full_name, email, password_hash, role, city, is_email_verified)
         VALUES ($1, $2, 'hash', $3, 'Jaipur', TRUE)
         RETURNING id, full_name, email, role, account_status, token_version`,
        [name, email, role]
      );
      const user = res.rows[0];
      createdUserIds.push(user.id);
      return { user, token: signAccessToken(user).token };
    };

    const onlineAnimalService = createAnimalService({
      analyzeImage: async () => ({
        aiAvailable: true,
        classification: { species: 'dog', confidence: 0.94 },
        quality: { is_acceptable: true, message: 'Image quality is acceptable' },
        suggestions: {
          species_suggestion: { value: 'DOG', confidence: 0.94, editable: true },
          coat_color_suggestion: { value: 'Golden / Tan', confidence: 0.81, editable: true },
          never_guessed_fields: ['age_months', 'vaccinated', 'sterilized', 'medical_condition', 'uncertain_breed'],
          disclaimer: 'Species and coat colour are editable visual hints only.',
        },
      }),
      recommendAdoptions: async ({ preferences, candidates }) => ({
        aiAvailable: true,
        weights: { species: 25, size: 15, age: 10, activity: 20, other_pets: 15, distance: 15 },
        disclaimer: 'Humans always make adoption decisions.',
        recommendations: candidates
          .map((c) => ({
            animal_id: c.animal_id,
            match_score: c.species === preferences.preferred_species ? 94.5 : 31.0,
            reasons:
              c.species === preferences.preferred_species
                ? ['Matches preferred species (Dog)', 'Compatible activity level']
                : ['Lower match with saved preferences'],
            score_breakdown: {
              species: c.species === preferences.preferred_species ? 25 : 0,
              size: 15,
              age: 10,
              activity: 20,
              other_pets: 15,
              distance: 9.5,
            },
          }))
          .sort((a, b) => b.match_score - a.match_score),
      }),
    });

    const app = createApp({
      authRateLimiter: (_req, _res, next) => next(),
      animalService: onlineAnimalService,
    });

    try {
      const adopter = await createTestUser('Adopter One', 'USER');
      const shelter = await createTestUser('Shelter Poster', 'USER');
      const admin = await createTestUser('Platform Admin', 'ADMIN');

      // 1. Create two adoption listings (one matching Dog, one Cat)
      const dogRes = await request(app)
        .post('/api/v1/animals')
        .set('Authorization', `Bearer ${shelter.token}`)
        .send({
          name: 'Sunny',
          species: 'DOG',
          size: 'MEDIUM',
          ageMonths: 14,
          color: 'Golden / Tan',
          activityLevel: 'MODERATE',
          goodWithDogs: 'YES',
          goodWithCats: 'UNKNOWN',
          goodWithKids: 'YES',
          description: 'Gentle golden dog looking for an active family in Jaipur.',
          latitude: 26.905,
          longitude: 75.806,
          areaLabel: 'Central Park, Jaipur',
          listingType: 'ADOPTION',
        });
      expect(dogRes.status).toBe(201);
      createdAnimalIds.push(dogRes.body.animal.id);

      const catRes = await request(app)
        .post('/api/v1/animals')
        .set('Authorization', `Bearer ${shelter.token}`)
        .send({
          name: 'Misty',
          species: 'CAT',
          size: 'SMALL',
          ageMonths: 48,
          color: 'White',
          activityLevel: 'LOW',
          goodWithDogs: 'NO',
          goodWithCats: 'YES',
          goodWithKids: 'NO',
          description: 'Quiet indoor cat seeking a calm apartment.',
          latitude: 26.95,
          longitude: 75.85,
          areaLabel: 'Vaishali, Jaipur',
          listingType: 'ADOPTION',
        });
      expect(catRes.status).toBe(201);
      createdAnimalIds.push(catRes.body.animal.id);

      // 2. Save adopter preferences (rejects inverted age bounds)
      const invalidPref = await request(app)
        .put('/api/v1/users/me/preferences')
        .set('Authorization', `Bearer ${adopter.token}`)
        .send({ minAgeMonths: 24, maxAgeMonths: 6 });
      expect(invalidPref.status).toBe(400);

      const savePref = await request(app)
        .put('/api/v1/users/me/preferences')
        .set('Authorization', `Bearer ${adopter.token}`)
        .send({
          preferredSpecies: 'DOG',
          preferredSize: 'MEDIUM',
          minAgeMonths: 6,
          maxAgeMonths: 36,
          livingEnvironment: 'HOUSE_WITH_YARD',
          activityLevel: 'MODERATE',
          hasOtherPets: true,
          hasDogs: true,
          hasCats: false,
          hasChildren: true,
          petExperience: 'FIRST_TIME',
          preferredDistanceKm: 25,
          areaLabel: 'C-Scheme, Jaipur',
          latitude: 26.906,
          longitude: 75.807,
        });
      expect(savePref.status).toBe(200);
      expect(savePref.body.hasSavedPreferences).toBe(true);
      expect(savePref.body.preferences.preferredSpecies).toBe('DOG');

      // 3. Get recommendations via AI
      const recRes = await request(app)
        .get('/api/v1/animals/recommendations?limit=50')
        .set('Authorization', `Bearer ${adopter.token}`);
      expect(recRes.status).toBe(200);
      expect(recRes.body.aiAvailable).toBe(true);
      expect(recRes.body.weights).toEqual({
        species: 25,
        size: 15,
        age: 10,
        activity: 20,
        other_pets: 15,
        distance: 15,
      });
      const dogIdx = recRes.body.items.findIndex((i) => i.animalId === dogRes.body.animal.id);
      const catIdx = recRes.body.items.findIndex((i) => i.animalId === catRes.body.animal.id);
      expect(dogIdx).toBeGreaterThanOrEqual(0);
      expect(catIdx).toBeGreaterThan(dogIdx);
      expect(recRes.body.items[dogIdx].matchScore).toBe(94.5);
      expect(recRes.body.items[dogIdx].reasons.length).toBeGreaterThan(0);

      // 4. AI-offline recommendation fallback still scores deterministically with aiAvailable: false
      const offlineApp = createApp({
        authRateLimiter: (_req, _res, next) => next(),
        animalService: createAnimalService({
          recommendAdoptions: async () => ({
            aiAvailable: false,
            recommendations: [],
            fallbackReason: 'Simulated AI outage',
          }),
          analyzeImage: async () => ({
            aiAvailable: false,
            classification: null,
            quality: null,
            suggestions: null,
          }),
        }),
      });

      const offlineRec = await request(offlineApp)
        .get('/api/v1/animals/recommendations?limit=50')
        .set('Authorization', `Bearer ${adopter.token}`);
      expect(offlineRec.status).toBe(200);
      expect(offlineRec.body.aiAvailable).toBe(false);
      const offlineDog = offlineRec.body.items.find((i) => i.animalId === dogRes.body.animal.id);
      const offlineCat = offlineRec.body.items.find((i) => i.animalId === catRes.body.animal.id);
      expect(offlineDog).toBeDefined();
      expect(offlineCat).toBeDefined();
      expect(offlineDog.matchScore).toBeGreaterThan(offlineCat.matchScore);

      // 5. Image suggest-info returns species + coat_color, NO size suggestion, plus offline safe response
      const suggestRes = await request(app)
        .post('/api/v1/animals/ai/analyze-image')
        .set('Authorization', `Bearer ${shelter.token}`)
        .attach('image', TINY_PNG, { filename: 'sunny.png', contentType: 'image/png' });
      expect(suggestRes.status).toBe(200);
      expect(suggestRes.body.aiAvailable).toBe(true);
      expect(suggestRes.body.suggestions.species_suggestion.value).toBe('DOG');
      expect(suggestRes.body.suggestions.coat_color_suggestion.value).toBe('Golden / Tan');
      expect(suggestRes.body.suggestions.size_suggestion).toBeUndefined();
      expect(suggestRes.body.suggestions.size).toBeUndefined();

      const offlineSuggest = await request(offlineApp)
        .post('/api/v1/animals/ai/analyze-image')
        .set('Authorization', `Bearer ${shelter.token}`)
        .attach('image', TINY_PNG, { filename: 'sunny.png', contentType: 'image/png' });
      expect(offlineSuggest.status).toBe(200);
      expect(offlineSuggest.body.aiAvailable).toBe(false);

      // 6. Admin analytics endpoint RBAC
      const unauthAnalytics = await request(app).get('/api/v1/admin/analytics');
      expect(unauthAnalytics.status).toBe(401);

      const userAnalytics = await request(app)
        .get('/api/v1/admin/analytics')
        .set('Authorization', `Bearer ${adopter.token}`);
      expect(userAnalytics.status).toBe(403);

      const adminAnalytics = await request(app)
        .get('/api/v1/admin/analytics')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(adminAnalytics.status).toBe(200);
      expect(adminAnalytics.body.analytics.summary.totalAnimals).toBeGreaterThanOrEqual(2);
      expect(adminAnalytics.body.analytics.summary.savedAdopterPreferences).toBeGreaterThanOrEqual(1);
      expect(Array.isArray(adminAnalytics.body.analytics.dailyActivity)).toBe(true);
    } finally {
      for (const aId of createdAnimalIds) {
        await pool.query('DELETE FROM animals WHERE id = $1', [aId]).catch(() => {});
      }
      for (const uId of createdUserIds) {
        await pool.query('DELETE FROM users WHERE id = $1', [uId]).catch(() => {});
      }
    }
  });
});
