import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  extractApiError,
  extractApiFieldErrors,
  fetchAnimalById,
  updateAnimalListing,
} from '../../api/client.js';
import { FieldError } from '../../components/FieldError.jsx';

export function EditListingPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    async function load() {
      try {
        const animal = await fetchAnimalById(id);
        setForm({
          name: animal.name || '',
          breed: animal.breed || 'Unknown',
          ageMonths: animal.ageMonths ?? '',
          color: animal.color || 'Unknown',
          healthStatus: animal.healthStatus || 'Unknown',
          description: animal.description || '',
          areaLabel: animal.location?.areaLabel || '',
        });
      } catch (err) {
        setError(extractApiError(err, 'Unable to load listing'));
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [id]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setFieldErrors({});
    try {
      await updateAnimalListing(id, {
        name: form.name.trim() || null,
        breed: form.breed.trim() || 'Unknown',
        ageMonths: form.ageMonths === '' ? null : Number(form.ageMonths),
        color: form.color.trim() || 'Unknown',
        healthStatus: form.healthStatus.trim() || 'Unknown',
        description: form.description.trim(),
        areaLabel: form.areaLabel.trim(),
      });
      navigate(`/animals/${id}`);
    } catch (err) {
      setFieldErrors(extractApiFieldErrors(err));
      setError(extractApiError(err, 'Unable to update listing'));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="p-10 text-center text-sm text-stone-600">Loading listing...</div>;
  }

  if (!form) {
    return (
      <div className="mx-auto max-w-xl p-6 text-sm text-red-700">
        {error || 'Listing not found'}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8"
      >
        <h1 className="text-xl font-bold text-charcoal">Edit Animal Listing</h1>
        {error && (
          <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold">Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Breed</label>
            <input
              type="text"
              value={form.breed}
              onChange={(e) => setForm({ ...form, breed: e.target.value })}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold">Age in months (blank = Unknown)</label>
            <input
              type="number"
              min="0"
              max="360"
              value={form.ageMonths}
              onChange={(e) => setForm({ ...form, ageMonths: e.target.value })}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Area label</label>
            <input
              type="text"
              value={form.areaLabel}
              onChange={(e) => setForm({ ...form, areaLabel: e.target.value })}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <FieldError error={fieldErrors.areaLabel} />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold">Description</label>
          <textarea
            rows={4}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          <FieldError error={fieldErrors.description} />
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-forest-green px-5 py-2 text-sm font-semibold text-white"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
          <button
            type="button"
            onClick={() => navigate(`/animals/${id}`)}
            className="rounded-xl border border-stone-300 px-4 py-2 text-sm"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
