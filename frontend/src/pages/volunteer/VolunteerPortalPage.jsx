import { AlertCircle, CheckCircle2, MapPin, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  acceptRescueRequest,
  applyVolunteer,
  declineRescueRequest,
  extractApiError,
  extractApiFieldErrors,
  fetchMyVolunteerProfile,
  fetchNearbyRescues,
  updateVolunteerAvailability,
} from '../../api/client.js';
import { FieldError } from '../../components/FieldError.jsx';
import { SPECIES_LABELS } from '../../utils/formatters.js';

export function VolunteerPortalPage() {
  const [profile, setProfile] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [nearbyRescues, setNearbyRescues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const [bio, setBio] = useState('');
  const [experience, setExperience] = useState('');
  const [hasTransport, setHasTransport] = useState(false);
  const [serviceRadiusKm, setServiceRadiusKm] = useState(10);
  const [latitude, setLatitude] = useState(26.9124);
  const [longitude, setLongitude] = useState(75.7873);

  const loadPortal = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchMyVolunteerProfile();
      setProfile(data.profile);
      setAssignments(data.assignments || []);
      if (data.profile) {
        setBio(data.profile.bio || '');
        setExperience(data.profile.experience || '');
        setHasTransport(Boolean(data.profile.hasTransport));
        setServiceRadiusKm(data.profile.serviceRadiusKm || 10);
        if (data.profile.baseLocation) {
          setLatitude(data.profile.baseLocation.latitude);
          setLongitude(data.profile.baseLocation.longitude);
        }
        if (data.profile.verificationStatus === 'VERIFIED') {
          const lat = data.profile.baseLocation?.latitude ?? 26.9124;
          const lng = data.profile.baseLocation?.longitude ?? 75.7873;
          const radiusMeters = (data.profile.serviceRadiusKm || 10) * 1000;
          const nearbyData = await fetchNearbyRescues({
            latitude: lat,
            longitude: lng,
            radius: radiusMeters,
          });
          setNearbyRescues(nearbyData.items || []);
        } else {
          setNearbyRescues([]);
        }
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to load volunteer portal'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPortal();
  }, [loadPortal]);

  async function handleApplySubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setFieldErrors({});
    setFeedback('');
    try {
      const saved = await applyVolunteer({
        bio,
        experience,
        hasTransport,
        serviceRadiusKm: Number(serviceRadiusKm),
        latitude: Number(latitude),
        longitude: Number(longitude),
      });
      setProfile(saved);
      setFeedback('Volunteer profile saved. Status: ' + saved.verificationStatus);
      await loadPortal();
    } catch (err) {
      setFieldErrors(extractApiFieldErrors(err));
      setError(extractApiError(err, 'Failed to submit volunteer application'));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleAvailability(nextAvailable) {
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const updated = await updateVolunteerAvailability({
        isAvailable: nextAvailable,
        serviceRadiusKm: Number(serviceRadiusKm),
        latitude: Number(latitude),
        longitude: Number(longitude),
      });
      setProfile(updated);
      setFeedback(
        updated.isAvailable
          ? 'You are now available for nearby rescue alerts.'
          : 'Availability paused.'
      );
      await loadPortal();
    } catch (err) {
      setError(extractApiError(err, 'Unable to update availability'));
    } finally {
      setSaving(false);
    }
  }

  async function handleAccept(rescueId) {
    setError('');
    setFeedback('');
    try {
      await acceptRescueRequest(rescueId);
      setFeedback('Rescue accepted exclusively! Exact coordinates are now visible.');
      await loadPortal();
    } catch (err) {
      setError(extractApiError(err, 'Could not accept rescue request'));
    }
  }

  async function handleDecline(rescueId) {
    setError('');
    setFeedback('');
    try {
      await declineRescueRequest(rescueId);
      setFeedback('Assignment declined and returned to open queue.');
      await loadPortal();
    } catch (err) {
      setError(extractApiError(err, 'Could not decline rescue assignment'));
    }
  }

  if (loading) {
    return <div className="p-10 text-center text-sm text-stone-600">Loading volunteer portal...</div>;
  }

  const isVerified = profile?.verificationStatus === 'VERIFIED';

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">Volunteer Rescue Portal</h1>
          <p className="text-sm text-stone-600">
            Apply for volunteer verification, manage rescue availability, and coordinate tasks
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold ${
            isVerified
              ? 'bg-forest-green text-white'
              : profile?.verificationStatus === 'PENDING'
              ? 'bg-amber-100 text-amber-900'
              : 'bg-stone-200 text-stone-700'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          Status: {profile?.verificationStatus || 'NOT APPLIED'}
        </span>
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

      {isVerified && (
        <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-charcoal">Availability &amp; Dispatch Settings</h2>
              <p className="text-xs text-stone-600">
                Receive nearby rescue alerts within {profile.serviceRadiusKm} km of your base point.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleToggleAvailability(!profile.isAvailable)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                profile.isAvailable
                  ? 'bg-forest-green text-white hover:bg-forest-green-dark'
                  : 'border border-stone-300 bg-off-white text-charcoal hover:bg-warm-cream'
              }`}
            >
              {profile.isAvailable ? 'Available for Rescues (Pause)' : 'Go Available for Rescues'}
            </button>
          </div>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleApplySubmit}
          className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-lg font-bold text-charcoal">
            {profile ? 'Volunteer Profile & Application' : 'Apply as a Community Volunteer'}
          </h2>

          <div>
            <label htmlFor="vol-bio" className="mb-1 block text-xs font-semibold text-stone-700">
              Motivation &amp; Bio
            </label>
            <textarea
              id="vol-bio"
              rows={3}
              required
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Share why you want to assist with rescues and your typical availability..."
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <FieldError error={fieldErrors.bio} />
          </div>

          <div>
            <label htmlFor="vol-exp" className="mb-1 block text-xs font-semibold text-stone-700">
              Animal Handling Experience
            </label>
            <textarea
              id="vol-exp"
              rows={2}
              required
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
              placeholder="First aid, foster experience, feeding drives, safe crate transport..."
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <FieldError error={fieldErrors.experience} />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="vol-radius" className="mb-1 block text-xs font-semibold text-stone-700">
                Radius (km)
              </label>
              <input
                id="vol-radius"
                type="number"
                min={1}
                max={50}
                value={serviceRadiusKm}
                onChange={(e) => setServiceRadiusKm(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <FieldError error={fieldErrors.serviceRadiusKm} />
            </div>
            <div>
              <label htmlFor="vol-lat" className="mb-1 block text-xs font-semibold text-stone-700">
                Base Latitude
              </label>
              <input
                id="vol-lat"
                type="number"
                step="any"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <FieldError error={fieldErrors.latitude} />
            </div>
            <div>
              <label htmlFor="vol-lng" className="mb-1 block text-xs font-semibold text-stone-700">
                Base Longitude
              </label>
              <input
                id="vol-lng"
                type="number"
                step="any"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <FieldError error={fieldErrors.longitude} />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-charcoal">
            <input
              type="checkbox"
              checked={hasTransport}
              onChange={(e) => setHasTransport(e.target.checked)}
              className="h-4 w-4 rounded border-stone-300"
            />
            I have access to pet-safe transport
          </label>

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-forest-green px-5 py-2.5 text-sm font-semibold text-white hover:bg-forest-green-dark disabled:opacity-60"
          >
            {saving ? 'Saving...' : profile ? 'Update Volunteer Profile' : 'Submit Application'}
          </button>
        </form>

        <div className="space-y-6">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-charcoal">My Assigned Rescues</h2>
            {assignments.length === 0 ? (
              <p className="mt-2 text-sm text-stone-500">No rescue assignments yet.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {assignments.map((item) => (
                  <div key={item.id} className="rounded-xl border border-stone-200 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        to={`/rescue/${item.id}`}
                        className="font-bold text-charcoal hover:text-forest-green"
                      >
                        {SPECIES_LABELS[item.species] || item.species} — {item.emergencyType}
                      </Link>
                      <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold">
                        {item.status}
                      </span>
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-xs text-stone-600">
                      <MapPin className="h-3.5 w-3.5 text-forest-green" />
                      {item.areaLabel}
                      {item.exactLocation &&
                        ` · Exact: ${item.exactLocation.latitude}, ${item.exactLocation.longitude}`}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {item.status === 'ASSIGNED' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleAccept(item.id)}
                            className="rounded-lg bg-forest-green px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Accept Dispatch
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDecline(item.id)}
                            className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700"
                          >
                            Decline
                          </button>
                        </>
                      )}
                      <Link
                        to={`/rescue/${item.id}`}
                        className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-charcoal hover:bg-warm-cream"
                      >
                        Open Case
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {isVerified && (
            <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-charcoal">Nearby Open Rescues</h2>
              {nearbyRescues.length === 0 ? (
                <p className="mt-2 text-sm text-stone-500">
                  No open rescue requests within your {serviceRadiusKm} km radius.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {nearbyRescues.map((r) => (
                    <div key={r.id} className="rounded-xl border border-stone-200 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          to={`/rescue/${r.id}`}
                          className="font-bold text-charcoal hover:text-forest-green"
                        >
                          {SPECIES_LABELS[r.species] || r.species} — {r.emergencyType}
                        </Link>
                        <span className="rounded-full bg-soft-orange px-2.5 py-0.5 text-xs font-bold text-white">
                          {r.urgency}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-stone-600">
                        {r.location?.areaLabel}
                        {r.distanceMeters != null && ` · ~${(r.distanceMeters / 1000).toFixed(1)} km away`}
                      </p>
                      <div className="mt-2.5 flex gap-2">
                        {r.status === 'OPEN' && (
                          <button
                            type="button"
                            onClick={() => handleAccept(r.id)}
                            className="rounded-lg bg-forest-green px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Accept Rescue
                          </button>
                        )}
                        <Link
                          to={`/rescue/${r.id}`}
                          className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold"
                        >
                          Details
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
