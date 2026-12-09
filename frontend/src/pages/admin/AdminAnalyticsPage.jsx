import { useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, Database, HeartHandshake, ShieldAlert } from 'lucide-react';
import { extractApiError, fetchAdminAnalytics } from '../../api/client';

function BreakdownCard({ title, rows, labelKey = 'status' }) {
  const max = Math.max(...rows.map((r) => Number(r.count || 0)), 1);
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-bold text-charcoal">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-xs text-stone-500">No records recorded yet.</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {rows.map((row, idx) => {
            const label =
              typeof labelKey === 'function' ? labelKey(row) : row[labelKey] || 'UNKNOWN';
            const count = Number(row.count || 0);
            const pct = Math.round((count / max) * 100);
            return (
              <li key={`${label}-${idx}`} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-stone-700">{label}</span>
                  <span className="font-bold text-charcoal">{count}</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-stone-100">
                  <div
                    className="h-full rounded-full bg-forest-green"
                    style={{ width: `${Math.max(pct, count > 0 ? 6 : 0)}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function AdminAnalyticsPage() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchAdminAnalytics()
      .then((data) => {
        if (active) setAnalytics(data);
      })
      .catch((err) => {
        if (active) setError(extractApiError(err, 'Failed to load analytics'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
        Loading platform analytics...
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
        {error}
      </div>
    );
  }

  const s = analytics?.summary || {};
  const daily = analytics?.dailyActivity || [];
  const maxDaily = Math.max(
    ...daily.map((d) => Math.max(Number(d.new_listings || 0), Number(d.adoption_applications || 0))),
    1
  );

  const kpis = [
    { label: 'Total Users', value: s.totalUsers ?? 0, sub: `+${s.usersLast30d ?? 0} in 30d`, icon: BarChart3 },
    { label: 'Active Listings', value: s.totalAnimals ?? 0, sub: `+${s.animalsLast30d ?? 0} in 30d`, icon: HeartHandshake },
    { label: 'Completed Adoptions', value: s.completedAdoptions ?? 0, sub: `of ${s.totalApplications ?? 0} applications`, icon: CheckCircle2 },
    { label: 'Rescues Resolved', value: s.resolvedRescues ?? 0, sub: `of ${s.totalRescues ?? 0} requests`, icon: ShieldAlert },
    { label: 'Lost & Found Reunited', value: s.reunitedLostFound ?? 0, sub: `${s.activeFosters ?? 0} active fosters`, icon: CheckCircle2 },
    { label: 'Saved Adopter Preferences', value: s.savedAdopterPreferences ?? 0, sub: `${s.totalMedicalRecords ?? 0} medical records`, icon: Database },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-charcoal">Platform Analytics</h1>
        <p className="mt-1 text-sm text-stone-600">
          Operational metrics across adoptions, rescues, lost &amp; found reunions, medical records, and stored AI embeddings.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  {item.label}
                </p>
                <Icon className="h-4 w-4 text-forest-green" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-charcoal">{item.value}</p>
              <p className="mt-1 text-xs text-stone-500">{item.sub}</p>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-charcoal">14-Day Listings &amp; Adoption Applications</h2>
          <div className="flex items-center gap-4 text-xs text-stone-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-forest-green" />
              Listings
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
              Applications
            </span>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-7 gap-2 sm:grid-cols-14">
          {daily.map((d) => {
            const listH = Math.round((Number(d.new_listings || 0) / maxDaily) * 100);
            const appH = Math.round((Number(d.adoption_applications || 0) / maxDaily) * 100);
            return (
              <div key={d.date} className="flex flex-col items-center gap-1">
                <div className="flex h-24 w-full items-end justify-center gap-1 rounded-lg bg-off-white px-1 pb-1">
                  <div
                    title={`${d.date}: ${d.new_listings} listings`}
                    className="w-2 rounded-t bg-forest-green"
                    style={{ height: `${Math.max(listH, d.new_listings > 0 ? 12 : 4)}%` }}
                  />
                  <div
                    title={`${d.date}: ${d.adoption_applications} applications`}
                    className="w-2 rounded-t bg-amber-500"
                    style={{ height: `${Math.max(appH, d.adoption_applications > 0 ? 12 : 4)}%` }}
                  />
                </div>
                <span className="text-[10px] text-stone-500">{String(d.date).slice(5)}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <BreakdownCard title="Users by Role" rows={analytics?.usersByRole || []} labelKey="role" />
        <BreakdownCard title="Listings by Species" rows={analytics?.listingsBySpecies || []} labelKey="species" />
        <BreakdownCard title="Adoption Applications" rows={analytics?.adoptionsByStatus || []} labelKey="status" />
        <BreakdownCard title="Rescue Requests" rows={analytics?.rescuesByStatus || []} labelKey="status" />
        <BreakdownCard
          title="Lost & Found Reports"
          rows={analytics?.lostFoundByStatus || []}
          labelKey={(r) => `${r.report_type} · ${r.status}`}
        />
        <BreakdownCard
          title="Stored Image Embeddings"
          rows={analytics?.embeddingsByModel || []}
          labelKey={(r) => `${r.embedding_model} (${r.embedding_version})`}
        />
      </div>
    </div>
  );
}
