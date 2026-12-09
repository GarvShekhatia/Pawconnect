import { BadgeCheck, Building2, MapPin } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  createOrganization,
  extractApiError,
  fetchOrganizations,
} from '../../api/client.js';
import { useAuth } from '../../hooks/useAuth.js';

export function OrganizationsPage() {
  const { isAuthenticated } = useAuth();
  const [items, setItems] = useState([]);
  const [cityFilter, setCityFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [name, setName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [city, setCity] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [description, setDescription] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchOrganizations(cityFilter.trim() ? { city: cityFilter.trim() } : {});
      setItems(data.items || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load organizations'));
    } finally {
      setLoading(false);
    }
  }, [cityFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      await createOrganization({
        name,
        contactEmail,
        city,
        registrationNumber: registrationNumber.trim() || undefined,
        description: description.trim() || undefined,
      });
      setName('');
      setContactEmail('');
      setCity('');
      setRegistrationNumber('');
      setDescription('');
      setShowForm(false);
      setFeedback('Organization registered and submitted for admin verification.');
      await load();
    } catch (err) {
      setError(extractApiError(err, 'Failed to register organization'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">Partner Shelters &amp; NGOs</h1>
          <p className="text-sm text-stone-600">
            Browse verified animal welfare organizations or register your shelter
          </p>
        </div>

        {isAuthenticated && (
          <button
            type="button"
            onClick={() => setShowForm((s) => !s)}
            className="rounded-xl bg-forest-green px-4 py-2 text-sm font-semibold text-white hover:bg-forest-green-dark"
          >
            {showForm ? 'Cancel' : 'Register Organization'}
          </button>
        )}
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {feedback && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {feedback}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mt-6 space-y-3 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-lg font-bold text-charcoal">Register Shelter / NGO</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Organization name"
              className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="Contact email"
              className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
              placeholder="NGO / Trust Registration No. (optional)"
              className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Mission, shelter capacity, services..."
            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-forest-green px-5 py-2 text-sm font-semibold text-white hover:bg-forest-green-dark disabled:opacity-60"
          >
            {saving ? 'Submitting...' : 'Submit for Verification'}
          </button>
        </form>
      )}

      <div className="mt-5">
        <input
          type="text"
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          placeholder="Filter organizations by city..."
          className="w-full max-w-sm rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
        />
      </div>

      {loading ? (
        <p className="mt-6 text-sm text-stone-500">Loading organizations...</p>
      ) : items.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
          No organizations registered yet.
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((org) => (
            <div key={org.id} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-forest-green" />
                  <h2 className="font-bold text-charcoal">{org.name}</h2>
                </div>
                {org.verificationStatus === 'VERIFIED' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-forest-green">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    Verified
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                    {org.verificationStatus}
                  </span>
                )}
              </div>
              <p className="mt-2 inline-flex items-center gap-1 text-xs text-stone-500">
                <MapPin className="h-3.5 w-3.5 text-forest-green" />
                {org.city}
              </p>
              {org.description && <p className="mt-2 text-xs text-stone-600">{org.description}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
