import { Compass, HeartHandshake, MapPin, PawPrint, Search, ShieldAlert, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { extractApiError, fetchAnimals } from '../../api/client.js';
import { AnimalCard } from '../../components/AnimalCard.jsx';

export function LandingPage() {
  const navigate = useNavigate();
  const [searchCity, setSearchCity] = useState('Jaipur');
  const [adoptionListings, setAdoptionListings] = useState([]);
  const [rescueListings, setRescueListings] = useState([]);
  const [stats, setStats] = useState({ totalActive: 0, adoptionCount: 0, rescueCount: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadLanding() {
      setLoading(true);
      setError('');
      try {
        const [adoptRes, rescueRes, allRes] = await Promise.all([
          fetchAnimals({ listingType: 'ADOPTION', limit: 3 }),
          fetchAnimals({ listingType: 'RESCUE', limit: 3 }),
          fetchAnimals({ limit: 1 }),
        ]);

        if (!cancelled) {
          setAdoptionListings(adoptRes.items || []);
          setRescueListings(rescueRes.items || []);
          setStats({
            totalActive: allRes.pagination?.total || 0,
            adoptionCount: adoptRes.pagination?.total || 0,
            rescueCount: rescueRes.pagination?.total || 0,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(extractApiError(err, 'Unable to load community listings'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadLanding();
    return () => {
      cancelled = true;
    };
  }, []);

  function handleQuickSearch(e) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchCity.trim()) params.set('q', searchCity.trim());
    navigate(`/discover?${params.toString()}`);
  }

  return (
    <div className="bg-off-white text-charcoal">
      {/* Hero */}
      <section className="border-b border-stone-200 bg-gradient-to-br from-warm-cream via-off-white to-warm-cream/60 py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-forest-green/10 px-3 py-1 text-xs font-semibold text-forest-green">
              <PawPrint className="h-3.5 w-3.5" />
              Community Animal Adoption &amp; Rescue — Jaipur
            </span>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-charcoal sm:text-5xl">
              Every animal deserves a home.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-stone-700 sm:text-lg">
              Discover animals near you, support local rescues, and help create a safer world for animals.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/discover?listingType=ADOPTION"
                className="inline-flex items-center gap-2 rounded-xl bg-forest-green px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-green-dark"
              >
                <Compass className="h-4 w-4" />
                Find a Pet
              </Link>
              <Link
                to="/animals/new"
                className="inline-flex items-center gap-2 rounded-xl bg-soft-orange px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:opacity-90"
              >
                <ShieldAlert className="h-4 w-4" />
                Report an Animal
              </Link>
            </div>

            <form
              onSubmit={handleQuickSearch}
              className="mt-8 flex max-w-xl flex-col gap-2 rounded-2xl border border-stone-200 bg-white p-2 shadow-sm sm:flex-row"
            >
              <div className="flex flex-1 items-center gap-2 px-3">
                <MapPin className="h-4 w-4 shrink-0 text-forest-green" />
                <input
                  type="text"
                  value={searchCity}
                  onChange={(e) => setSearchCity(e.target.value)}
                  placeholder="Search by area, breed, or keyword (e.g. Vaishali Nagar)"
                  className="w-full py-2 text-sm text-charcoal focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-forest-green px-5 py-2.5 text-sm font-semibold text-white hover:bg-forest-green-dark"
              >
                <Search className="h-4 w-4" />
                Search Nearby
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* Live Stats */}
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-stone-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Active Community Listings
            </p>
            <p className="mt-2 text-3xl font-extrabold text-forest-green">{stats.totalActive}</p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Available for Adoption
            </p>
            <p className="mt-2 text-3xl font-extrabold text-charcoal">{stats.adoptionCount}</p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Active Rescue Requests
            </p>
            <p className="mt-2 text-3xl font-extrabold text-soft-orange">{stats.rescueCount}</p>
          </div>
        </div>
      </section>

      {/* Featured Adoption & Rescue */}
      <section className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {error && (
          <div role="alert" className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {error}
          </div>
        )}

        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-charcoal">Featured Adoption Listings</h2>
            <p className="text-sm text-stone-600">Dogs and cats looking for loving homes</p>
          </div>
          <Link to="/discover?listingType=ADOPTION" className="text-sm font-semibold text-forest-green hover:underline">
            View all →
          </Link>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
            Loading featured animals...
          </div>
        ) : adoptionListings.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
            No adoption listings yet. Be the first to create one!
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {adoptionListings.map((animal) => (
              <AnimalCard key={animal.id} animal={animal} showSaveButton={false} />
            ))}
          </div>
        )}

        <div className="mb-5 mt-12 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-charcoal">Animals Needing Rescue</h2>
            <p className="text-sm text-stone-600">Approximate public locations protect animal &amp; reporter safety</p>
          </div>
          <Link to="/discover?listingType=RESCUE" className="text-sm font-semibold text-soft-orange hover:underline">
            View rescues →
          </Link>
        </div>

        {!loading && rescueListings.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
            No active rescue listings right now.
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {rescueListings.map((animal) => (
              <AnimalCard key={animal.id} animal={animal} showSaveButton={false} />
            ))}
          </div>
        )}
      </section>

      {/* How It Works & Categories */}
      <section className="mt-10 border-t border-stone-200 bg-warm-cream/60 py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-2xl font-bold text-charcoal">How PawConnect Works</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-3">
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <MapPin className="h-6 w-6 text-forest-green" />
              <h3 className="mt-3 font-bold text-charcoal">1. Location-Aware Discovery</h3>
              <p className="mt-1 text-sm text-stone-600">
                Search within 500 m to 25 km using PostGIS spatial queries and interactive OpenStreetMap views.
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <HeartHandshake className="h-6 w-6 text-soft-orange" />
              <h3 className="mt-3 font-bold text-charcoal">2. Human-Led Decisions</h3>
              <p className="mt-1 text-sm text-stone-600">
                Every adoption, foster placement, and rescue coordination is decided transparently by people.
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <Sparkles className="h-6 w-6 text-forest-green" />
              <h3 className="mt-3 font-bold text-charcoal">3. Foster &amp; Lost/Found</h3>
              <p className="mt-1 text-sm text-stone-600">
                Post temporary foster needs or lost &amp; found pets with clear public area privacy protection.
              </p>
            </div>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <Link
              to="/discover?listingType=FOSTER"
              className="rounded-2xl border border-stone-200 bg-white p-5 transition hover:border-forest-green"
            >
              <h3 className="font-bold text-charcoal">Foster Opportunities →</h3>
              <p className="mt-1 text-sm text-stone-600">
                Provide short-term care while animals recover or wait for permanent adoption.
              </p>
            </Link>
            <Link
              to="/discover?listingType=LOST"
              className="rounded-2xl border border-stone-200 bg-white p-5 transition hover:border-soft-orange"
            >
              <h3 className="font-bold text-charcoal">Lost &amp; Found Board →</h3>
              <p className="mt-1 text-sm text-stone-600">
                Browse missing and found pets reported across local neighborhoods.
              </p>
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-stone-200 bg-white py-6 text-center text-xs text-stone-500">
        PawConnect — Community Animal Adoption &amp; Rescue Platform · For immediate veterinary emergencies, contact your local emergency vet clinic.
      </footer>
    </div>
  );
}
