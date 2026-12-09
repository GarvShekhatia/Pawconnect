export const RECOMMENDATION_WEIGHTS = {
  species: 25,
  size: 15,
  age: 10,
  activity: 20,
  other_pets: 15,
  distance: 15,
};

export function defaultAdopterPreferences(userId = null) {
  return {
    userId,
    preferredSpecies: 'ANY',
    preferredSize: 'ANY',
    minAgeMonths: null,
    maxAgeMonths: null,
    livingEnvironment: 'ANY',
    activityLevel: 'MODERATE',
    hasOtherPets: false,
    hasDogs: false,
    hasCats: false,
    hasChildren: false,
    petExperience: 'FIRST_TIME',
    preferredDistanceKm: 25,
    areaLabel: '',
    latitude: null,
    longitude: null,
    updatedAt: null,
  };
}

export function scoreRecommendationsLocally(prefs, candidates, limit = 20) {
  const sizeOrder = { SMALL: 0, MEDIUM: 1, LARGE: 2 };
  const activityOrder = { LOW: 0, MODERATE: 1, HIGH: 2 };

  const scored = candidates.map((c) => {
    const reasons = [];

    // 1. Species (25)
    let sSpecies = 0;
    const wantedSpecies = (prefs.preferredSpecies || 'ANY').toUpperCase();
    const actualSpecies = (c.species || 'UNKNOWN').toUpperCase();
    if (wantedSpecies === 'ANY') {
      sSpecies = 25;
      reasons.push('Open to any species');
    } else if (actualSpecies === wantedSpecies) {
      sSpecies = 25;
      reasons.push(`Matches preferred species (${actualSpecies})`);
    } else if (actualSpecies === 'UNKNOWN') {
      sSpecies = 12.5;
    }

    // 2. Size (15)
    let sSize = 0;
    const wantedSize = (prefs.preferredSize || 'ANY').toUpperCase();
    const actualSize = (c.size || 'UNKNOWN').toUpperCase();
    if (wantedSize === 'ANY') {
      sSize = 15;
    } else if (actualSize === wantedSize) {
      sSize = 15;
      reasons.push(`Matches preferred size (${actualSize})`);
    } else if (actualSize === 'UNKNOWN') {
      sSize = 7.5;
    } else if (
      wantedSize in sizeOrder &&
      actualSize in sizeOrder &&
      Math.abs(sizeOrder[wantedSize] - sizeOrder[actualSize]) === 1
    ) {
      sSize = 7.5;
      reasons.push(`Close to preferred size (${actualSize})`);
    }

    // 3. Age (10)
    let sAge = 0;
    if (prefs.minAgeMonths == null && prefs.maxAgeMonths == null) {
      sAge = 10;
    } else if (c.age_months == null) {
      sAge = 5;
    } else {
      const low = prefs.minAgeMonths ?? 0;
      const high = prefs.maxAgeMonths ?? 360;
      if (c.age_months >= low && c.age_months <= high) {
        sAge = 10;
        reasons.push('Within your preferred age range');
      } else {
        const gap = c.age_months < low ? low - c.age_months : c.age_months - high;
        if (gap <= 12) {
          sAge = 5;
          reasons.push('Near your preferred age range');
        }
      }
    }

    // 4. Activity (20)
    let sActivity = 3;
    const wantedAct = (prefs.activityLevel || 'MODERATE').toUpperCase();
    const actualAct = (c.activity_level || 'UNKNOWN').toUpperCase();
    const env = (prefs.livingEnvironment || 'ANY').toUpperCase();
    if (wantedAct === 'ANY') {
      sActivity = env === 'APARTMENT' && actualAct === 'HIGH' ? 14 : 20;
    } else if (actualAct === 'UNKNOWN') {
      sActivity = 10;
    } else if (actualAct === wantedAct) {
      sActivity = env === 'APARTMENT' && actualAct === 'HIGH' ? 16 : 20;
      reasons.push(`Compatible activity level (${actualAct})`);
    } else if (
      wantedAct in activityOrder &&
      actualAct in activityOrder &&
      Math.abs(activityOrder[wantedAct] - activityOrder[actualAct]) === 1
    ) {
      sActivity = 12;
      reasons.push(`Moderately compatible activity level (${actualAct})`);
    }

    // 5. Other pets / children (15)
    const checks = [];
    if (prefs.hasDogs || (prefs.hasOtherPets && !prefs.hasDogs && !prefs.hasCats)) {
      checks.push(['dogs', (c.good_with_dogs || 'UNKNOWN').toUpperCase()]);
    }
    if (prefs.hasCats || (prefs.hasOtherPets && !prefs.hasDogs && !prefs.hasCats)) {
      checks.push(['cats', (c.good_with_cats || 'UNKNOWN').toUpperCase()]);
    }
    if (prefs.hasChildren) {
      checks.push(['children', (c.good_with_kids || 'UNKNOWN').toUpperCase()]);
    }
    let sPets = 15;
    if (checks.length > 0) {
      const perCheck = 15 / checks.length;
      sPets = 0;
      const okLabels = [];
      for (const [label, flag] of checks) {
        if (flag === 'YES') {
          sPets += perCheck;
          okLabels.push(label);
        } else if (flag === 'UNKNOWN') {
          sPets += perCheck * 0.5;
        }
      }
      if (okLabels.length > 0) {
        reasons.push(`Good with ${okLabels.join(', ')}`);
      }
    }

    // 6. Distance (15)
    let sDist = 7.5;
    const distKm = c.distance_km != null ? Number(c.distance_km) : null;
    if (distKm != null && Number.isFinite(distKm)) {
      const maxKm = Math.max(Number(prefs.preferredDistanceKm || 25), 1);
      if (distKm <= maxKm) {
        sDist = Number((15 * (1 - 0.35 * (distKm / maxKm))).toFixed(2));
        reasons.push(`Close to your saved location (${distKm.toFixed(1)} km away)`);
      } else if (distKm <= maxKm * 2) {
        sDist = Number(Math.max(0, 9.75 * (1 - (distKm - maxKm) / maxKm)).toFixed(2));
        reasons.push(`Within extended range (${distKm.toFixed(1)} km away)`);
      } else {
        sDist = 0;
      }
    }

    const total = Number((sSpecies + sSize + sAge + sActivity + sPets + sDist).toFixed(1));
    return {
      animal_id: c.id,
      match_score: total,
      reasons: reasons.length ? reasons : ['Matched using saved preferences'],
      score_breakdown: {
        species: Number(sSpecies.toFixed(1)),
        size: Number(sSize.toFixed(1)),
        age: Number(sAge.toFixed(1)),
        activity: Number(sActivity.toFixed(1)),
        other_pets: Number(sPets.toFixed(1)),
        distance: Number(sDist.toFixed(1)),
      },
    };
  });

  scored.sort(
    (a, b) =>
      b.match_score - a.match_score ||
      b.score_breakdown.distance - a.score_breakdown.distance
  );

  return {
    weights: RECOMMENDATION_WEIGHTS,
    disclaimer:
      'Recommendation score is a matching aid computed offline from your saved weights; humans always make adoption decisions.',
    recommendations: scored.slice(0, limit),
  };
}
