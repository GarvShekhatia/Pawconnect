import { FileText, PlusCircle, ShieldCheck, Stethoscope } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  addAnimalMedicalRecord,
  extractApiError,
  fetchAnimalMedicalRecords,
  uploadMedicalRecordDocument,
  verifyMedicalRecord,
} from '../api/client.js';
import { useAuth } from '../hooks/useAuth.js';

const RECORD_TYPES = [
  'VACCINATION',
  'DEWORMING',
  'STERILIZATION',
  'DIAGNOSIS',
  'MEDICATION',
  'VET_VISIT',
  'TREATMENT',
];

export function MedicalRecordsSection({ animal }) {
  const { user, isAuthenticated } = useAuth();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);

  const [recordType, setRecordType] = useState('VACCINATION');
  const [title, setTitle] = useState('');
  const [treatmentDate, setTreatmentDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [medicationInfo, setMedicationInfo] = useState('');
  const [vetClinicName, setVetClinicName] = useState('');
  const [vetName, setVetName] = useState('');
  const [docFile, setDocFile] = useState(null);

  const load = useCallback(async () => {
    if (!animal?.id) return;
    setLoading(true);
    try {
      const data = await fetchAnimalMedicalRecords(animal.id);
      setRecords(data.items || []);
    } catch {
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [animal?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const canVerify = Boolean(user && ['ADMIN', 'ORGANIZATION'].includes(user.role));

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const created = await addAnimalMedicalRecord(animal.id, {
        recordType,
        title,
        description,
        medicationInfo: medicationInfo.trim() || null,
        vetClinicName: vetClinicName.trim() || null,
        vetName: vetName.trim() || null,
        treatmentDate,
      });

      if (docFile) {
        await uploadMedicalRecordDocument(created.id, docFile);
      }

      setTitle('');
      setDescription('');
      setMedicationInfo('');
      setVetClinicName('');
      setVetName('');
      setDocFile(null);
      setShowForm(false);
      setFeedback('Medical record added.');
      await load();
    } catch (err) {
      setError(extractApiError(err, 'Unable to add medical record'));
    } finally {
      setSaving(false);
    }
  }

  async function handleVerify(recordId) {
    setError('');
    setFeedback('');
    try {
      await verifyMedicalRecord(recordId, {});
      setFeedback('Record marked as Vet Verified.');
      await load();
    } catch (err) {
      setError(extractApiError(err, 'Could not verify medical record'));
    }
  }

  return (
    <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Stethoscope className="h-5 w-5 text-forest-green" />
          <h2 className="text-lg font-bold text-charcoal">Medical &amp; Health Records</h2>
        </div>

        {isAuthenticated && (
          <button
            type="button"
            onClick={() => setShowForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-semibold text-charcoal hover:bg-warm-cream"
          >
            <PlusCircle className="h-3.5 w-3.5 text-forest-green" />
            {showForm ? 'Close Form' : 'Add Health Record'}
          </button>
        )}
      </div>

      {error && (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}
      {feedback && (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {feedback}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mt-4 space-y-3 rounded-xl border border-stone-200 bg-off-white p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="med-type" className="mb-1 block text-xs font-semibold text-stone-700">
                Record Type
              </label>
              <select
                id="med-type"
                value={recordType}
                onChange={(e) => setRecordType(e.target.value)}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                {RECORD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="med-date" className="mb-1 block text-xs font-semibold text-stone-700">
                Treatment Date
              </label>
              <input
                id="med-date"
                type="date"
                required
                value={treatmentDate}
                onChange={(e) => setTreatmentDate(e.target.value)}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="med-title" className="mb-1 block text-xs font-semibold text-stone-700">
              Record Title
            </label>
            <input
              id="med-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Rabies Vaccine Booster"
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="med-desc" className="mb-1 block text-xs font-semibold text-stone-700">
              Clinical / Care Notes
            </label>
            <textarea
              id="med-desc"
              rows={2}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Vaccination details, recovery notes, or checkup summary..."
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={medicationInfo}
              onChange={(e) => setMedicationInfo(e.target.value)}
              placeholder="Medication (optional)"
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={vetClinicName}
              onChange={(e) => setVetClinicName(e.target.value)}
              placeholder="Vet clinic (optional)"
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={vetName}
              onChange={(e) => setVetName(e.target.value)}
              placeholder="Veterinarian name"
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label htmlFor="med-doc" className="mb-1 block text-xs font-semibold text-stone-700">
              Supporting Document Photo (optional JPG/PNG/WebP)
            </label>
            <input
              id="med-doc"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setDocFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-stone-700"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-forest-green px-4 py-2 text-xs font-semibold text-white hover:bg-forest-green-dark disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Medical Record'}
          </button>
        </form>
      )}

      {loading ? (
        <p className="mt-4 text-xs text-stone-500">Loading health records...</p>
      ) : records.length === 0 ? (
        <p className="mt-4 text-sm text-stone-500">
          No medical records added yet.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {records.map((rec) => {
            const isVerified = rec.verificationStatus === 'VET_VERIFIED';
            return (
              <div key={rec.id} className="rounded-xl border border-stone-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-charcoal">
                      {rec.recordType}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        isVerified
                          ? 'bg-emerald-100 text-forest-green'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {isVerified && <ShieldCheck className="h-3.5 w-3.5" />}
                      {isVerified ? 'Vet Verified' : 'User Entered'}
                    </span>
                  </div>
                  <span className="text-xs text-stone-500">
                    {String(rec.treatmentDate).slice(0, 10)}
                  </span>
                </div>

                <h3 className="mt-2 font-bold text-charcoal">{rec.title}</h3>
                <p className="mt-1 text-sm text-stone-700">{rec.description}</p>

                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-500">
                  {rec.medicationInfo && <span>Medication: {rec.medicationInfo}</span>}
                  {rec.vetClinicName && <span>Clinic: {rec.vetClinicName}</span>}
                  {rec.vetName && <span>Vet: {rec.vetName}</span>}
                  <span>Added by: {rec.addedByName}</span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-3">
                  {rec.documentUrl && (
                    <a
                      href={rec.documentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-forest-green hover:underline"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      View Document
                    </a>
                  )}
                  {canVerify && !isVerified && (
                    <button
                      type="button"
                      onClick={() => handleVerify(rec.id)}
                      className="rounded-lg bg-forest-green px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      Verify Record
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
