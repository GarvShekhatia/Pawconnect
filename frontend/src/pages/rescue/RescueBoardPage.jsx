import { AlertTriangle, MapPin, PlusCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { extractApiError, fetchRescueRequests } from '../../api/client.js';
import { AnimalImage } from '../../components/AnimalImage.jsx';
import { SPECIES_LABELS } from '../../utils/formatters.js';

const URGENCY_BADGES = {
  CRITICAL: 'bg-red-700 text-white',
  HIGH: 'bg-soft-orange text-white',
  MEDIUM: 'bg-amber-500 text-white',
  LOW: 'bg-stone-600 text-white',
};

export function RescueBoardPage() {
  const [urgency, setUrgency] = useState('');
  const [status, setStatus] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadRescues = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchRescueRequests({
        ...(urgency ? { urgency } : {}),
        ...(status ? { status } : {}),
      });
      setItems(data.items || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load rescue requests'));
    } finally {
      setLoading(false);
    }
  }, [urgency, status]);

  useEffect(() => {
    void loadRescues();
  }, [loadRescues]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-soft-orange" />
        <div>
          <p className="font-bold">Emergency Notice</p>
          <p className="mt-0.5 text-xs sm:text-sm">
            PawConnect is a community coordination platform and not an emergency veterinary service.{' '}
            <strong>For immediate medical emergencies, contact local emergency veterinary services.</strong>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">Rescue Requests</h1>
          <p className="text-sm text-stone-600">
            Track active rescue reports and urgent community assistance needs
          </p>
        </div>

        <Link
          to="/rescue/new"
          className="inline-flex items-center gap-2 rounded-xl bg-soft-orange px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90"
        >
          <PlusCircle className="h-4 w-4" />
          Report a Rescue
        </Link>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <select
          aria-label="Filter urgency"
          value={urgency}
          onChange={(e) => setUrgency(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All urgencies</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>

        <select
          aria-label="Filter status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          <option value="OPEN">Open</option>
          <option value="RESCUED">Rescued</option>
          <option value="CLOSED">Closed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {error && (
        <div role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-600">
          Loading rescue requests...
        </div>
      ) : items.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-600">
          No rescue requests match your filters.
        </div>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((r) => (
            <Link
              key={r.id}
              to={`/rescue/${r.id}`}
              className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm transition hover:shadow-md"
            >
              <AnimalImage
                src={r.primaryImageUrl}
                alt={`${SPECIES_LABELS[r.species] || r.species} rescue`}
                aspect="16/9"
                rounded="rounded-none"
                lazy
                compact
              >
                <span
                  className={`absolute left-3 top-3 rounded-full px-3 py-0.5 text-xs font-bold ${
                    URGENCY_BADGES[r.urgency] || 'bg-stone-700 text-white'
                  }`}
                >
                  {r.urgency}
                </span>
                <span className="absolute right-3 top-3 rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-semibold text-charcoal">
                  {r.status}
                </span>
              </AnimalImage>

              <div className="flex flex-1 flex-col p-4">
                <h2 className="font-bold text-charcoal">
                  {SPECIES_LABELS[r.species] || r.species} ({r.animalCount}) — {r.emergencyType}
                </h2>
                <p className="mt-1 line-clamp-2 text-sm text-stone-700">{r.description}</p>
                <p className="mt-auto inline-flex items-center gap-1 pt-3 text-xs text-stone-600">
                  <MapPin className="h-3.5 w-3.5 text-forest-green" />
                  {r.location?.areaLabel} (approx.)
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
