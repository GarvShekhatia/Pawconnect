import { CheckCircle2, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  extractApiError,
  fetchOrganizations,
  verifyAdminOrganization,
} from '../../api/client.js';

export function AdminOrganizationsPage() {
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchOrganizations(
        statusFilter ? { verificationStatus: statusFilter } : {}
      );
      setItems(data.items || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load organizations'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleVerify(orgId, verificationStatus) {
    setError('');
    setFeedback('');
    try {
      await verifyAdminOrganization(orgId, { verificationStatus });
      setFeedback(`Organization marked as ${verificationStatus}.`);
      await load();
    } catch (err) {
      setError(extractApiError(err, 'Could not update organization status'));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-charcoal">Organization Verification Queue</h2>
        <select
          aria-label="Filter organization status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All organizations</option>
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
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {feedback}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-stone-500">Loading organizations...</p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
          No organizations match this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((org) => (
            <div
              key={org.id}
              className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-charcoal">{org.name}</span>
                  <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold">
                    {org.verificationStatus}
                  </span>
                </div>
                <p className="text-xs text-stone-500">
                  {org.contactEmail} · {org.city}
                  {org.registrationNumber ? ` · Reg: ${org.registrationNumber}` : ''}
                </p>
                {org.description && <p className="text-sm text-stone-700">{org.description}</p>}
              </div>

              <div className="flex gap-2">
                {org.verificationStatus !== 'VERIFIED' && (
                  <button
                    type="button"
                    onClick={() => handleVerify(org.id, 'VERIFIED')}
                    className="inline-flex items-center gap-1 rounded-xl bg-forest-green px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve
                  </button>
                )}
                {org.verificationStatus !== 'REJECTED' && (
                  <button
                    type="button"
                    onClick={() => handleVerify(org.id, 'REJECTED')}
                    className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700"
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
