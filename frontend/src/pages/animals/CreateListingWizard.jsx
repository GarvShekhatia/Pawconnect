import { AlertTriangle, Check, ImagePlus, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  analyzeAnimalImage,
  checkDuplicateListings,
  createAnimalListing,
  extractApiError,
  extractApiFieldErrors,
  startConversation,
  uploadAnimalImages,
} from '../../api/client.js';
import { FieldError } from '../../components/FieldError.jsx';
import { LocationPicker } from '../../components/LocationPicker.jsx';
import { formatAgeMonths, JAIPUR_CENTER, LISTING_TYPE_META, SPECIES_LABELS } from '../../utils/formatters.js';

const STEPS = [
  'Listing Type',
  'Photos',
  'Animal Details',
  'Location',
  'Health & Traits',
  'Preview & Publish',
];

const LISTING_TYPES = [
  { value: 'ADOPTION', title: 'Available for Adoption', desc: 'Connect an animal with a permanent home.' },
  { value: 'RESCUE', title: 'Requires Rescue', desc: 'Report an injured or distressed animal needing help.' },
  { value: 'FOSTER', title: 'Available for Fostering', desc: 'Seek temporary care for an animal.' },
  { value: 'LOST', title: 'Lost Animal', desc: 'Report a missing pet so neighbors can help search.' },
  { value: 'FOUND', title: 'Found Animal', desc: 'Report a found animal to reunite with its family.' },
];

