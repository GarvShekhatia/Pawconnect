import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { extractApiError, fetchAdminDashboard } from '../../api/client.js';

export function AdminDashboardPage() {
  const [counts, setCounts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError('');
      try {
        const data = await fetchAdminDashboard();
        setCounts(data);
      } catch (err) {
        setError(extractApiError(err, 'Failed to load admin dashboard'));
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  if (loading) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
        Loading platform statistics...
      </div>
    );
  }

  if (error || !counts) {
    return (
      <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        {error || 'Unable to load dashboard'}
      </div>
    );
  }

  const cards = [
    { label: 'Total Users', value: counts.totalUsers, tone: 'text-charcoal' },
    { label: 'Suspended Users', value: counts.suspendedUsers, tone: 'text-red-700' },
    { label: 'Active Animal Listings', value: counts.totalListings, tone: 'text-forest-green' },
    { label: 'Active Adoptions', value: counts.activeAdoptionListings, tone: 'text-forest-green' },
    { label: 'Active Rescues', value: counts.activeRescueRequests, tone: 'text-soft-orange' },
    { label: 'Completed Adoptions', value: counts.completedAdoptions, tone: 'text-forest-green' },
    { label: 'Open Reports', value: counts.openReports, tone: 'text-soft-orange' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              {card.label}
            </p>
            <p className={`mt-2 text-3xl font-extrabold ${card.tone}`}>{card.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Link
          to="/admin/users"
          className="rounded-2xl border border-stone-200 bg-warm-cream/60 p-5 transition hover:border-forest-green"
        >
          <h2 className="font-bold text-charcoal">Manage Users →</h2>
          <p className="mt-1 text-xs text-stone-600">Search accounts, suspend, or restore access.</p>
        </Link>
        <Link
          to="/admin/reports"
          className="rounded-2xl border border-stone-200 bg-warm-cream/60 p-5 transition hover:border-soft-orange"
        >
          <h2 className="font-bold text-charcoal">Review Reports →</h2>
          <p className="mt-1 text-xs text-stone-600">Inspect flagged listings and remove policy violations.</p>
        </Link>
        <Link
          to="/admin/audit-logs"
          className="rounded-2xl border border-stone-200 bg-warm-cream/60 p-5 transition hover:border-forest-green"
        >
          <h2 className="font-bold text-charcoal">View Audit Logs →</h2>
          <p className="mt-1 text-xs text-stone-600">Review immutable administrative history.</p>
        </Link>
      </div>
    </div>
  );
}
