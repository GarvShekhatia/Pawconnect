import { MapPin, PlusCircle, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { extractApiError, fetchLostFoundReports } from '../../api/client.js';
import { AnimalImage } from '../../components/AnimalImage.jsx';
import { SPECIES_LABELS } from '../../utils/formatters.js';

export function LostFoundBoardPage() {
  const [reportType, setReportType] = useState('');
  const [species, setSpecies] = useState('');
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchLostFoundReports({
        ...(reportType ? { reportType } : {}),
        ...(species ? { species } : {}),
        ...(q.trim() ? { q: q.trim() } : {}),
      });
      setItems(data.items || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load lost & found reports'));
    } finally {
      setLoading(false);
    }
  }, [reportType, species, q]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">Lost &amp; Found Pets</h1>
          <p className="text-sm text-stone-600">
            Report missing pets or found animals and review nearby community matches
          </p>
        </div>

        <Link
          to="/lost-found/new"
          className="inline-flex items-center gap-2 rounded-xl bg-forest-green px-4 py-2.5 text-sm font-semibold text-white hover:bg-forest-green-dark"
        >
          <PlusCircle className="h-4 w-4" />
          Report Lost or Found
        </Link>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search breed, color, collar, markings..."
            className="w-full rounded-xl border border-stone-300 bg-white py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          aria-label="Filter report type"
          value={reportType}
          onChange={(e) => setReportType(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">Lost &amp; Found</option>
          <option value="LOST">Lost only</option>
          <option value="FOUND">Found only</option>
        </select>
        <select
          aria-label="Filter species"
          value={species}
          onChange={(e) => setSpecies(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All species</option>
          <option value="DOG">Dogs</option>
          <option value="CAT">Cats</option>
        </select>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <p className="mt-8 text-sm text-stone-500">Loading reports...</p>
      ) : items.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
          No lost or found reports match your filters yet.
        </div>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <Link
              key={item.id}
              to={`/lost-found/${item.id}`}
              className="group overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm transition hover:border-forest-green"
            >
              <AnimalImage
                src={item.primaryImageUrl}
                alt={item.name || item.species}
                aspect="4/3"
                rounded="rounded-none"
                lazy
                compact
              />
              <div className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold text-white ${
                      item.reportType === 'LOST' ? 'bg-red-700' : 'bg-forest-green'
                    }`}
                  >
                    {item.reportType}
                  </span>
                  <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-700">
                    {item.status}
                  </span>
                </div>
                <h2 className="mt-2 font-bold text-charcoal group-hover:text-forest-green">
                  {item.name || `Unnamed ${SPECIES_LABELS[item.species] || item.species}`} ·{' '}
                  {item.color}
                </h2>
                <p className="mt-1 line-clamp-2 text-xs text-stone-600">
                  {item.distinguishingFeatures}
                </p>
                <p className="mt-2 inline-flex items-center gap-1 text-xs text-stone-500">
                  <MapPin className="h-3.5 w-3.5 text-forest-green" />
                  {item.location?.areaLabel}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