export function CreateListingWizard() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const [files, setFiles] = useState([]);
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [duplicates, setDuplicates] = useState([]);
  const [dupChecking, setDupChecking] = useState(false);
  const [form, setForm] = useState({
    listingType: 'ADOPTION',
    name: '',
    species: 'DOG',
    breed: 'Unknown',
    ageUnknown: false,
    ageValue: '12',
    ageUnit: 'months',
    gender: 'UNKNOWN',
    size: 'MEDIUM',
    color: 'Unknown',
    description: '',
    areaLabel: 'Vaishali Nagar, Jaipur',
    latitude: JAIPUR_CENTER.latitude,
    longitude: JAIPUR_CENTER.longitude,
    healthStatus: 'Unknown',
    vaccinated: 'UNKNOWN',
    dewormed: 'UNKNOWN',
    sterilized: 'UNKNOWN',
    activityLevel: 'UNKNOWN',
    goodWithDogs: 'UNKNOWN',
    goodWithCats: 'UNKNOWN',
    goodWithKids: 'UNKNOWN',
    temperamentText: 'Friendly, Playful',
  });

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function computedAgeMonths() {
    if (form.ageUnknown || form.ageValue === '') return null;
    const raw = Number(form.ageValue);
    if (Number.isNaN(raw) || raw < 0) return null;
    return form.ageUnit === 'years' ? Math.min(360, raw * 12) : Math.min(360, raw);
  }

  async function handleFileSelect(e) {
    const picked = Array.from(e.target.files || []);
    const nextFiles = [...files, ...picked].slice(0, 6);
    setFiles(nextFiles);
    e.target.value = '';

    if (picked.length > 0 && nextFiles.length > 0) {
      setAiAnalyzing(true);
      try {
        const analysis = await analyzeAnimalImage(nextFiles[0]);
        setAiResult(analysis);
        const suggestedSpecies =
          analysis?.suggestions?.species_suggestion?.value ||
          analysis?.classification?.species?.toUpperCase();
        const suggestedColor = analysis?.suggestions?.coat_color_suggestion?.value;
        if (analysis?.aiAvailable) {
          setForm((prev) => ({
            ...prev,
            species:
              suggestedSpecies === 'DOG' || suggestedSpecies === 'CAT'
                ? suggestedSpecies
                : prev.species,
            color:
              suggestedColor && (!prev.color || prev.color === 'Unknown')
                ? suggestedColor
                : prev.color,
          }));
        }
      } catch {
        setAiResult({ aiAvailable: false, classification: null, quality: null });
      } finally {
        setAiAnalyzing(false);
      }
    }
  }

  function removeFile(idx) {
    const next = files.filter((_, i) => i !== idx);
    setFiles(next);
    if (next.length === 0) setAiResult(null);
  }

  function validateCurrentStep() {
    setError('');
    if (step === 3 && form.description.trim().length < 10) {
      setError('Please write at least 10 characters describing the animal.');
      return false;
    }
    if (step === 4 && form.areaLabel.trim().length < 2) {
      setError('Please enter a neighborhood or city label.');
      return false;
    }
    return true;
  }

  async function runDuplicateCheck() {
    setDupChecking(true);
    try {
      const res = await checkDuplicateListings({
        name: form.name.trim() || undefined,
        species: form.species,
        color: form.color.trim() || 'Unknown',
        breed: form.breed.trim() || 'Unknown',
        description: form.description.trim(),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        image: files[0] || null,
      });
      setDuplicates(res?.potentialDuplicates || []);
    } catch {
      setDuplicates([]);
    } finally {
      setDupChecking(false);
    }
  }

  function goNext() {
    if (!validateCurrentStep()) return;
    const nextStep = Math.min(6, step + 1);
    setStep(nextStep);
    if (nextStep === 6) {
      void runDuplicateCheck();
    }
  }

  async function handlePublish() {
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        listingType: form.listingType,
        name: form.name.trim() ? form.name.trim() : null,
        species: form.species,
        breed: form.breed.trim() || 'Unknown',
        ageMonths: computedAgeMonths(),
        gender: form.gender,
        size: form.size,
        color: form.color.trim() || 'Unknown',
        description: form.description.trim(),
        areaLabel: form.areaLabel.trim(),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        healthStatus: form.healthStatus.trim() || 'Unknown',
        vaccinated: form.vaccinated,
        dewormed: form.dewormed,
        sterilized: form.sterilized,
        activityLevel: form.activityLevel,
        goodWithDogs: form.goodWithDogs,
        goodWithCats: form.goodWithCats,
        goodWithKids: form.goodWithKids,
        temperament: form.temperamentText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 12),
      };

      const created = await createAnimalListing(payload);
      if (files.length > 0) {
        await uploadAnimalImages(created.id, files);
      }
      navigate(`/animals/${created.id}`);
    } catch (err) {
      setFieldErrors(extractApiFieldErrors(err));
      setError(extractApiError(err, 'Unable to publish listing'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-bold text-charcoal">Create Animal Listing</h1>
        <p className="mt-1 text-sm text-stone-600">
          Step {step} of 6: {STEPS[step - 1]}
        </p>

        {/* Stepper */}
        <ol className="mt-5 grid grid-cols-6 gap-2">
          {STEPS.map((label, idx) => {
            const num = idx + 1;
            const active = num === step;
            const done = num < step;
            return (
              <li
                key={label}
                className={`rounded-lg px-2 py-1.5 text-center text-[11px] font-semibold ${
                  active
                    ? 'bg-forest-green text-white'
                    : done
                    ? 'bg-warm-cream text-forest-green'
                    : 'bg-stone-100 text-stone-500'
                }`}
              >
                {num}. {label.split(' ')[0]}
              </li>
            );
          })}
        </ol>

        {error && (
          <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <div className="mt-6">
          {step === 1 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {LISTING_TYPES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => updateField('listingType', item.value)}
                  className={`rounded-xl border p-4 text-left transition ${
                    form.listingType === item.value
                      ? 'border-forest-green bg-warm-cream/70 ring-1 ring-forest-green'
                      : 'border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <p className="font-bold text-charcoal">{item.title}</p>
                  <p className="mt-1 text-xs text-stone-600">{item.desc}</p>
                </button>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-stone-300 bg-off-white p-8 text-center hover:border-forest-green">
                <ImagePlus className="h-8 w-8 text-forest-green" />
                <span className="mt-2 text-sm font-semibold text-charcoal">
                  Select up to 6 photographs (JPEG, PNG, WebP · max 5 MB each)
                </span>
                <span className="mt-1 text-xs text-stone-500">
                  Optional now, or you can add more photos later
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </label>

              {files.length > 0 && (
                <ul className="space-y-2">
                  {files.map((f, idx) => (
                    <li
                      key={`${f.name}-${idx}`}
                      className="flex items-center justify-between rounded-xl border border-stone-200 px-3 py-2 text-sm"
                    >
                      <span className="truncate">
                        {f.name} ({Math.round(f.size / 1024)} KB)
                        {idx === 0 && (
                          <span className="ml-2 rounded bg-warm-cream px-2 py-0.5 text-xs font-semibold text-forest-green">
                            Primary
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeFile(idx)}
                        className="text-red-600 hover:text-red-800"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {aiAnalyzing && (
                <div className="rounded-xl border border-stone-200 bg-warm-cream/60 px-4 py-3 text-xs text-stone-700">
                  Checking image quality and species suggestion...
                </div>
              )}

              {!aiAnalyzing && aiResult?.aiAvailable && aiResult.quality && (
                <div
                  role="status"
                  className={`rounded-xl border px-4 py-3 text-xs ${
                    aiResult.quality.is_acceptable
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  <p className="font-semibold">
                    Photo Quality: {aiResult.quality.message}
                  </p>
                  <p className="mt-0.5 opacity-80">
                    Blur score: {aiResult.quality.blur_score} · Brightness: {aiResult.quality.brightness} · Format: {aiResult.quality.format}
                  </p>
                </div>
              )}

              {!aiAnalyzing && aiResult && !aiResult.aiAvailable && (
                <div className="rounded-xl border border-stone-200 bg-off-white px-4 py-3 text-xs text-stone-600">
                  AI image check is currently unavailable — you can still publish your listing normally.
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              {aiResult?.aiAvailable && (aiResult.classification || aiResult.suggestions) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-warm-cream/70 px-4 py-3 text-xs text-charcoal">
                  <div className="flex items-start gap-2">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-forest-green" />
                    <div>
                      <p>
                        <strong>AI Suggestion:</strong>{' '}
                        Species{' '}
                        {(
                          aiResult.suggestions?.species_suggestion?.value ||
                          aiResult.classification?.species ||
                          'UNKNOWN'
                        ).toUpperCase()}{' '}
                        (
                        {Math.round(
                          (aiResult.suggestions?.species_suggestion?.confidence ??
                            aiResult.classification?.confidence ??
                            0) * 100
                        )}
                        % model confidence)
                        {aiResult.suggestions?.coat_color_suggestion?.value && (
                          <> · Coat Colour: {aiResult.suggestions.coat_color_suggestion.value}</>
                        )}
                      </p>
                      <p className="mt-0.5 text-[11px] text-stone-600">
                        Visual starting hints only — edit freely. Age, vaccination, sterilization, medical condition, and uncertain breed are never guessed.
                      </p>
                    </div>
                  </div>
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="wiz-name" className="block text-xs font-semibold text-stone-700">
                    Name (optional — leave blank if unknown)
                  </label>
                  <input
                    id="wiz-name"
                    type="text"
                    value={form.name}
                    onChange={(e) => updateField('name', e.target.value)}
                    placeholder="e.g. Bruno"
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="wiz-species" className="block text-xs font-semibold text-stone-700">
                    Species
                  </label>
                  <select
                    id="wiz-species"
                    value={form.species}
                    onChange={(e) => updateField('species', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="DOG">Dog</option>
                    <option value="CAT">Cat</option>
                    <option value="OTHER">Other</option>
                    <option value="UNKNOWN">Unknown</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="wiz-breed" className="block text-xs font-semibold text-stone-700">
                    Breed (or &quot;Unknown&quot;)
                  </label>
                  <input
                    id="wiz-breed"
                    type="text"
                    value={form.breed}
                    onChange={(e) => updateField('breed', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="wiz-color" className="block text-xs font-semibold text-stone-700">
                    Primary Coat Color
                  </label>
                  <input
                    id="wiz-color"
                    type="text"
                    value={form.color}
                    onChange={(e) => updateField('color', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700">Approximate Age</label>
                  <div className="mt-1 flex gap-2">
                    <input
                      type="number"
                      min="0"
                      max="360"
                      disabled={form.ageUnknown}
                      value={form.ageValue}
                      onChange={(e) => updateField('ageValue', e.target.value)}
                      className="w-20 rounded-xl border border-stone-300 px-2.5 py-2 text-sm disabled:bg-stone-100"
                    />
                    <select
                      disabled={form.ageUnknown}
                      value={form.ageUnit}
                      onChange={(e) => updateField('ageUnit', e.target.value)}
                      className="flex-1 rounded-xl border border-stone-300 bg-white px-2 py-2 text-sm disabled:bg-stone-100"
                    >
                      <option value="months">Months</option>
                      <option value="years">Years</option>
                    </select>
                  </div>
                  <label className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-stone-600">
                    <input
                      type="checkbox"
                      checked={form.ageUnknown}
                      onChange={(e) => updateField('ageUnknown', e.target.checked)}
                    />
                    Age unknown
                  </label>
                </div>

                <div>
                  <label htmlFor="wiz-gender" className="block text-xs font-semibold text-stone-700">
                    Gender
                  </label>
                  <select
                    id="wiz-gender"
                    value={form.gender}
                    onChange={(e) => updateField('gender', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="UNKNOWN">Unknown</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="wiz-size" className="block text-xs font-semibold text-stone-700">
                    Size
                  </label>
                  <select
                    id="wiz-size"
                    value={form.size}
                    onChange={(e) => updateField('size', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="SMALL">Small</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LARGE">Large</option>
                    <option value="UNKNOWN">Unknown</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="wiz-desc" className="block text-xs font-semibold text-stone-700">
                  Story &amp; Description
                </label>
                <textarea
                  id="wiz-desc"
                  rows={4}
                  value={form.description}
                  onChange={(e) => updateField('description', e.target.value)}
                  placeholder="Describe the animal's background, behavior, or situation..."
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
                <FieldError error={fieldErrors.description} />
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div>
                <label htmlFor="wiz-area" className="block text-xs font-semibold text-stone-700">
                  Neighborhood / City Area Label
                </label>
                <input
                  id="wiz-area"
                  type="text"
                  value={form.areaLabel}
                  onChange={(e) => updateField('areaLabel', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
                <FieldError error={fieldErrors.areaLabel} />
              </div>
              <LocationPicker
                latitude={form.latitude}
                longitude={form.longitude}
                onChange={(lat, lng) => {
                  updateField('latitude', lat);
                  updateField('longitude', lng);
                }}
              />
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <div>
                <label htmlFor="wiz-health" className="block text-xs font-semibold text-stone-700">
                  Basic Health Status (or &quot;Unknown&quot;)
                </label>
                <input
                  id="wiz-health"
                  type="text"
                  value={form.healthStatus}
                  onChange={(e) => updateField('healthStatus', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  ['vaccinated', 'Vaccinated'],
                  ['dewormed', 'Dewormed'],
                  ['sterilized', 'Sterilized'],
                ].map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-xs font-semibold text-stone-700">{label}</label>
                    <select
                      value={form[key]}
                      onChange={(e) => updateField(key, e.target.value)}
                      className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="YES">Yes</option>
                      <option value="NO">No</option>
                      <option value="UNKNOWN">Unknown</option>
                    </select>
                  </div>
                ))}
              </div>

              <div>
                <label htmlFor="wiz-temp" className="block text-xs font-semibold text-stone-700">
                  Temperament traits (comma-separated)
                </label>
                <input
                  id="wiz-temp"
                  type="text"
                  value={form.temperamentText}
                  onChange={(e) => updateField('temperamentText', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4">
              {dupChecking && (
                <p className="text-xs text-stone-500">Checking nearby listings for possible duplicates...</p>
              )}
              {duplicates.length > 0 && (
                <div className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-soft-orange" />
                    <div>
                      <p className="font-bold">This animal may already have been reported nearby.</p>
                      <p className="text-xs text-amber-900">
                        You can view an existing listing, contact its poster, or continue publishing anyway.
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {duplicates.map((dup) => (
                      <div
                        key={dup.animalId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white p-3"
                      >
                        <div>
                          <p className="font-bold text-charcoal">
                            {dup.name || `Unnamed ${SPECIES_LABELS[dup.species] || dup.species}`} ·{' '}
                            {dup.areaLabel}
                          </p>
                          <p className="text-xs text-stone-600">
                            Model similarity: {Math.round((dup.similarityScore || 0) * 100)}%
                            {dup.reasons?.length ? ` · ${dup.reasons.join(', ')}` : ''}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <a
                            href={`/animals/${dup.animalId}`}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-semibold text-charcoal"
                          >
                            View Possible Duplicate
                          </a>
                          {dup.createdBy && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const conv = await startConversation({
                                    recipientId: dup.createdBy,
                                    animalId: dup.animalId,
                                  });
                                  navigate(`/messages?conversation=${conv.id}`);
                                } catch {}
                              }}
                              className="rounded-lg bg-forest-green px-2.5 py-1 text-xs font-semibold text-white"
                            >
                              Contact Poster
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-3 rounded-2xl border border-stone-200 bg-off-white p-5 text-sm">
                <p className="font-bold text-charcoal">
                  {LISTING_TYPE_META[form.listingType]?.label} — {form.name || `Unnamed ${SPECIES_LABELS[form.species]}`}
                </p>
                <p className="text-stone-700">
                  {SPECIES_LABELS[form.species]} · {form.breed || 'Unknown'} · {formatAgeMonths(computedAgeMonths())} · {form.gender} · {form.size}
                </p>
                <p className="text-stone-700">{form.description}</p>
                <p className="text-xs text-stone-600">
                  Area: {form.areaLabel} (exact coordinates will be approximated publicly) · Photos attached: {files.length}
                </p>
                <p className="text-xs text-stone-600">
                  Vaccinated: {form.vaccinated} · Dewormed: {form.dewormed} · Sterilized: {form.sterilized}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="mt-8 flex items-center justify-between border-t border-stone-200 pt-5">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium disabled:opacity-40"
          >
            Back
          </button>

          {step < 6 ? (
            <button
              type="button"
              onClick={goNext}
              className="rounded-xl bg-forest-green px-5 py-2 text-sm font-semibold text-white hover:bg-forest-green-dark"
            >
              Next Step
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handlePublish}
              className="inline-flex items-center gap-2 rounded-xl bg-forest-green px-5 py-2 text-sm font-semibold text-white hover:bg-forest-green-dark disabled:opacity-60"
            >
              <Check className="h-4 w-4" />
              {submitting ? 'Publishing...' : 'Publish Listing'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
