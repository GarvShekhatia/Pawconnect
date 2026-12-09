import { Heart, MapPin, Save, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimalImage } from '../components/AnimalImage.jsx';
import {
  extractApiError,
  fetchAdopterPreferences,
  fetchRecommendedAnimals,
  saveAdopterPreferences,
} from '../api/client';

const DEFAULT_FORM = {
  preferredSpecies: 'ANY',
  preferredSize: 'ANY',
  minAgeMonths: '',
  maxAgeMonths: '',
  livingEnvironment: 'ANY',
  activityLevel: 'MODERATE',
  hasOtherPets: false,
  hasDogs: false,
  hasCats: false,
  hasChildren: false,
  petExperience: 'FIRST_TIME',
  preferredDistanceKm: 25,
  areaLabel: '',
  latitude: '',
  longitude: '',
};

export function PreferencesPage() {
  const [form, setForm] = useState(DEFAULT_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [recState, setRecState] = useState({
    aiAvailable: true,
    hasSavedPreferences: false,
    weights: { species: 25, size: 15, age: 10, activity: 20, other_pets: 15, distance: 15 },
    disclaimer: '',
    items: [],
  });

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [prefRes, recsRes] = await Promise.all([
        fetchAdopterPreferences(),
        fetchRecommendedAnimals(12),
      ]);
      const p = prefRes.preferences;
      setForm({
        preferredSpecies: p.preferredSpecies || 'ANY',
        preferredSize: p.preferredSize || 'ANY',
        minAgeMonths: p.minAgeMonths ?? '',
        maxAgeMonths: p.maxAgeMonths ?? '',
        livingEnvironment: p.livingEnvironment || 'ANY',
        activityLevel: p.activityLevel || 'MODERATE',
        hasOtherPets: Boolean(p.hasOtherPets),
        hasDogs: Boolean(p.hasDogs),
        hasCats: Boolean(p.hasCats),
        hasChildren: Boolean(p.hasChildren),
        petExperience: p.petExperience || 'FIRST_TIME',
        preferredDistanceKm: p.preferredDistanceKm ?? 25,
        areaLabel: p.areaLabel || '',
        latitude: p.latitude ?? '',
        longitude: p.longitude ?? '',
      });
      setRecState(recsRes);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load adoption preferences'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleUseBrowserLocation() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
        }));
      },
      () => {
        setError('Could not read browser location — you can enter coordinates or area manually.');
      }
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const payload = {
        preferredSpecies: form.preferredSpecies,
        preferredSize: form.preferredSize,
        minAgeMonths: form.minAgeMonths === '' ? null : Number(form.minAgeMonths),
        maxAgeMonths: form.maxAgeMonths === '' ? null : Number(form.maxAgeMonths),
        livingEnvironment: form.livingEnvironment,
        activityLevel: form.activityLevel,
        hasOtherPets: Boolean(form.hasDogs || form.hasCats || form.hasOtherPets),
        hasDogs: Boolean(form.hasDogs),
        hasCats: Boolean(form.hasCats),
        hasChildren: Boolean(form.hasChildren),
        petExperience: form.petExperience,
        preferredDistanceKm: Number(form.preferredDistanceKm || 25),
        areaLabel: form.areaLabel || null,
        latitude: form.latitude === '' ? null : Number(form.latitude),
        longitude: form.longitude === '' ? null : Number(form.longitude),
      };
      await saveAdopterPreferences(payload);
      const recsRes = await fetchRecommendedAnimals(12);
      setRecState(recsRes);
      setMessage('Preferences saved and recommendations updated.');
    } catch (err) {
      setError(extractApiError(err, 'Failed to save preferences'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold text-charcoal">Adoption Preferences &amp; Recommendations</h1>
        <p className="mt-1 text-sm text-stone-600">
          Set what fits your home best. Recommendations use weighted matching (Species 25% · Activity 20% · Size 15% · Household Pets 15% · Distance 15% · Age 10%) and never automate adoption approval.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}
      {message && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm lg:col-span-5"
        >
          <h2 className="text-lg font-bold text-charcoal">Your Household Profile</h2>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="pref-species" className="block text-xs font-semibold text-stone-700">
                Preferred Species
              </label>
              <select
                id="pref-species"
                value={form.preferredSpecies}
                onChange={(e) => updateField('preferredSpecies', e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                <option value="ANY">Any</option>
                <option value="DOG">Dog</option>
                <option value="CAT">Cat</option>
              </select>
            </div>

            <div>
              <label htmlFor="pref-size" className="block text-xs font-semibold text-stone-700">
                Preferred Size
              </label>
              <select
                id="pref-size"
                value={form.preferredSize}
                onChange={(e) => updateField('preferredSize', e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                <option value="ANY">Any</option>
                <option value="SMALL">Small</option>
                <option value="MEDIUM">Medium</option>
                <option value="LARGE">Large</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="pref-min-age" className="block text-xs font-semibold text-stone-700">
                Min Age (months)
              </label>
              <input
                id="pref-min-age"
                type="number"
                min="0"
                max="360"
                value={form.minAgeMonths}
                onChange={(e) => updateField('minAgeMonths', e.target.value)}
                placeholder="Any"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="pref-max-age" className="block text-xs font-semibold text-stone-700">
                Max Age (months)
              </label>
              <input
                id="pref-max-age"
                type="number"
                min="0"
                max="360"
                value={form.maxAgeMonths}
                onChange={(e) => updateField('maxAgeMonths', e.target.value)}
                placeholder="Any"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="pref-living" className="block text-xs font-semibold text-stone-700">
                Living Environment
              </label>
              <select
                id="pref-living"
                value={form.livingEnvironment}
                onChange={(e) => updateField('livingEnvironment', e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                <option value="ANY">Any</option>
                <option value="APARTMENT">Apartment</option>
                <option value="HOUSE_WITH_YARD">House with Yard</option>
                <option value="FARM">Farm / Large Property</option>
              </select>
            </div>

            <div>
              <label htmlFor="pref-activity" className="block text-xs font-semibold text-stone-700">
                Activity Level
              </label>
              <select
                id="pref-activity"
                value={form.activityLevel}
                onChange={(e) => updateField('activityLevel', e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                <option value="ANY">Any</option>
                <option value="LOW">Low</option>
                <option value="MODERATE">Moderate</option>
                <option value="HIGH">High</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="pref-experience" className="block text-xs font-semibold text-stone-700">
                Pet Experience
              </label>
              <select
                id="pref-experience"
                value={form.petExperience}
                onChange={(e) => updateField('petExperience', e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                <option value="FIRST_TIME">First-time Adopter</option>
                <option value="EXPERIENCED">Experienced</option>
                <option value="ANY">Any</option>
              </select>
            </div>

            <div>
              <label htmlFor="pref-distance" className="block text-xs font-semibold text-stone-700">
                Search Radius (km)
              </label>
              <input
                id="pref-distance"
                type="number"
                min="1"
                max="500"
                value={form.preferredDistanceKm}
                onChange={(e) => updateField('preferredDistanceKm', e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <p className="text-xs font-semibold text-stone-700">Household Compatibility</p>
            <div className="flex flex-wrap gap-4 text-sm text-charcoal">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.hasDogs}
                  onChange={(e) => updateField('hasDogs', e.target.checked)}
                />
                Has dogs
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.hasCats}
                  onChange={(e) => updateField('hasCats', e.target.checked)}
                />
                Has cats
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.hasChildren}
                  onChange={(e) => updateField('hasChildren', e.target.checked)}
                />
                Has children
              </label>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-stone-200 bg-off-white p-3">
            <div className="flex items-center justify-between">
              <label htmlFor="pref-area" className="text-xs font-semibold text-stone-700">
                Preferred Area / Location
              </label>
              <button
                type="button"
                onClick={handleUseBrowserLocation}
                className="inline-flex items-center gap-1 text-xs font-semibold text-forest-green hover:underline"
              >
                <MapPin className="h-3.5 w-3.5" />
                Use my location
              </button>
            </div>
            <input
              id="pref-area"
              type="text"
              value={form.areaLabel}
              onChange={(e) => updateField('areaLabel', e.target.value)}
              placeholder="e.g. C-Scheme, Jaipur"
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                aria-label="Latitude"
                type="number"
                step="any"
                value={form.latitude}
                onChange={(e) => updateField('latitude', e.target.value)}
                placeholder="Latitude (optional)"
                className="rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                aria-label="Longitude"
                type="number"
                step="any"
                value={form.longitude}
                onChange={(e) => updateField('longitude', e.target.value)}
                placeholder="Longitude (optional)"
                className="rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving || loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-forest-green px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Preferences & Refresh Matches'}
          </button>
        </form>

        <section className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-forest-green" />
              <h2 className="text-lg font-bold text-charcoal">Recommended for You</h2>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                recState.aiAvailable
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              {recState.aiAvailable ? 'AI Scoring Active' : 'AI Offline · Local Weighted Scoring'}
            </span>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
              Loading your adoption matches...
            </div>
          ) : recState.items.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
              No available adoption listings found yet. Save your preferences or check{' '}
              <Link to="/discover" className="font-semibold text-forest-green underline">
                Discover
              </Link>
              .
            </div>
          ) : (
            <div className="space-y-4">
              {recState.items.map((item) => (
                <article
                  key={item.animalId}
                  className="flex flex-col gap-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:flex-row"
                >
                  <div className="w-full shrink-0 sm:w-44">
                    <AnimalImage
                      src={item.primaryImageUrl}
                      alt={item.name || item.species}
                      aspect="4/3"
                      rounded="rounded-xl"
                      lazy
                      compact
                    />
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Link
                          to={`/animals/${item.animalId}`}
                          className="text-base font-bold text-charcoal hover:text-forest-green"
                        >
                          {item.name || 'Unnamed Pet'}
                        </Link>
                        <p className="text-xs text-stone-600">
                          {item.species} · {item.size} · {item.color}
                          {item.areaLabel ? ` · ${item.areaLabel}` : ''}
                          {item.distanceKm != null ? ` (${item.distanceKm} km)` : ''}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-warm-cream px-3 py-1 text-xs font-bold text-forest-green">
                        <Heart className="h-3.5 w-3.5" />
                        {Math.round(item.matchScore)}% match
                      </span>
                    </div>

                    <ul className="flex flex-wrap gap-1.5">
                      {item.reasons.map((reason) => (
                        <li
                          key={reason}
                          className="rounded-lg bg-off-white px-2.5 py-1 text-xs text-stone-700"
                        >
                          {reason}
                        </li>
                      ))}
                    </ul>

                    <div className="flex justify-end">
                      <Link
                        to={`/animals/${item.animalId}`}
                        className="text-xs font-semibold text-forest-green hover:underline"
                      >
                        View profile →
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
