import bcrypt from 'bcrypt';
import { pool } from '../../config/db.js';
import { approximateCoordinates } from '../../utils/geoPrivacy.js';

const SEED_ANIMALS = [
  {
    name: 'Bruno',
    species: 'DOG',
    breed: 'Indie Mix',
    ageMonths: 24,
    gender: 'MALE',
    size: 'MEDIUM',
    color: 'Golden Brown',
    description: 'Bruno was found near a residential park in Vaishali Nagar and loves morning walks and gentle belly rubs.',
    healthStatus: 'Healthy and energetic',
    vaccinated: 'YES',
    dewormed: 'YES',
    sterilized: 'NO',
    temperament: ['Friendly', 'Playful', 'Good with dogs'],
    activityLevel: 'HIGH',
    goodWithDogs: 'YES',
    goodWithCats: 'UNKNOWN',
    goodWithKids: 'YES',
    latitude: 26.9124,
    longitude: 75.7448,
    areaLabel: 'Vaishali Nagar, Jaipur',
    listingType: 'ADOPTION',
  },
  {
    name: 'Mimi',
    species: 'CAT',
    breed: 'Domestic Shorthair',
    ageMonths: 8,
    gender: 'FEMALE',
    size: 'SMALL',
    color: 'Calico',
    description: 'Gentle young calico cat rescued from a busy lane in C-Scheme. Litter trained and enjoys sunny windowsills.',
    healthStatus: 'Healthy',
    vaccinated: 'YES',
    dewormed: 'YES',
    sterilized: 'YES',
    temperament: ['Calm', 'Affectionate', 'Indoor'],
    activityLevel: 'LOW',
    goodWithDogs: 'NO',
    goodWithCats: 'YES',
    goodWithKids: 'YES',
    latitude: 26.9056,
    longitude: 75.7988,
    areaLabel: 'C-Scheme, Jaipur',
    listingType: 'ADOPTION',
  },
  {
    name: null,
    species: 'DOG',
    breed: 'Unknown',
    ageMonths: null,
    gender: 'UNKNOWN',
    size: 'MEDIUM',
    color: 'Black & Tan',
    description: 'Limping street dog spotted near Malviya Nagar market needing medical checkup and safe shelter.',
    healthStatus: 'Minor paw injury',
    vaccinated: 'UNKNOWN',
    dewormed: 'UNKNOWN',
    sterilized: 'UNKNOWN',
    temperament: ['Shy', 'Gentle'],
    activityLevel: 'LOW',
    goodWithDogs: 'YES',
    goodWithCats: 'UNKNOWN',
    goodWithKids: 'UNKNOWN',
    latitude: 26.8549,
    longitude: 75.8142,
    areaLabel: 'Malviya Nagar, Jaipur',
    listingType: 'RESCUE',
  },
  {
    name: 'Coco',
    species: 'DOG',
    breed: 'Indie Puppy',
    ageMonths: 4,
    gender: 'FEMALE',
    size: 'SMALL',
    color: 'Cream',
    description: 'Four-month-old puppy needing a temporary two-week foster home while recovering after deworming.',
    healthStatus: 'Recovering well',
    vaccinated: 'YES',
    dewormed: 'YES',
    sterilized: 'NO',
    temperament: ['Curious', 'Playful'],
    activityLevel: 'MODERATE',
    goodWithDogs: 'YES',
    goodWithCats: 'YES',
    goodWithKids: 'YES',
    latitude: 26.9239,
    longitude: 75.7965,
    areaLabel: 'Bani Park, Jaipur',
    listingType: 'FOSTER',
  },
  {
    name: 'Leo',
    species: 'CAT',
    breed: 'Tabby',
    ageMonths: 18,
    gender: 'MALE',
    size: 'SMALL',
    color: 'Orange Tabby',
    description: 'Missing ginger tabby wearing a green reflective collar, last seen near Raja Park.',
    healthStatus: 'Healthy',
    vaccinated: 'YES',
    dewormed: 'YES',
    sterilized: 'YES',
    temperament: ['Friendly', 'Vocal'],
    activityLevel: 'MODERATE',
    goodWithDogs: 'UNKNOWN',
    goodWithCats: 'YES',
    goodWithKids: 'YES',
    latitude: 26.8982,
    longitude: 75.8292,
    areaLabel: 'Raja Park, Jaipur',
    listingType: 'LOST',
  },
];

async function runSeed() {
  const email = 'seed.community@pawconnect.local';
  let userRes = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  let userId;

  if (userRes.rowCount === 0) {
    const hash = await bcrypt.hash('SeedUser123!', 10);
    const created = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, city, role, verification_status, is_email_verified)
       VALUES ('Jaipur Rescue Collective', $1, $2, 'Jaipur', 'ORGANIZATION', 'VERIFIED', TRUE)
       RETURNING id`,
      [email, hash]
    );
    userId = created.rows[0].id;
  } else {
    userId = userRes.rows[0].id;
  }

  let inserted = 0;
  for (const item of SEED_ANIMALS) {
    const exists = await pool.query(
      `SELECT id FROM animals WHERE created_by = $1 AND area_label = $2 AND listing_type = $3 AND species = $4`,
      [userId, item.areaLabel, item.listingType, item.species]
    );
    if (exists.rowCount > 0) continue;

    const approx = approximateCoordinates(item.latitude, item.longitude, item.areaLabel);
    await pool.query(
      `INSERT INTO animals (
        name, species, breed, age_months, gender, size, color, description,
        health_status, vaccinated, dewormed, sterilized, temperament,
        activity_level, good_with_dogs, good_with_cats, good_with_kids,
        exact_location, public_location, area_label, listing_type, status, created_by
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12, $13::jsonb,
        $14, $15, $16, $17,
        ST_SetSRID(ST_MakePoint($18, $19), 4326)::geography,
        ST_SetSRID(ST_MakePoint($20, $21), 4326)::geography,
        $22, $23, 'AVAILABLE', $24
      )`,
      [
        item.name,
        item.species,
        item.breed,
        item.ageMonths,
        item.gender,
        item.size,
        item.color,
        item.description,
        item.healthStatus,
        item.vaccinated,
        item.dewormed,
        item.sterilized,
        JSON.stringify(item.temperament),
        item.activityLevel,
        item.goodWithDogs,
        item.goodWithCats,
        item.goodWithKids,
        item.longitude,
        item.latitude,
        approx.longitude,
        approx.latitude,
        item.areaLabel,
        item.listingType,
        userId,
      ]
    );
    inserted += 1;
  }

  console.log(`Seed complete. Inserted ${inserted} new Jaipur listings.`);
  await pool.end();
}

runSeed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
