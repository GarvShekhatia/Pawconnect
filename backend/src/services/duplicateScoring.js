function normStr(val) {
  return String(val || '').trim().toLowerCase();
}

function tokenJaccard(textA, textB) {
  const tokensA = new Set((String(textA || '').toLowerCase().match(/[a-z0-9]{3,}/g) || []));
  const tokensB = new Set((String(textB || '').toLowerCase().match(/[a-z0-9]{3,}/g) || []));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection += 1;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

/**
 * Computes local (non-AI) duplicate candidate score and reasons using exact photo SHA-256 hash,
 * name, breed, coat color, description token overlap, and proximity.
 */
export function scoreDuplicateCandidateLocally(
  queryMeta,
  candidate,
  { queryImageSha256 = null, threshold = 0.45 } = {}
) {
  const hashes = Array.isArray(candidate.image_hashes) ? candidate.image_hashes : [];
  const exactPhotoMatch = Boolean(queryImageSha256 && hashes.includes(queryImageSha256));

  const reasons = [];
  let score = 0;

  if (exactPhotoMatch) {
    score = 1.0;
    reasons.push('Identical photo already uploaded');
  }

  const qName = normStr(queryMeta.name);
  const cName = normStr(candidate.name);
  if (qName && cName) {
    if (qName === cName) {
      score += 0.35;
      reasons.push(`Same animal name (${candidate.name})`);
    } else if (qName.length >= 3 && cName.length >= 3 && (qName.includes(cName) || cName.includes(qName))) {
      score += 0.2;
      reasons.push(`Similar animal name (${candidate.name})`);
    }
  }

  const qBreed = normStr(queryMeta.breed);
  const cBreed = normStr(candidate.breed);
  if (qBreed && qBreed !== 'unknown' && cBreed && cBreed !== 'unknown') {
    if (qBreed === cBreed || qBreed.includes(cBreed) || cBreed.includes(qBreed)) {
      score += 0.15;
      reasons.push(`Matching breed (${candidate.breed})`);
    }
  }

  const qColor = normStr(queryMeta.color);
  const cColor = normStr(candidate.color);
  if (qColor && qColor !== 'unknown' && cColor && cColor !== 'unknown') {
    if (qColor.includes(cColor) || cColor.includes(qColor)) {
      score += 0.15;
      reasons.push('Matching coat color');
    }
  }

  const textSim = tokenJaccard(queryMeta.description, candidate.description);
  if (textSim >= 0.2) {
    score += 0.25 * textSim;
    reasons.push('Similar description keywords');
  }

  const dist = candidate.distance_meters != null ? Number(candidate.distance_meters) : null;
  if (dist !== null && Number.isFinite(dist)) {
    if (dist <= 3000) {
      score += 0.15;
      reasons.push(`Reported within ${(dist / 1000).toFixed(1)} km`);
    } else if (dist <= 5000) {
      score += 0.08;
      reasons.push(`Reported within ${(dist / 1000).toFixed(1)} km`);
    }
  }

  const finalScore = Math.min(1.0, Number(score.toFixed(4)));
  if (!exactPhotoMatch && finalScore < threshold) {
    return null;
  }

  return {
    animal_id: candidate.id,
    similarity_score: finalScore,
    visual_similarity: exactPhotoMatch ? 1.0 : null,
    reasons: reasons.length > 0 ? reasons : ['Nearby same-species listing'],
  };
}
