import { AlertTriangle, ImagePlus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  createRescueRequest,
  extractApiError,
  extractApiFieldErrors,
  uploadRescueImages,
} from '../../api/client.js';
import { FieldError } from '../../components/FieldError.jsx';
import { LocationPicker } from '../../components/LocationPicker.jsx';
import { JAIPUR_CENTER } from '../../utils/formatters.js';

export function CreateRescuePage() {
  const navigate = useNavigate();
  const [files, setFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [form, setForm] = useState({
    species: 'DOG',
    animalCount: 1,
    emergencyType: 'INJURY',
    urgency: 'HIGH',
    description: '',
    areaLabel: 'Malviya Nagar, Jaipur',
    latitude: JAIPUR_CENTER.latitude,
    longitude: JAIPUR_CENTER.longitude,
  });

  function handleFiles(e) {
    const picked = Array.from(e.target.files || []);
    setFiles((prev) => [...prev, ...picked].slice(0, 6));
    e.target.value = '';
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setFieldErrors({});
    try {
      const rescue = await createRescueRequest({
        ...form,
        animalCount: Number(form.animalCount),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
      });
      if (files.length > 0) {
        await uploadRescueImages(rescue.id, files);
      }
      navigate(`/rescue/${rescue.id}`);
    } catch (err) {
      setFieldErrors(extractApiFieldErrors(err));
      setError(extractApiError(err, 'Unable to submit rescue request'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-soft-orange" />
        <p>
          <strong>Important:</strong> PawConnect does not replace emergency veterinary care. For life-threatening injuries, please contact a local emergency veterinarian immediately.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8"
      >
        <h1 className="text-2xl font-bold text-charcoal">Report Animal Needing Rescue</h1>

        {error && (
          <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="res-species" className="block text-xs font-semibold text-charcoal">
              Animal Species
            </label>
            <select
              id="res-species"
              value={form.species}
              onChange={(e) => setForm({ ...form, species: e.target.value })}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              <option value="DOG">Dog</option>
              <option value="CAT">Cat</option>
              <option value="OTHER">Other</option>
              <option value="UNKNOWN">Unknown</option>
            </select>
          </div>

          <div>
            <label htmlFor="res-count" className="block text-xs font-semibold text-charcoal">
              Number of Animals
            </label>
            <input
              id="res-count"
              type="number"
              min="1"
              max="50"
              value={form.animalCount}
              onChange={(e) => setForm({ ...form, animalCount: e.target.value })}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <FieldError error={fieldErrors.animalCount} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="res-type" className="block text-xs font-semibold text-charcoal">
              Nature of Emergency
            </label>
            <select
              id="res-type"
              value={form.emergencyType}
              onChange={(e) => setForm({ ...form, emergencyType: e.target.value })}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              <option value="INJURY">Injury / Road Accident</option>
              <option value="SICK">Sick / Weak</option>
              <option value="TRAPPED">Trapped / Stuck</option>
              <option value="ABANDONED">Abandoned Puppies / Kittens</option>
              <option value="OTHER">Other Urgent Need</option>
            </select>
          </div>

          <div>
            <label htmlFor="res-urgency" className="block text-xs font-semibold text-charcoal">
              Urgency Level
            </label>
            <select
              id="res-urgency"
              value={form.urgency}
              onChange={(e) => setForm({ ...form, urgency: e.target.value })}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="CRITICAL">Critical</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="res-desc" className="block text-xs font-semibold text-charcoal">
            Condition &amp; Landmarks
          </label>
          <textarea
            id="res-desc"
            required
            minLength={10}
            rows={4}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Describe visible injuries, mobility, and helpful landmarks..."
            className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          <FieldError error={fieldErrors.description} />
        </div>

        <div>
          <label htmlFor="res-area" className="block text-xs font-semibold text-charcoal">
            Area / Landmark Label
          </label>
          <input
            id="res-area"
            required
            type="text"
            value={form.areaLabel}
            onChange={(e) => setForm({ ...form, areaLabel: e.target.value })}
            className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          <FieldError error={fieldErrors.areaLabel} />
        </div>

        <LocationPicker
          latitude={form.latitude}
          longitude={form.longitude}
          onChange={(lat, lng) => setForm({ ...form, latitude: lat, longitude: lng })}
        />

        <div>
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-stone-300 bg-off-white p-4 text-xs font-semibold text-charcoal hover:border-soft-orange">
            <ImagePlus className="h-5 w-5 text-soft-orange" />
            Add Rescue Photos (optional, max 6, JPEG/PNG/WebP up to 5 MB each)
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFiles}
              className="hidden"
            />
          </label>
          {files.length > 0 && (
            <ul className="mt-2 space-y-1 text-xs">
              {files.map((f, idx) => (
                <li key={`${f.name}-${idx}`} className="flex items-center justify-between rounded bg-off-white px-3 py-1">
                  <span>{f.name}</span>
                  <button type="button" onClick={() => setFiles((p) => p.filter((_, i) => i !== idx))}>
                    <Trash2 className="h-3.5 w-3.5 text-red-600" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-soft-orange px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {submitting ? 'Submitting Rescue Report...' : 'Submit Rescue Request'}
        </button>
      </form>
    </div>
  );
}
