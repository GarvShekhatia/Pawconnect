import { List, LocateFixed, Map as MapIcon, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  extractApiError,
  fetchAnimals,
  fetchNearbyAnimals,
  saveAnimal,
  unsaveAnimal,
} from '../../api/client.js';
import { AnimalCard } from '../../components/AnimalCard.jsx';
import { MapView } from '../../components/MapView.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { JAIPUR_CENTER } from '../../utils/formatters.js';

const RADIUS_OPTIONS = [
  { value: 500, label: '500 m' },
  { value: 1000, label: '1 km' },
  { value: 5000, label: '5 km' },
  { value: 10000, label: '10 km' },
  { value: 25000, label: '25 km' },
];

export function DiscoverPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  const [viewMode, setViewMode] = useState('list');
  const [useNearby, setUseNearby] = useState(false);
  const [center, setCenter] = useState(JAIPUR_CENTER);
  const [radius, setRadius] = useState(5000);

  const [filters, setFilters] = useState({
    q: searchParams.get('q') || '',
    listingType: searchParams.get('listingType') || '',
    species: searchParams.get('species') || '',
    gender: '',
    size: '',
    vaccinated: '',
    sterilized: '',
    ageRange: '',
  });
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadListings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        page,
        limit: 9,
        ...(filters.q ? { q: filters.q } : {}),
        ...(filters.listingType ? { listingType: filters.listingType } : {}),
        ...(filters.species ? { species: filters.species } : {}),
        ...(filters.gender ? { gender: filters.gender } : {}),
        ...(filters.size ? { size: filters.size } : {}),
        ...(filters.vaccinated ? { vaccinated: filters.vaccinated } : {}),
        ...(filters.sterilized ? { sterilized: filters.sterilized } : {}),
      };

      if (filters.ageRange === 'PUPPY_KITTEN') {
        params.ageMinMonths = 0;
        params.ageMaxMonths = 6;
      } else if (filters.ageRange === 'YOUNG') {
        params.ageMinMonths = 7;
        params.ageMaxMonths = 24;
      } else if (filters.ageRange === 'ADULT') {
        params.ageMinMonths = 25;
        params.ageMaxMonths = 84;
      } else if (filters.ageRange === 'SENIOR') {
        params.ageMinMonths = 85;
      }

      const data = useNearby
        ? await fetchNearbyAnimals({
            ...params,
            latitude: center.latitude,
            longitude: center.longitude,
            radius,
          })
        : await fetchAnimals(params);

      setItems(data.items || []);
      setPagination(data.pagination || { page: 1, limit: 9, total: 0, totalPages: 1 });
    } catch (err) {
      setError(extractApiError(err, 'Failed to load animals'));
    } finally {
      setLoading(false);
    }
  }, [filters, page, useNearby, center, radius]);

  useEffect(() => {
    void loadListings();
  }, [loadListings]);

  function updateFilter(key, value) {
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  function handleUseCurrentLocation() {
    if (!navigator.geolocation) {
      setUseNearby(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCenter({
          latitude: Number(pos.coords.latitude.toFixed(5)),
          longitude: Number(pos.coords.longitude.toFixed(5)),
        });
        setUseNearby(true);
        setPage(1);
      },
      () => {
        setCenter(JAIPUR_CENTER);
        setUseNearby(true);
        setPage(1);
      }
    );
  }

  async function handleToggleSave(animal) {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    try {
      if (animal.isSaved) {
        await unsaveAnimal(animal.id);
      } else {
        await saveAnimal(animal.id);
      }
      setItems((prev) =>
        prev.map((item) =>
          item.id === animal.id ? { ...item, isSaved: !animal.isSaved } : item
        )
      );
    } catch {
      // Ignore transient save errors
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">Discover Animals</h1>
          <p className="text-sm text-stone-600">
            Browse dogs and cats across adoption, rescue, foster, and lost/found reports
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${
              viewMode === 'list' ? 'bg-forest-green text-white' : 'text-stone-700 hover:bg-warm-cream'
            }`}
          >
            <List className="h-4 w-4" />
            List View
          </button>
          <button
            type="button"
            onClick={() => setViewMode('map')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${
              viewMode === 'map' ? 'bg-forest-green text-white' : 'text-stone-700 hover:bg-warm-cream'
            }`}
          >
            <MapIcon className="h-4 w-4" />
            Map View
          </button>
        </div>
      </div>

      {/* Search & Nearby Bar */}
      <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="flex min-w-60 flex-1 items-center gap-2 rounded-xl border border-stone-300 px-3 py-2">
          <Search className="h-4 w-4 text-stone-500" />
          <input
            type="text"
            aria-label="Search animals"
            value={filters.q}
            onChange={(e) => updateFilter('q', e.target.value)}
            placeholder="Search name, breed, coat color, or area..."
            className="w-full text-sm focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={handleUseCurrentLocation}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium transition ${
            useNearby
              ? 'bg-forest-green text-white'
              : 'border border-stone-300 bg-off-white text-charcoal hover:bg-warm-cream'
          }`}
        >
          <LocateFixed className="h-4 w-4" />
          {useNearby ? 'Nearby Active' : 'Search Near Me'}
        </button>

        {useNearby && (
          <>
            <select
              aria-label="Search radius"
              value={radius}
              onChange={(e) => {
                setPage(1);
                setRadius(Number(e.target.value));
              }}
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              {RADIUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Within {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setUseNearby(false);
                setPage(1);
              }}
              className="text-xs font-medium text-stone-600 underline"
            >
              Clear radius
            </button>
          </>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-4">
        {/* Filter Sidebar */}
        <aside className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 lg:self-start">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wide text-charcoal">Filters</h2>
            <button
              type="button"
              onClick={() => {
                setPage(1);
                setFilters({
                  q: '',
                  listingType: '',
                  species: '',
                  gender: '',
                  size: '',
                  vaccinated: '',
                  sterilized: '',
                  ageRange: '',
                });
              }}
              className="text-xs font-medium text-forest-green hover:underline"
            >
              Reset
            </button>
          </div>

          <div>
            <label htmlFor="f-type" className="block text-xs font-semibold text-stone-600">
              Category
            </label>
            <select
              id="f-type"
              value={filters.listingType}
              onChange={(e) => updateFilter('listingType', e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All categories</option>
              <option value="ADOPTION">Adoption</option>
              <option value="RESCUE">Requires Rescue</option>
              <option value="FOSTER">Foster</option>
              <option value="LOST">Lost</option>
              <option value="FOUND">Found</option>
            </select>
          </div>

          <div>
            <label htmlFor="f-species" className="block text-xs font-semibold text-stone-600">
              Species
            </label>
            <select
              id="f-species"
              value={filters.species}
              onChange={(e) => updateFilter('species', e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All species</option>
              <option value="DOG">Dog</option>
              <option value="CAT">Cat</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <div>
            <label htmlFor="f-age" className="block text-xs font-semibold text-stone-600">
              Age
            </label>
            <select
              id="f-age"
              value={filters.ageRange}
              onChange={(e) => updateFilter('ageRange', e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Any age</option>
              <option value="PUPPY_KITTEN">0–6 months</option>
              <option value="YOUNG">7–24 months</option>
              <option value="ADULT">2–7 years</option>
              <option value="SENIOR">7+ years</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="f-gender" className="block text-xs font-semibold text-stone-600">
                Gender
              </label>
              <select
                id="f-gender"
                value={filters.gender}
                onChange={(e) => updateFilter('gender', e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-sm"
              >
                <option value="">Any</option>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="UNKNOWN">Unknown</option>
              </select>
            </div>
            <div>
              <label htmlFor="f-size" className="block text-xs font-semibold text-stone-600">
                Size
              </label>
              <select
                id="f-size"
                value={filters.size}
                onChange={(e) => updateFilter('size', e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-sm"
              >
                <option value="">Any</option>
                <option value="SMALL">Small</option>
                <option value="MEDIUM">Medium</option>
                <option value="LARGE">Large</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="f-vac" className="block text-xs font-semibold text-stone-600">
                Vaccinated
              </label>
              <select
                id="f-vac"
                value={filters.vaccinated}
                onChange={(e) => updateFilter('vaccinated', e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-sm"
              >
                <option value="">Any</option>
                <option value="YES">Yes</option>
                <option value="NO">No</option>
                <option value="UNKNOWN">Unknown</option>
              </select>
            </div>
            <div>
              <label htmlFor="f-ster" className="block text-xs font-semibold text-stone-600">
                Sterilized
              </label>
              <select
                id="f-ster"
                value={filters.sterilized}
                onChange={(e) => updateFilter('sterilized', e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-sm"
              >
                <option value="">Any</option>
                <option value="YES">Yes</option>
                <option value="NO">No</option>
                <option value="UNKNOWN">Unknown</option>
              </select>
            </div>
          </div>
        </aside>

        {/* Results */}
        <section className="lg:col-span-3">
          {error && (
            <div role="alert" className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {error}
            </div>
          )}

          {loading ? (
            <div
              role="status"
              className="rounded-2xl border border-stone-200 bg-white p-12 text-center text-sm text-stone-600"
            >
              Searching community animal listings...
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-12 text-center">
              <p className="font-semibold text-charcoal">No matching animals found</p>
              <p className="mt-1 text-sm text-stone-600">
                Try widening your distance radius or clearing some filters.
              </p>
            </div>
          ) : viewMode === 'map' ? (
            <MapView animals={items} center={center} />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((animal) => (
                <AnimalCard
                  key={animal.id}
                  animal={animal}
                  onToggleSave={handleToggleSave}
                />
              ))}
            </div>
          )}

          {!loading && pagination.totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm">
              <span className="text-stone-600">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} listings)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-stone-300 px-3 py-1 disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-stone-300 px-3 py-1 disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
