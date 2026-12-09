import { Heart, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AnimalImage } from './AnimalImage.jsx';
import {
  ANIMAL_STATUS_META,
  formatAgeMonths,
  formatDistance,
  LISTING_TYPE_META,
  SPECIES_LABELS,
} from '../utils/formatters.js';

export function AnimalCard({ animal, onToggleSave, showSaveButton = true }) {
  const typeMeta = LISTING_TYPE_META[animal.listingType] || {
    label: animal.listingType,
    badgeClass: 'bg-stone-700 text-white',
  };
  const showOutcomeBadge = animal.status && !['AVAILABLE', 'PENDING'].includes(animal.status);
  const statusMeta = ANIMAL_STATUS_META[animal.status] || {
    label: animal.status,
    badgeClass: 'bg-stone-200 text-stone-700',
  };
  const distanceLabel = formatDistance(animal.distanceMeters);

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative w-full">
        <Link to={`/animals/${animal.id}`} className="block w-full">
          <AnimalImage
            src={animal.primaryImageUrl}
            alt={animal.name || `${SPECIES_LABELS[animal.species] || 'Animal'} listing`}
            aspect="4/3"
            rounded="rounded-none"
            lazy
            imgClassName="transition duration-300 group-hover:scale-105"
          />
        </Link>

        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${typeMeta.badgeClass}`}
          >
            {typeMeta.label}
          </span>
          {showOutcomeBadge && (
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${statusMeta.badgeClass}`}
            >
              {statusMeta.label}
            </span>
          )}
        </div>

        {showSaveButton && onToggleSave && (
          <button
            type="button"
            aria-label={animal.isSaved ? 'Remove from saved animals' : 'Save animal'}
            onClick={(e) => {
              e.preventDefault();
              onToggleSave(animal);
            }}
            className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 shadow-sm transition hover:scale-105 ${
              animal.isSaved ? 'text-soft-orange' : 'text-stone-500 hover:text-soft-orange'
            }`}
          >
            <Heart className={`h-4 w-4 ${animal.isSaved ? 'fill-current' : ''}`} />
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <Link to={`/animals/${animal.id}`} className="hover:underline">
            <h3 className="text-base font-bold text-charcoal">
              {animal.name || `Unnamed ${SPECIES_LABELS[animal.species] || 'Animal'}`}
            </h3>
          </Link>
          <span className="shrink-0 rounded-lg bg-warm-cream px-2 py-0.5 text-xs font-medium text-forest-green">
            {SPECIES_LABELS[animal.species] || animal.species}
          </span>
        </div>

        <p className="mt-1 text-xs text-stone-600">
          {animal.breed || 'Unknown breed'} · {formatAgeMonths(animal.ageMonths)} · {animal.gender}
        </p>

        <p className="mt-2 line-clamp-2 text-sm text-stone-700">{animal.description}</p>

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-stone-100 pt-3 text-xs text-stone-600">
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-forest-green" />
            <span className="truncate">{animal.location?.areaLabel}</span>
          </span>
          {distanceLabel && (
            <span className="shrink-0 font-semibold text-forest-green">{distanceLabel}</span>
          )}
        </div>
      </div>
    </article>
  );
}
