import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  createLostFoundReport,
  extractApiError,
  extractApiFieldErrors,
  uploadLostFoundImages,
} from '../../api/client.js';
import { FieldError } from '../../components/FieldError.jsx';

function toLocalDatetimeInputMax() {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 16);
}

export function CreateLostFoundPage() {
  const navigate = useNavigate();
  const [reportType, setReportType] = useState('LOST');
  const [name, setName] = useState('');
  const [species, setSpecies] = useState('DOG');
  const [breed, setBreed] = useState('');
  const [color, setColor] = useState('');
  const [eventTimestamp, setEventTimestamp] = useState('2026-12-08T10:00');
  const [areaLabel, setAreaLabel] = useState('');
  const [latitude, setLatitude] = useState(26.9124);
  const [longitude, setLongitude] = useState(75.7873);
  const [distinguishingFeatures, setDistinguishingFeatures] = useState('');
  const [additionalObservations, setAdditionalObservations] = useState('');
  const [files, setFiles] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  function clearFieldError(field) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function validateForm() {
    const errors = {};
    if (!color.trim()) {
      errors.color = 'Coat color is required';
    }
    const parsedTime = Date.parse(eventTimestamp);
    if (!eventTimestamp || Number.isNaN(parsedTime)) {
      errors.eventTimestamp = 'Please enter a valid date and time';
    } else if (parsedTime > Date.now() + 60 * 1000) {
      errors.eventTimestamp = 'Last seen / found date and time cannot be in the future';
    }
    if (areaLabel.trim().length < 2) {
      errors.areaLabel = 'Area or neighbourhood label must be at least 2 characters';
    }
    const latNum = Number(latitude);
    if (latitude === '' || !Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
      errors.latitude = 'Latitude must be between -90 and 90';
    }
    const lngNum = Number(longitude);
    if (longitude === '' || !Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
      errors.longitude = 'Longitude must be between -180 and 180';
    }
    if (distinguishingFeatures.trim().length < 10) {
      errors.distinguishingFeatures = 'Please describe distinguishing features (min 10 chars)';
    }
    return errors;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const clientErrors = validateForm();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setError(Object.values(clientErrors).join(' · '));
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const report = await createLostFoundReport({
        reportType,
        name: name.trim() || null,
        species,
        breed: breed.trim() || 'Unknown',
        color: color.trim(),
        eventTimestamp: new Date(eventTimestamp).toISOString(),
        areaLabel: areaLabel.trim(),
        latitude: Number(latitude),
        longitude: Number(longitude),
        distinguishingFeatures: distinguishingFeatures.trim(),
        additionalObservations: additionalObservations.trim() || null,
      });

      if (files.length > 0) {
        await uploadLostFoundImages(report.id, files);
      }

      navigate(`/lost-found/${report.id}`);
    } catch (err) {
      setFieldErrors(extractApiFieldErrors(err));
      setError(extractApiError(err, 'Could not submit lost/found report'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-charcoal">Submit Lost or Found Report</h1>
      <p className="mt-1 text-sm text-stone-600">
        Your exact coordinates stay private; only approximate public coordinates appear on the board.
      </p>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form
        noValidate
        onSubmit={handleSubmit}
        className="mt-6 space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="lf-type" className="mb-1 block text-xs font-semibold text-stone-700">
              Report Type
            </label>
            <select
              id="lf-type"
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              <option value="LOST">Lost Pet</option>
              <option value="FOUND">Found Animal</option>
            </select>
          </div>
          <div>
            <label htmlFor="lf-species" className="mb-1 block text-xs font-semibold text-stone-700">
              Species
            </label>
            <select
              id="lf-species"
              value={species}
              onChange={(e) => setSpecies(e.target.value)}
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              <option value="DOG">Dog</option>
              <option value="CAT">Cat</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="lf-name" className="mb-1 block text-xs font-semibold text-stone-700">
              Name (if known)
            </label>
            <input
              id="lf-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Coco"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="lf-breed" className="mb-1 block text-xs font-semibold text-stone-700">
              Breed
            </label>
            <input
              id="lf-breed"
              type="text"
              value={breed}
              onChange={(e) => setBreed(e.target.value)}
              placeholder="Indie / Unknown"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="lf-color" className="mb-1 block text-xs font-semibold text-stone-700">
              Coat Color
            </label>
            <input
              id="lf-color"
              type="text"
              required
              value={color}
              onChange={(e) => {
                setColor(e.target.value);
                clearFieldError('color');
              }}
              placeholder="Brown & White"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <FieldError error={fieldErrors.color} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="lf-when" className="mb-1 block text-xs font-semibold text-stone-700">
              {reportType === 'LOST' ? 'Last Seen Date & Time' : 'Found Date & Time'}
            </label>
            <input
              id="lf-when"
              type="datetime-local"
              max={toLocalDatetimeInputMax()}
              required
              value={eventTimestamp}
              onChange={(e) => {
                setEventTimestamp(e.target.value);
                clearFieldError('eventTimestamp');
              }}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <FieldError error={fieldErrors.eventTimestamp} />
          </div>
          <div>
            <label htmlFor="lf-area" className="mb-1 block text-xs font-semibold text-stone-700">
              Area / Neighbourhood Label
            </label>
            <input
              id="lf-area"
              type="text"
              required
              value={areaLabel}
              onChange={(e) => {
                setAreaLabel(e.target.value);
                clearFieldError('areaLabel');
              }}
              placeholder="C-Scheme, Jaipur"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <FieldError error={fieldErrors.areaLabel} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="lf-lat" className="mb-1 block text-xs font-semibold text-stone-700">
              Latitude
            </label>
            <input
              id="lf-lat"
              type="number"
              step="any"
              required
              value={latitude}
              onChange={(e) => {
                setLatitude(e.target.value);
                clearFieldError('latitude');
              }}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <FieldError error={fieldErrors.latitude} />
          </div>
          <div>
            <label htmlFor="lf-lng" className="mb-1 block text-xs font-semibold text-stone-700">
              Longitude
            </label>
            <input
              id="lf-lng"
              type="number"
              step="any"
              required
              value={longitude}
              onChange={(e) => {
                setLongitude(e.target.value);
                clearFieldError('longitude');
              }}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <FieldError error={fieldErrors.longitude} />
          </div>
        </div>

        <div>
          <label htmlFor="lf-features" className="mb-1 block text-xs font-semibold text-stone-700">
            Distinguishing Features
          </label>
          <textarea
            id="lf-features"
            rows={3}
            required
            value={distinguishingFeatures}
            onChange={(e) => {
              setDistinguishingFeatures(e.target.value);
              clearFieldError('distinguishingFeatures');
            }}
            placeholder="Collar color, ear notch, limp, white paws, microchip/tag (min 10 characters)..."
            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          <div className="mt-1 flex items-center justify-between text-[11px] text-stone-500">
            <span>{distinguishingFeatures.trim().length} / 10+ characters</span>
          </div>
          <FieldError error={fieldErrors.distinguishingFeatures} />
        </div>

        <div>
          <label htmlFor="lf-notes" className="mb-1 block text-xs font-semibold text-stone-700">
            Additional Observations (optional)
          </label>
          <textarea
            id="lf-notes"
            rows={2}
            value={additionalObservations}
            onChange={(e) => setAdditionalObservations(e.target.value)}
            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="lf-photos" className="mb-1 block text-xs font-semibold text-stone-700">
            Photos (optional, up to 6)
          </label>
          <input
            id="lf-photos"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 6))}
            className="w-full text-sm text-stone-700"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-forest-green px-5 py-2.5 text-sm font-semibold text-white hover:bg-forest-green-dark disabled:opacity-60"
        >
          {saving ? 'Submitting...' : 'Submit Report'}
        </button>
      </form>
    </div>
  );
}
