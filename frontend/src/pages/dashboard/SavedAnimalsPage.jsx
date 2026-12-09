import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { extractApiError, fetchSavedAnimals, unsaveAnimal } from '../../api/client.js';
import { AnimalCard } from '../../components/AnimalCard.jsx';

export function SavedAnimalsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSaved = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchSavedAnimals();
      setItems(data.items || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load saved animals'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSaved();
  }, [loadSaved]);

  async function handleUnsave(animal) {
    await unsaveAnimal(animal.id);
    setItems((prev) => prev.filter((item) => item.id !== animal.id));
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-charcoal">Saved Animals</h1>
      <p className="mt-1 text-sm text-stone-600">Listings you bookmarked to revisit later</p>

      {error && (
        <div role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
          Loading saved animals...
        </div>
      ) : items.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-10 text-center">
          <p className="font-semibold text-charcoal">No saved animals yet</p>
          <Link
            to="/discover"
            className="mt-3 inline-block rounded-xl bg-forest-green px-4 py-2 text-sm font-semibold text-white"
          >
            Browse Animals
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((animal) => (
            <AnimalCard key={animal.id} animal={animal} onToggleSave={handleUnsave} />
          ))}
        </div>
      )}
    </div>
  );
}
