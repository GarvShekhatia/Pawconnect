import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Brain,
  Database,
  HardDrive,
  PawPrint,
  RefreshCw,
  Server,
} from 'lucide-react';
import { fetchSystemHealth } from '../api/client.js';

function ServiceCard({ title, subtitle, component, icon }) {
  const isUp = component.status === 'UP';

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-warm-cream text-forest-green">
            {icon}
          </div>
          <div>
            <h2 className="text-base font-semibold text-charcoal">{title}</h2>
            <p className="text-xs text-stone-500">{subtitle}</p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            isUp
              ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
              : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${isUp ? 'bg-emerald-600' : 'bg-soft-orange'}`}
          />
          {component.status}
        </span>
      </div>

      <p className="mt-4 text-sm text-stone-700">{component.detail}</p>

      {Object.keys(component.metadata || {}).length > 0 && (
        <dl className="mt-3 space-y-1 rounded-xl bg-off-white px-3 py-2 text-xs text-stone-600">
          {Object.entries(component.metadata).map(([key, value]) => (
            <div key={key} className="flex items-center justify-between gap-2">
              <dt className="font-medium text-stone-500">{key}</dt>
              <dd className="truncate font-mono text-charcoal">{String(value)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export function SystemStatusPage() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSystemHealth();
      setHealth(data);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach PawConnect backend';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  return (
    <div className="bg-off-white text-charcoal">
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest-green text-white">
              <PawPrint className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-charcoal">
                System Connectivity
              </h1>
              <p className="text-xs text-stone-500">
                Live status across Backend, PostgreSQL+PostGIS, MinIO, and AI Service
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadHealth()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-forest-green px-4 py-2 text-sm font-medium text-white transition hover:bg-forest-green-dark disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh Status
          </button>
        </div>
        <section className="mb-6 rounded-2xl border border-stone-200 bg-warm-cream/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Activity className="h-6 w-6 text-forest-green" />
              <div>
                <p className="text-sm font-semibold text-charcoal">
                  Overall Platform Status
                </p>
                <p className="text-xs text-stone-600">
                  Checked via Express <code className="font-mono">/api/v1/health</code>
                </p>
              </div>
            </div>

            {health && !error && (
              <span
                className={`rounded-full px-3.5 py-1 text-xs font-bold tracking-wide ${
                  health.status === 'UP'
                    ? 'bg-forest-green text-white'
                    : 'bg-soft-orange text-white'
                }`}
              >
                {health.status}
              </span>
            )}
          </div>
        </section>

        {loading && !health && (
          <div
            role="status"
            className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-600"
          >
            Checking backend, PostgreSQL/PostGIS, MinIO, and AI service connectivity...
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-900"
          >
            <p className="font-semibold">Backend Connection Error</p>
            <p className="mt-1 text-red-700">{error}</p>
            <p className="mt-2 text-xs text-red-700">
              Ensure the Express backend is running on port 8080 and CORS allows http://localhost:5173.
            </p>
          </div>
        )}

        {health && !error && (
          <div className="grid gap-4 sm:grid-cols-2">
            <ServiceCard
              title="Express Backend"
              subtitle="Core REST API (localhost:8080)"
              component={health.backend}
              icon={<Server className="h-5 w-5" />}
            />
            <ServiceCard
              title="PostgreSQL + PostGIS"
              subtitle="Primary Database & Geospatial Engine (5432)"
              component={health.database}
              icon={<Database className="h-5 w-5" />}
            />
            <ServiceCard
              title="MinIO Object Storage"
              subtitle="S3-Compatible Media Bucket (9000)"
              component={health.storage}
              icon={<HardDrive className="h-5 w-5" />}
            />
            <ServiceCard
              title="FastAPI AI Service"
              subtitle="Independent Python Inference Service (8001)"
              component={health.aiService}
              icon={<Brain className="h-5 w-5" />}
            />
          </div>
        )}
      </main>
    </div>
  );
}
