export function formatAgeMonths(ageMonths) {
  if (ageMonths === null || ageMonths === undefined) return 'Unknown age';
  if (ageMonths === 0) return 'Under 1 month';
  if (ageMonths < 12) return `${ageMonths} month${ageMonths === 1 ? '' : 's'}`;
  const years = Math.floor(ageMonths / 12);
  const rem = ageMonths % 12;
  if (rem === 0) return `~${years} year${years === 1 ? '' : 's'}`;
  return `${years} yr ${rem} mo`;
}

export function formatDistance(meters) {
  if (meters === null || meters === undefined) return null;
  if (meters < 1000) return `~${Math.round(meters)} m away`;
  return `~${(meters / 1000).toFixed(1)} km away`;
}

export const LISTING_TYPE_META = {
  ADOPTION: { label: 'Adoption', badgeClass: 'bg-forest-green text-white' },
  RESCUE: { label: 'Needs Rescue', badgeClass: 'bg-soft-orange text-white' },
  FOSTER: { label: 'Foster', badgeClass: 'bg-amber-600 text-white' },
  LOST: { label: 'Lost Pet', badgeClass: 'bg-red-700 text-white' },
  FOUND: { label: 'Found Pet', badgeClass: 'bg-sky-700 text-white' },
};

export const ANIMAL_STATUS_META = {
  AVAILABLE: { label: 'Available', badgeClass: 'bg-stone-100 text-stone-700' },
  PENDING: { label: 'Pending', badgeClass: 'bg-amber-100 text-amber-900' },
  ADOPTED: { label: 'Adopted', badgeClass: 'bg-emerald-100 text-emerald-900' },
  FOSTERED: { label: 'Fostered', badgeClass: 'bg-amber-100 text-amber-900' },
  RESCUED: { label: 'Rescued', badgeClass: 'bg-emerald-100 text-emerald-900' },
  REUNITED: { label: 'Reunited', badgeClass: 'bg-emerald-100 text-emerald-900' },
  CLOSED: { label: 'Closed', badgeClass: 'bg-stone-200 text-stone-700' },
  ARCHIVED: { label: 'Archived', badgeClass: 'bg-stone-200 text-stone-600' },
};

export const SPECIES_LABELS = {
  DOG: 'Dog',
  CAT: 'Cat',
  OTHER: 'Other',
  UNKNOWN: 'Unknown',
};

export const JAIPUR_CENTER = { latitude: 26.9124, longitude: 75.7873 };
