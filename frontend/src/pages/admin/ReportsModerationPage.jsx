import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  extractApiError,
  fetchAdminReports,
  removeAdminListing,
  resolveAdminReport,
} from '../../api/client.js';

export function ReportsModerationPage() {
  const [statusFilter, setStatusFilter] = useState('OPEN');
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAdminReports(statusFilter ? { status: statusFilter } : {});
      setReports(data.items || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load reports'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  async function handleResolve(reportId, status) {
    try {
      await resolveAdminReport(reportId, { status });
      void loadReports();
    } catch (err) {
      setError(extractApiError(err, 'Unable to update report'));
    }
  }

  async function handleRemoveListing(animalId, reason) {
    try {
      await removeAdminListing(animalId, reason || 'Removed after moderation review');
      void loadReports();
    } catch (err) {
      setError(extractApiError(err, 'Unable to remove listing'));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
        >
          <option value="OPEN">Open reports</option>
          <option value="">All reports</option>
          <option value="ACTION_TAKEN">Action taken</option>
          <option value="DISMISSED">Dismissed</option>
        </select>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
          Loading reports...
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
          No reports matching this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((r) => (
            <div key={r.id} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="rounded-full bg-warm-cream px-2.5 py-0.5 text-xs font-semibold text-charcoal">
                    {r.status} · {r.targetType}
                  </span>
                  <h2 className="mt-2 font-bold text-charcoal">{r.reason}</h2>
                  {r.description && <p className="mt-1 text-sm text-stone-700">{r.description}</p>}
                  <p className="mt-2 text-xs text-stone-500">
                    Reported by {r.reporter.fullName} ({r.reporter.email}) on{' '}
                    {new Date(r.createdAt).toLocaleString()}
                  </p>
                  {r.animal && (
                    <p className="mt-1 text-xs text-forest-green">
                      Target listing:{' '}
                      <Link to={`/animals/${r.animal.id}`} className="underline">
                        {r.animal.name || r.animal.species} ({r.animal.status})
                      </Link>
                    </p>
                  )}
                </div>

                {r.status === 'OPEN' && (
                  <div className="flex flex-wrap gap-2">
                    {r.animal && r.animal.status !== 'REMOVED' && (
                      <button
                        type="button"
                        onClick={() => handleRemoveListing(r.animal.id, r.reason)}
                        className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                      >
                        Remove Listing
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleResolve(r.id, 'DISMISSED')}
                      className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-semibold hover:bg-stone-100"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
