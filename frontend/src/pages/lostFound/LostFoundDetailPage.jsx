import { CheckCircle2, MapPin } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  extractApiError,
  fetchLostFoundById,
  fetchLostFoundMatches,
  updateLostFoundStatus,
} from '../../api/client.js';
import { AnimalImage } from '../../components/AnimalImage.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { SPECIES_LABELS } from '../../utils/formatters.js';

export function LostFoundDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [report, setReport] = useState(null);
  const [matches, setMatches] = useState([]);
  const [disclaimer, setDisclaimer] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [rep, matchRes] = await Promise.all([
        fetchLostFoundById(id),
        fetchLostFoundMatches(id).catch(() => ({ items: [], disclaimer: '' })),
      ]);
      setReport(rep);
      setMatches(matchRes.items || []);
      setDisclaimer(matchRes.disclaimer || '');
    } catch (err) {
      setError(extractApiError(err, 'Unable to load lost & found report'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleStatusChange(nextStatus, reunitedWithReportId) {
    setError('');
    setFeedback('');
    try {
      const updated = await updateLostFoundStatus(id, {
        status: nextStatus,
        ...(reunitedWithReportId ? { reunitedWithReportId } : {}),
      });
      setReport(updated);
      setFeedback(`Report marked as ${updated.status}.`);
    } catch (err) {
      setError(extractApiError(err, 'Could not update report status'));
    }
  }

  if (loading) return <div className="p-10 text-center text-sm text-stone-600">Loading report...</div>;
  if (error && !report) return <div className="mx-auto max-w-3xl p-6 text-sm text-red-700">{error}</div>;
  if (!report) return <div className="mx-auto max-w-3xl p-6 text-sm text-red-700">Report not found</div>;

  const canManage = user && (user.id === report.reporterId || user.role === 'ADMIN');

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {feedback && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-forest-green/30 bg-forest-green/10 px-4 py-3 text-sm text-forest-green">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {feedback}
        </div>
      )}

      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold text-white ${
                report.reportType === 'LOST' ? 'bg-red-700' : 'bg-forest-green'
              }`}
            >
              {report.reportType}
            </span>
            <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-charcoal">
              {report.status}
            </span>
          </div>
          <span className="text-xs text-stone-500">
            Event: {new Date(report.eventTimestamp).toLocaleString()}
          </span>
        </div>

        <h1 className="mt-3 text-2xl font-bold text-charcoal">
          {report.name || `Unnamed ${SPECIES_LABELS[report.species] || report.species}`} —{' '}
          {report.breed} ({report.color})
        </h1>
        <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-stone-600">
          <MapPin className="h-4 w-4 text-forest-green" />
          {report.location?.areaLabel} (approx. public coordinates)
        </p>

        {report.exactLocation && (
          <p className="mt-1 font-mono text-xs text-forest-green">
            Your exact coordinates: {report.exactLocation.latitude}, {report.exactLocation.longitude}
          </p>
        )}

        <p className="mt-4 whitespace-pre-line text-sm text-stone-700">
          <strong>Distinguishing features:</strong> {report.distinguishingFeatures}
        </p>
        {report.additionalObservations && (
          <p className="mt-2 whitespace-pre-line text-sm text-stone-600">
            {report.additionalObservations}
          </p>
        )}

        {report.images?.length > 0 && (
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {report.images.map((img) => (
              <AnimalImage
                key={img.id}
                src={img.imageUrl}
                alt={report.name || 'Lost or found pet'}
                aspect="4/3"
                rounded="rounded-xl"
                lazy
              />
            ))}
          </div>
        )}

        {canManage && ['ACTIVE', 'POSSIBLE_MATCH'].includes(report.status) && (
          <div className="mt-6 flex flex-wrap gap-2 border-t border-stone-100 pt-4">
            <button
              type="button"
              onClick={() => handleStatusChange('REUNITED')}
              className="rounded-xl bg-forest-green px-4 py-2 text-xs font-semibold text-white hover:bg-forest-green-dark"
            >
              Mark as Reunited
            </button>
            <button
              type="button"
              onClick={() => handleStatusChange('CLOSED')}
              className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700"
            >
              Close Report
            </button>
          </div>
        )}
      </div>

      <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-charcoal">Nearby Candidate Matches</h2>
        {disclaimer && <p className="mt-1 text-xs text-stone-500">{disclaimer}</p>}
        {matches.length === 0 ? (
          <p className="mt-3 text-sm text-stone-500">
            No nearby opposite-type reports found within 25 km yet.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {matches.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 p-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-16 shrink-0">
                    <AnimalImage
                      src={m.primaryImageUrl}
                      alt={m.name || m.species || 'Candidate pet'}
                      aspect="4/3"
                      rounded="rounded-xl"
                      compact
                      lazy
                    />
                  </div>
                  <div>
                    <Link
                      to={`/lost-found/${m.id}`}
                      className="font-bold text-charcoal hover:text-forest-green"
                    >
                      [{m.reportType}] {m.name || m.species} ({m.color})
                    </Link>
                    <p className="text-xs text-stone-600">
                      {m.location?.areaLabel}
                      {m.distanceMeters != null && ` · ~${(m.distanceMeters / 1000).toFixed(1)} km away`}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-forest-green">
                      Model similarity score: {Math.round((m.similarityScore || 0) * 100)}%
                      {m.visualSimilarity != null &&
                        ` (Visual: ${Math.round(m.visualSimilarity * 100)}%)`}
                      {' '}— not identity probability
                    </p>
                    {m.explanation && <p className="text-[11px] text-stone-500">{m.explanation}</p>}
                  </div>
                </div>
                {canManage && ['ACTIVE', 'POSSIBLE_MATCH'].includes(report.status) && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange('REUNITED', m.id)}
                    className="rounded-lg bg-forest-green px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Confirm Reunited With This
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
