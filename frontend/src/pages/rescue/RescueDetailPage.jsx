import { AlertTriangle, MapPin, UserCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  acceptRescueRequest,
  assignRescueVolunteer,
  declineRescueRequest,
  extractApiError,
  fetchMyVolunteerProfile,
  fetchRescueById,
  fetchVerifiedVolunteers,
  updateRescueStatus,
} from '../../api/client.js';
import { AnimalImage } from '../../components/AnimalImage.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { SPECIES_LABELS } from '../../utils/formatters.js';

export function RescueDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [rescue, setRescue] = useState(null);
  const [volunteerProfile, setVolunteerProfile] = useState(null);
  const [verifiedVolunteers, setVerifiedVolunteers] = useState([]);
  const [selectedVolunteerId, setSelectedVolunteerId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchRescueById(id);
      setRescue(data);
      if (user) {
        try {
          const volRes = await fetchMyVolunteerProfile();
          setVolunteerProfile(volRes?.profile || null);
        } catch {
          setVolunteerProfile(null);
        }
        if (user.role === 'ADMIN') {
          try {
            const vols = await fetchVerifiedVolunteers();
            setVerifiedVolunteers(vols || []);
          } catch {
            setVerifiedVolunteers([]);
          }
        }
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to load rescue details'));
    } finally {
      setLoading(false);
    }
  }, [id, user]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAccept() {
    setError('');
    try {
      const updated = await acceptRescueRequest(id, { note: note.trim() || undefined });
      setRescue(updated);
      setNote('');
    } catch (err) {
      setError(extractApiError(err, 'Unable to accept rescue request'));
    }
  }

  async function handleDecline() {
    setError('');
    try {
      const updated = await declineRescueRequest(id, { note: note.trim() || undefined });
      setRescue(updated);
      setNote('');
    } catch (err) {
      setError(extractApiError(err, 'Unable to decline rescue assignment'));
    }
  }

  async function handleAssign() {
    if (!selectedVolunteerId) return;
    setError('');
    try {
      const updated = await assignRescueVolunteer(id, {
        volunteerId: selectedVolunteerId,
        note: note.trim() || undefined,
      });
      setRescue(updated);
      setNote('');
    } catch (err) {
      setError(extractApiError(err, 'Unable to assign volunteer'));
    }
  }

  async function handleStatusChange(status) {
    setError('');
    try {
      const updated = await updateRescueStatus(id, {
        status,
        note: note.trim() || undefined,
        completionNotes: status === 'RESCUED' ? note.trim() || 'Rescue completed' : undefined,
      });
      setRescue(updated);
      setNote('');
    } catch (err) {
      setError(extractApiError(err, 'Unable to update rescue status'));
    }
  }

  if (loading) return <div className="p-10 text-center text-sm text-stone-600">Loading rescue...</div>;
  if (error && !rescue) {
    return (
      <div className="mx-auto max-w-3xl p-6 text-sm text-red-700">
        {error}
      </div>
    );
  }
  if (!rescue) {
    return (
      <div className="mx-auto max-w-3xl p-6 text-sm text-red-700">
        Rescue request not found
      </div>
    );
  }

  const isVerifiedVol = volunteerProfile?.verificationStatus === 'VERIFIED';
  const isAssignedVol = Boolean(user && rescue.assignedVolunteerId === user.id);
  const isReporterOrAdmin = Boolean(user && (user.id === rescue.reporterId || user.role === 'ADMIN'));
  const canAccept =
    isVerifiedVol &&
    (rescue.status === 'OPEN' || (rescue.status === 'ASSIGNED' && isAssignedVol));
  const canDecline = isVerifiedVol && rescue.status === 'ASSIGNED' && isAssignedVol;
  const canManage = isReporterOrAdmin || isAssignedVol;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 sm:text-sm">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-soft-orange" />
        <span>
          For immediate medical emergencies, contact local emergency veterinary services.
        </span>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full bg-soft-orange px-3 py-1 text-xs font-bold text-white">
              {rescue.urgency}
            </span>
            <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-charcoal">
              {rescue.status}
            </span>
            {rescue.assignedVolunteerName && (
              <span className="inline-flex items-center gap-1 rounded-full bg-forest-green/10 px-3 py-1 text-xs font-semibold text-forest-green">
                <UserCheck className="h-3.5 w-3.5" />
                Volunteer: {rescue.assignedVolunteerName}
              </span>
            )}
          </div>
          <span className="text-xs text-stone-500">
            Reported {new Date(rescue.createdAt).toLocaleString()}
          </span>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        <h1 className="mt-3 text-2xl font-bold text-charcoal">
          {SPECIES_LABELS[rescue.species] || rescue.species} ({rescue.animalCount}) — {rescue.emergencyType}
        </h1>
        <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-stone-600">
          <MapPin className="h-4 w-4 text-forest-green" />
          {rescue.location?.areaLabel} (approx. public coordinates)
        </p>

        {rescue.exactLocation && (
          <p className="mt-1 font-mono text-xs text-forest-green">
            Exact coordinates (visible only to reporter/assigned volunteer/admin):{' '}
            {rescue.exactLocation.latitude}, {rescue.exactLocation.longitude}
          </p>
        )}

        <p className="mt-4 whitespace-pre-line text-sm text-stone-700">{rescue.description}</p>

        {rescue.images?.length > 0 && (
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {rescue.images.map((img) => (
              <AnimalImage
                key={img.id}
                src={img.imageUrl}
                alt="Rescue photo"
                aspect="4/3"
                rounded="rounded-xl"
                lazy
              />
            ))}
          </div>
        )}

        {(canAccept || canDecline || (canManage && !['CLOSED', 'CANCELLED'].includes(rescue.status)) || (user?.role === 'ADMIN' && rescue.status === 'OPEN')) && (
          <div className="mt-6 space-y-3 rounded-xl border border-stone-200 bg-off-white p-4">
            <p className="text-xs font-bold uppercase text-stone-600">Volunteer &amp; Status Actions</p>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Progress, dispatch, or completion note..."
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            />
            <div className="flex flex-wrap gap-2">
              {canAccept && (
                <button
                  type="button"
                  onClick={handleAccept}
                  className="rounded-xl bg-forest-green px-4 py-2 text-xs font-semibold text-white hover:bg-forest-green-dark"
                >
                  Accept Rescue
                </button>
              )}
              {canDecline && (
                <button
                  type="button"
                  onClick={handleDecline}
                  className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700"
                >
                  Decline Assignment
                </button>
              )}
              {isAssignedVol && rescue.status === 'ACCEPTED' && (
                <button
                  type="button"
                  onClick={() => handleStatusChange('IN_PROGRESS')}
                  className="rounded-xl bg-soft-orange px-4 py-2 text-xs font-semibold text-white"
                >
                  Start Rescue (In Progress)
                </button>
              )}
              {canManage &&
                !['CLOSED', 'CANCELLED'].includes(rescue.status) &&
                rescue.status !== 'RESCUED' && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange('RESCUED')}
                    className="rounded-xl bg-forest-green px-4 py-2 text-xs font-semibold text-white"
                  >
                    Mark Rescued
                  </button>
                )}
              {canManage && !['CLOSED', 'CANCELLED'].includes(rescue.status) && (
                <button
                  type="button"
                  onClick={() => handleStatusChange('CLOSED')}
                  className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold"
                >
                  Close Request
                </button>
              )}
              {isReporterOrAdmin && ['OPEN', 'ASSIGNED'].includes(rescue.status) && (
                <button
                  type="button"
                  onClick={() => handleStatusChange('CANCELLED')}
                  className="rounded-xl border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700"
                >
                  Cancel Request
                </button>
              )}
            </div>

            {user?.role === 'ADMIN' && rescue.status === 'OPEN' && verifiedVolunteers.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-t border-stone-200 pt-3">
                <select
                  aria-label="Select verified volunteer"
                  value={selectedVolunteerId}
                  onChange={(e) => setSelectedVolunteerId(e.target.value)}
                  className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="">Dispatch to verified volunteer...</option>
                  {verifiedVolunteers.map((v) => (
                    <option key={v.userId} value={v.userId}>
                      {v.fullName} ({v.city || 'Local'} · {v.isAvailable ? 'Available' : 'Standby'})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedVolunteerId}
                  onClick={handleAssign}
                  className="rounded-xl bg-charcoal px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Assign Volunteer
                </button>
              </div>
            )}
          </div>
        )}

        <div className="mt-6 border-t border-stone-100 pt-4">
          <h2 className="text-sm font-bold text-charcoal">Timeline</h2>
          <ul className="mt-3 space-y-2 text-xs text-stone-700">
            {(rescue.updates || []).map((u) => (
              <li key={u.id} className="rounded-lg bg-off-white px-3 py-2">
                <span className="font-semibold">{u.toStatus}</span> by {u.actorName} ·{' '}
                {new Date(u.createdAt).toLocaleString()}
                {u.note && <p className="mt-0.5 text-stone-600">{u.note}</p>}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
