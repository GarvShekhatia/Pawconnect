import { CheckCircle2, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  extractApiError,
  fetchAdminVolunteers,
  verifyAdminVolunteer,
} from '../../api/client.js';

export function AdminVolunteersPage() {
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAdminVolunteers({
        ...(statusFilter ? { verificationStatus: statusFilter } : {}),
      });
      setItems(data.items || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load volunteer applications'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleVerify(userId, verificationStatus) {
    setError('');
    setFeedback('');
    try {
      await verifyAdminVolunteer(userId, { verificationStatus });
      setFeedback(`Volunteer marked as ${verificationStatus}.`);
      await load();
    } catch (err) {
      setError(extractApiError(err, 'Failed to update volunteer status'));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-charcoal">Volunteer Verification Queue</h2>
        <select
          aria-label="Filter volunteer status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All applications</option>
          <option value="PENDING">Pending</option>
          <option value="VERIFIED">Verified</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-forest-green/30 bg-forest-green/10 px-4 py-3 text-sm text-forest-green">
          {feedback}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-stone-500">Loading applications...</p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
          No volunteer applications match this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((vol) => (
            <div
              key={vol.userId}
              className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
            >
              <div className="max-w-2xl space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-charcoal">{vol.fullName}</span>
                  <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold">
                    {vol.verificationStatus}
                  </span>
                </div>
                <p className="text-xs text-stone-500">
                  {vol.email} · {vol.city || 'No city'} · Radius {vol.serviceRadiusKm} km ·{' '}
                  {vol.hasTransport ? 'Has transport' : 'No transport'}
                </p>
                <p className="text-sm text-stone-700">{vol.bio}</p>
                <p className="text-xs text-stone-600">Experience: {vol.experience}</p>
              </div>

              <div className="flex gap-2">
                {vol.verificationStatus !== 'VERIFIED' && (
                  <button
                    type="button"
                    onClick={() => handleVerify(vol.userId, 'VERIFIED')}
                    className="inline-flex items-center gap-1 rounded-xl bg-forest-green px-3.5 py-2 text-xs font-semibold text-white hover:bg-forest-green-dark"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve
                  </button>
                )}
                {vol.verificationStatus !== 'REJECTED' && (
                  <button
                    type="button"
                    onClick={() => handleVerify(vol.userId, 'REJECTED')}
                    className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <XCircle className="h-4 w-4" />
                    Reject
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
