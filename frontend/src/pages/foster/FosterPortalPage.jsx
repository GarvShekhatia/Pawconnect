import { AlertCircle, CheckCircle2, Home, MapPin } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  createFosterRequest,
  extractApiError,
  extractApiFieldErrors,
  fetchAvailableFosters,
  fetchMyFosterProfile,
  fetchMyFosterRequests,
  fetchUserListings,
  updateFosterRequestStatus,
  upsertFosterProfile,
} from '../../api/client.js';
import { FieldError } from '../../components/FieldError.jsx';
import { useAuth } from '../../hooks/useAuth.js';

export function FosterPortalPage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [availableFosters, setAvailableFosters] = useState([]);
  const [requests, setRequests] = useState([]);
  const [myListings, setMyListings] = useState([]);
  const [speciesFilter, setSpeciesFilter] = useState('');
  const [inviteAnimalByFoster, setInviteAnimalByFoster] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [feedback, setFeedback] = useState('');

  const [preferredSpecies, setPreferredSpecies] = useState('BOTH');
  const [availableFrom, setAvailableFrom] = useState('2026-12-01');
  const [availableUntil, setAvailableUntil] = useState('');
  const [availableSpace, setAvailableSpace] = useState('');
  const [capacity, setCapacity] = useState(1);
  const [areaLabel, setAreaLabel] = useState('');
  const [latitude, setLatitude] = useState(26.9124);
  const [longitude, setLongitude] = useState(75.7873);
  const [experience, setExperience] = useState('');
  const [status, setStatus] = useState('AVAILABLE');

  const loadAll = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    setError('');
    try {
      const [profData, availData, reqData, listData] = await Promise.all([
        fetchMyFosterProfile(),
        fetchAvailableFosters(speciesFilter ? { species: speciesFilter } : {}),
        fetchMyFosterRequests(),
        fetchUserListings(user.id),
      ]);
      setProfile(profData);
      if (profData) {
        setPreferredSpecies(profData.preferredSpecies || 'BOTH');
        setAvailableFrom(
          profData.availableFrom ? String(profData.availableFrom).slice(0, 10) : '2026-12-01'
        );
        setAvailableUntil(
          profData.availableUntil ? String(profData.availableUntil).slice(0, 10) : ''
        );
        setAvailableSpace(profData.availableSpace || '');
        setCapacity(profData.capacity || 1);
        setAreaLabel(profData.areaLabel || '');
        if (profData.exactLocation) {
          setLatitude(profData.exactLocation.latitude);
          setLongitude(profData.exactLocation.longitude);
        }
        setExperience(profData.experience || '');
        setStatus(profData.status === 'PAUSED' ? 'PAUSED' : 'AVAILABLE');
      }
      setAvailableFosters(availData.items || []);
      setRequests(reqData.items || []);
      setMyListings(
        (listData.items || []).filter((a) => ['AVAILABLE', 'PENDING'].includes(a.status))
      );
    } catch (err) {
      setError(extractApiError(err, 'Unable to load foster management portal'));
    } finally {
      setLoading(false);
    }
  }, [user?.id, speciesFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleProfileSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setFieldErrors({});
    setFeedback('');
    try {
      const saved = await upsertFosterProfile({
        preferredSpecies,
        availableFrom,
        availableUntil: availableUntil || null,
        availableSpace,
        capacity: Number(capacity),
        latitude: Number(latitude),
        longitude: Number(longitude),
        areaLabel,
        experience,
        status,
      });
      setProfile(saved);
      setFeedback('Foster caregiver profile saved.');
      await loadAll();
    } catch (err) {
      setFieldErrors(extractApiFieldErrors(err));
      setError(extractApiError(err, 'Failed to save foster profile'));
    } finally {
      setSaving(false);
    }
  }

  async function handleInviteFoster(fosterUserId) {
    const animalId = inviteAnimalByFoster[fosterUserId] || myListings[0]?.id;
    if (!animalId) return;
    setError('');
    setFeedback('');
    try {
      await createFosterRequest({
        animalId,
        fosterUserId,
        startDate: new Date().toISOString().slice(0, 10),
        notes: 'Foster placement invitation from listing owner.',
      });
      setFeedback('Foster request sent to caregiver.');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not send foster request'));
    }
  }

  async function handleStatusTransition(requestId, nextStatus) {
    setError('');
    setFeedback('');
    try {
      await updateFosterRequestStatus(requestId, { status: nextStatus });
      setFeedback(`Foster request updated to ${nextStatus}.`);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not update foster request'));
    }
  }

  if (loading) {
    return <div className="p-10 text-center text-sm text-stone-600">Loading foster portal...</div>;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">Foster Care Portal</h1>
          <p className="text-sm text-stone-600">
            Offer temporary foster care, find available foster homes, and track placements
          </p>
        </div>
        {profile && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-forest-green/10 px-3.5 py-1.5 text-xs font-bold text-forest-green">
            <Home className="h-4 w-4" />
            Profile: {profile.status} (Capacity {profile.capacity})
          </span>
        )}
      </div>

      {error && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}
      {feedback && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-forest-green/30 bg-forest-green/10 px-4 py-3 text-sm text-forest-green">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {feedback}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleProfileSubmit}
          className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-lg font-bold text-charcoal">
            {profile ? 'My Foster Caregiver Profile' : 'Become a Foster Caregiver'}
          </h2>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="foster-species" className="mb-1 block text-xs font-semibold text-stone-700">
                Preferred Species
              </label>
              <select
                id="foster-species"
                value={preferredSpecies}
                onChange={(e) => setPreferredSpecies(e.target.value)}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                <option value="DOG">Dogs</option>
                <option value="CAT">Cats</option>
                <option value="BOTH">Dogs &amp; Cats</option>
              </select>
            </div>
            <div>
              <label htmlFor="foster-capacity" className="mb-1 block text-xs font-semibold text-stone-700">
                Max Animals (Capacity)
              </label>
              <input
                id="foster-capacity"
                type="number"
                min={1}
                max={20}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <FieldError error={fieldErrors.capacity} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="foster-from" className="mb-1 block text-xs font-semibold text-stone-700">
                Available From
              </label>
              <input
                id="foster-from"
                type="date"
                required
                value={availableFrom}
                onChange={(e) => setAvailableFrom(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <FieldError error={fieldErrors.availableFrom} />
            </div>
            <div>
              <label htmlFor="foster-until" className="mb-1 block text-xs font-semibold text-stone-700">
                Available Until (optional)
              </label>
              <input
                id="foster-until"
                type="date"
                value={availableUntil}
                onChange={(e) => setAvailableUntil(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <FieldError error={fieldErrors.availableUntil} />
            </div>
          </div>

          <div>
            <label htmlFor="foster-space" className="mb-1 block text-xs font-semibold text-stone-700">
              Available Space
            </label>
            <input
              id="foster-space"
              type="text"
              required
              value={availableSpace}
              onChange={(e) => setAvailableSpace(e.target.value)}
              placeholder="e.g., Quiet spare bedroom and enclosed balcony"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <FieldError error={fieldErrors.availableSpace} />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label htmlFor="foster-area" className="mb-1 block text-xs font-semibold text-stone-700">
                Area Label
              </label>
              <input
                id="foster-area"
                type="text"
                required
                value={areaLabel}
                onChange={(e) => setAreaLabel(e.target.value)}
                placeholder="C-Scheme, Jaipur"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <FieldError error={fieldErrors.areaLabel} />
            </div>
            <div>
              <label htmlFor="foster-lat" className="mb-1 block text-xs font-semibold text-stone-700">
                Latitude
              </label>
              <input
                id="foster-lat"
                type="number"
                step="any"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <FieldError error={fieldErrors.latitude} />
            </div>
            <div>
              <label htmlFor="foster-lng" className="mb-1 block text-xs font-semibold text-stone-700">
                Longitude
              </label>
              <input
                id="foster-lng"
                type="number"
                step="any"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <FieldError error={fieldErrors.longitude} />
            </div>
          </div>

          <div>
            <label htmlFor="foster-exp" className="mb-1 block text-xs font-semibold text-stone-700">
              Experience &amp; Notes
            </label>
            <textarea
              id="foster-exp"
              rows={2}
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
              placeholder="Experience with puppies, kittens, medication, or separation spaces..."
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              aria-label="Foster profile status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              <option value="AVAILABLE">Available</option>
              <option value="PAUSED">Paused</option>
            </select>

            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-forest-green px-5 py-2.5 text-sm font-semibold text-white hover:bg-forest-green-dark disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Foster Profile'}
            </button>
          </div>
        </form>

        <div className="space-y-6">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-charcoal">My Foster Requests &amp; Placements</h2>
            {requests.length === 0 ? (
              <p className="mt-2 text-sm text-stone-500">No foster requests yet.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {requests.map((r) => {
                  const approverId =
                    r.requesterId === r.animal.ownerId ? r.fosterUserId : r.animal.ownerId;
                  const canApprove =
                    r.status === 'REQUESTED' && (user?.id === approverId || user?.role === 'ADMIN');
                  const canCancel = ['REQUESTED', 'APPROVED'].includes(r.status);

                  return (
                    <div key={r.id} className="rounded-xl border border-stone-200 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link
                          to={`/animals/${r.animalId}`}
                          className="font-bold text-charcoal hover:text-forest-green"
                        >
                          {r.animal.name || r.animal.species} ({r.animal.breed})
                        </Link>
                        <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold">
                          {r.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-stone-600">
                        Foster: {r.fosterUser.fullName} · Start: {String(r.startDate).slice(0, 10)}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {canApprove && (
                          <button
                            type="button"
                            onClick={() => handleStatusTransition(r.id, 'APPROVED')}
                            className="rounded-lg bg-forest-green px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Approve
                          </button>
                        )}
                        {r.status === 'APPROVED' && (
                          <button
                            type="button"
                            onClick={() => handleStatusTransition(r.id, 'ACTIVE')}
                            className="rounded-lg bg-soft-orange px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Start Foster (Active)
                          </button>
                        )}
                        {r.status === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => handleStatusTransition(r.id, 'COMPLETED')}
                            className="rounded-lg bg-forest-green px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Mark Completed
                          </button>
                        )}
                        {canCancel && (
                          <button
                            type="button"
                            onClick={() => handleStatusTransition(r.id, 'CANCELLED')}
                            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-charcoal">Available Foster Homes</h2>
              <select
                aria-label="Filter foster species"
                value={speciesFilter}
                onChange={(e) => setSpeciesFilter(e.target.value)}
                className="rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">All species</option>
                <option value="DOG">Dogs</option>
                <option value="CAT">Cats</option>
                <option value="BOTH">Dogs &amp; Cats</option>
              </select>
            </div>
            {availableFosters.length === 0 ? (
              <p className="mt-2 text-sm text-stone-500">No available foster caregivers match.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {availableFosters.map((f) => (
                  <div key={f.id} className="rounded-xl border border-stone-200 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-charcoal">{f.fullName}</span>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-forest-green">
                        {f.preferredSpecies} · Cap {f.capacity}
                      </span>
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-xs text-stone-600">
                      <MapPin className="h-3.5 w-3.5 text-forest-green" />
                      {f.areaLabel} (approx.) · {f.availableSpace}
                    </p>
                    {f.userId !== user?.id && myListings.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Select animal to place with ${f.fullName}`}
                          value={inviteAnimalByFoster[f.userId] || myListings[0]?.id}
                          onChange={(e) =>
                            setInviteAnimalByFoster((prev) => ({
                              ...prev,
                              [f.userId]: e.target.value,
                            }))
                          }
                          className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs"
                        >
                          {myListings.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name || a.species} ({a.listingType})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleInviteFoster(f.userId)}
                          className="rounded-lg bg-forest-green px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Request Foster
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
