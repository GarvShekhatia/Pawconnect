import { useState } from 'react';
import {
  extractApiError,
  extractApiFieldErrors,
  submitAdoptionApplication,
} from '../../api/client.js';
import { FieldError } from '../../components/FieldError.jsx';

export function AdoptionFormModal({ animal, onClose, onSuccess }) {
  const [form, setForm] = useState({
    reason: '',
    petExperience: '',
    housingType: 'House with yard',
    hasPetPermission: true,
    primaryCaregiver: 'Myself',
    hasOtherPets: false,
    otherPetsDetails: '',
    dailyTimeCommitment: '3-4 hours daily',
    financiallyPrepared: true,
    willingVetCare: true,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setFieldErrors({});
    try {
      const app = await submitAdoptionApplication({
        animalId: animal.id,
        ...form,
        otherPetsDetails: form.hasOtherPets ? form.otherPetsDetails : null,
      });
      onSuccess(app);
    } catch (err) {
      setFieldErrors(extractApiFieldErrors(err));
      setError(extractApiError(err, 'Unable to submit adoption application'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="text-xl font-bold text-charcoal">
          Adoption Application for {animal.name || animal.species}
        </h2>
        <p className="mt-1 text-xs text-stone-600">
          Applications are carefully reviewed by the listing owner or shelter team.
        </p>

        {error && (
          <div role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4 text-sm">
          <div>
            <label htmlFor="adopt-reason" className="block text-xs font-semibold text-charcoal">
              1. Why do you want to adopt this animal?
            </label>
            <textarea
              id="adopt-reason"
              required
              minLength={10}
              rows={3}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2"
            />
            <FieldError error={fieldErrors.reason} />
          </div>

          <div>
            <label htmlFor="adopt-exp" className="block text-xs font-semibold text-charcoal">
              2. Have you owned a pet before? Please describe your experience.
            </label>
            <textarea
              id="adopt-exp"
              required
              minLength={2}
              rows={2}
              value={form.petExperience}
              onChange={(e) => setForm({ ...form, petExperience: e.target.value })}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2"
            />
            <FieldError error={fieldErrors.petExperience} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="adopt-housing" className="block text-xs font-semibold text-charcoal">
                3. Do you live in a house or apartment?
              </label>
              <select
                id="adopt-housing"
                value={form.housingType}
                onChange={(e) => setForm({ ...form, housingType: e.target.value })}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2"
              >
                <option>House with yard</option>
                <option>House without yard</option>
                <option>Apartment</option>
                <option>Farm / Rural</option>
              </select>
            </div>

            <div>
              <label htmlFor="adopt-caregiver" className="block text-xs font-semibold text-charcoal">
                5. Who will be responsible for the animal?
              </label>
              <input
                id="adopt-caregiver"
                required
                type="text"
                value={form.primaryCaregiver}
                onChange={(e) => setForm({ ...form, primaryCaregiver: e.target.value })}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2"
              />
              <FieldError error={fieldErrors.primaryCaregiver} />
            </div>
          </div>

          <div>
            <label htmlFor="adopt-time" className="block text-xs font-semibold text-charcoal">
              7. How much time can you dedicate daily?
            </label>
            <input
              id="adopt-time"
              required
              type="text"
              value={form.dailyTimeCommitment}
              onChange={(e) => setForm({ ...form, dailyTimeCommitment: e.target.value })}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2"
            />
            <FieldError error={fieldErrors.dailyTimeCommitment} />
          </div>

          <div className="space-y-2 rounded-xl bg-off-white p-4 text-xs">
            <label className="flex items-center gap-2 font-medium text-charcoal">
              <input
                type="checkbox"
                checked={form.hasPetPermission}
                onChange={(e) => setForm({ ...form, hasPetPermission: e.target.checked })}
              />
              4. I have permission (family/landlord/society) to keep pets.
            </label>

            <label className="flex items-center gap-2 font-medium text-charcoal">
              <input
                type="checkbox"
                checked={form.hasOtherPets}
                onChange={(e) => setForm({ ...form, hasOtherPets: e.target.checked })}
              />
              6. I currently have other pets at home.
            </label>

            {form.hasOtherPets && (
              <input
                type="text"
                placeholder="Tell us about your current pets..."
                value={form.otherPetsDetails}
                onChange={(e) => setForm({ ...form, otherPetsDetails: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
              />
            )}

            <label className="flex items-center gap-2 font-medium text-charcoal">
              <input
                type="checkbox"
                checked={form.financiallyPrepared}
                onChange={(e) => setForm({ ...form, financiallyPrepared: e.target.checked })}
              />
              8. I am financially prepared for regular food and veterinary care.
            </label>

            <label className="flex items-center gap-2 font-medium text-charcoal">
              <input
                type="checkbox"
                checked={form.willingVetCare}
                onChange={(e) => setForm({ ...form, willingVetCare: e.target.checked })}
              />
              9. I am willing to provide necessary veterinary treatment and vaccinations.
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-forest-green px-5 py-2 text-xs font-semibold text-white hover:bg-forest-green-dark disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit Application'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
