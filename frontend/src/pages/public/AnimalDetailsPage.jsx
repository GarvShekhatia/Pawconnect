import {
  Archive,
  BadgeCheck,
  Edit3,
  Flag,
  Heart,
  MapPin,
  MessageCircle,
  PawPrint,
  Share2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  archiveAnimalListing,
  createFosterRequest,
  extractApiError,
  fetchAnimalById,
  reportAnimalListing,
  saveAnimal,
  startConversation,
  unsaveAnimal,
  updateAnimalStatus,
} from '../../api/client.js';
import { useAuth } from '../../hooks/useAuth.js';
import {
  ANIMAL_STATUS_META,
  formatAgeMonths,
  LISTING_TYPE_META,
  SPECIES_LABELS,
} from '../../utils/formatters.js';
import { AnimalImage } from '../../components/AnimalImage.jsx';
import { MedicalRecordsSection } from '../../components/MedicalRecordsSection.jsx';
import { AdoptionFormModal } from '../adoption/AdoptionFormModal.jsx';

export function AnimalDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();

  const [animal, setAnimal] = useState(null);
  const [selectedImage, setSelectedImage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [showReportModal, setShowReportModal] = useState(false);
  const [showAdoptionModal, setShowAdoptionModal] = useState(false);
  const [reportReason, setReportReason] = useState('Suspicious or misleading information');
  const [reportDesc, setReportDesc] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const loadAnimal = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAnimalById(id);
      setAnimal(data);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load animal profile'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadAnimal();
  }, [loadAnimal]);

  async function handleToggleSave() {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    try {
      if (animal.isSaved) {
        await unsaveAnimal(animal.id);
      } else {
        await saveAnimal(animal.id);
      }
      setAnimal((prev) => ({ ...prev, isSaved: !prev.isSaved }));
    } catch (err) {
      setToast(extractApiError(err, 'Unable to update saved status'));
    }
  }

  async function handleShare() {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: animal.name || 'PawConnect Animal Listing',
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl);
      setToast('Listing link copied to clipboard.');
    }
  }

  async function handleArchive() {
    try {
      await archiveAnimalListing(animal.id);
      navigate('/discover');
    } catch (err) {
      setToast(extractApiError(err, 'Unable to archive listing'));
    }
  }

  async function handleOutcomeStatusChange(nextStatus) {
    try {
      const updated = await updateAnimalStatus(animal.id, nextStatus);
      setAnimal(updated);
      setToast(
        nextStatus === 'REUNITED'
          ? 'Listing marked as Reunited and removed from public discovery.'
          : `Listing status updated to ${nextStatus}.`
      );
    } catch (err) {
      setToast(extractApiError(err, 'Unable to update listing status'));
    }
  }

  async function handleReportSubmit(e) {
    e.preventDefault();
    setSubmittingReport(true);
    try {
      await reportAnimalListing(animal.id, {
        reason: reportReason,
        description: reportDesc,
      });
      setShowReportModal(false);
      setReportDesc('');
      setToast('Report submitted for administrator review.');
    } catch (err) {
      setToast(extractApiError(err, 'Unable to submit report'));
    } finally {
      setSubmittingReport(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-center text-sm text-stone-600">
        Loading animal profile...
      </div>
    );
  }

  if (error || !animal) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          {error || 'Animal listing not found'}
        </div>
      </div>
    );
  }

  const isOwner = user && (user.id === animal.createdBy || user.role === 'ADMIN');
  const typeMeta = LISTING_TYPE_META[animal.listingType] || {
    label: animal.listingType,
    badgeClass: 'bg-stone-700 text-white',
  };
  const statusMeta = ANIMAL_STATUS_META[animal.status] || {
    label: animal.status,
    badgeClass: 'bg-stone-100 text-stone-700',
  };
  const isClosedListing = ['REUNITED', 'CLOSED', 'ARCHIVED', 'REMOVED'].includes(animal.status);
  const images = animal.images || [];
  const activeImg = images[selectedImage]?.imageUrl || animal.primaryImageUrl;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      {toast && (
        <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {toast}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-5">
        {/* Gallery */}
        <div className="lg:col-span-3">
          <AnimalImage
            src={activeImg}
            alt={animal.name || 'Animal photograph'}
            aspect="16/10"
            rounded="rounded-2xl"
            lazy={false}
            placeholderLabel="No photographs uploaded yet"
            iconClassName="h-16 w-16"
            className="border border-stone-200"
          />

          {images.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto">
              {images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedImage(idx)}
                  className={`w-24 shrink-0 overflow-hidden rounded-xl border-2 ${
                    idx === selectedImage ? 'border-forest-green' : 'border-transparent'
                  }`}
                >
                  <AnimalImage
                    src={img.imageUrl}
                    alt={`${animal.name || 'Animal'} thumbnail ${idx + 1}`}
                    aspect="4/3"
                    rounded="rounded-none"
                    compact
                    lazy
                  />
                </button>
              ))}
            </div>
          )}

          {/* Story */}
          <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-6">
            <h2 className="text-lg font-bold text-charcoal">Story</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-stone-700">
              {animal.description}
            </p>

            {animal.temperament?.length > 0 && (
              <div className="mt-5">
                <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500">
                  Personality &amp; Temperament
                </h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {animal.temperament.map((trait) => (
                    <span
                      key={trait}
                      className="rounded-full bg-warm-cream px-3 py-1 text-xs font-medium text-charcoal"
                    >
                      {trait}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <MedicalRecordsSection animal={animal} />
        </div>

        {/* Details & Actions */}
        <div className="space-y-5 lg:col-span-2">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${typeMeta.badgeClass}`}>
                {typeMeta.label}
              </span>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusMeta.badgeClass}`}>
                {statusMeta.label}
              </span>
            </div>

            {isClosedListing && (
              <div
                role="status"
                className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900"
              >
                {animal.status === 'REUNITED'
                  ? 'Reunited: this animal has been reunited and no longer appears in Discover.'
                  : `This listing is ${statusMeta.label.toLowerCase()} and no longer appears in Discover.`}
              </div>
            )}

            <h1 className="mt-3 text-2xl font-extrabold text-charcoal">
              {animal.name || `Unnamed ${SPECIES_LABELS[animal.species] || 'Animal'}`}
            </h1>
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-stone-600">
              <MapPin className="h-4 w-4 text-forest-green" />
              {animal.location?.areaLabel} (approx. public location)
            </p>

            <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-stone-100 pt-4 text-sm">
              <div>
                <dt className="text-xs text-stone-500">Species</dt>
                <dd className="font-semibold">{SPECIES_LABELS[animal.species] || animal.species}</dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Breed</dt>
                <dd className="font-semibold">{animal.breed || 'Unknown'}</dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Age</dt>
                <dd className="font-semibold">{formatAgeMonths(animal.ageMonths)}</dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Gender / Size</dt>
                <dd className="font-semibold">{animal.gender} · {animal.size}</dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Coat Color</dt>
                <dd className="font-semibold">{animal.color || 'Unknown'}</dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Health</dt>
                <dd className="font-semibold">{animal.healthStatus || 'Unknown'}</dd>
              </div>
            </dl>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-off-white p-3 text-center text-xs">
              <div>
                <span className="block text-stone-500">Vaccinated</span>
                <span className="font-bold text-charcoal">{animal.vaccinated}</span>
              </div>
              <div>
                <span className="block text-stone-500">Dewormed</span>
                <span className="font-bold text-charcoal">{animal.dewormed}</span>
              </div>
              <div>
                <span className="block text-stone-500">Sterilized</span>
                <span className="font-bold text-charcoal">{animal.sterilized}</span>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              {animal.listingType === 'ADOPTION' && animal.status === 'AVAILABLE' && !isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      navigate('/login');
                      return;
                    }
                    setShowAdoptionModal(true);
                  }}
                  className="w-full rounded-xl bg-forest-green px-4 py-2.5 text-sm font-semibold text-white hover:bg-forest-green-dark"
                >
                  Apply to Adopt
                </button>
              )}

              {animal.listingType === 'FOSTER' && animal.status === 'AVAILABLE' && !isOwner && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!isAuthenticated) {
                      navigate('/login');
                      return;
                    }
                    try {
                      await createFosterRequest({
                        animalId: animal.id,
                        startDate: new Date().toISOString().slice(0, 10),
                        notes: 'Caregiver offering temporary foster care.',
                      });
                      setToast('Foster offer submitted! Manage it in your Foster Portal.');
                    } catch (err) {
                      setToast(extractApiError(err, 'Unable to submit foster offer'));
                    }
                  }}
                  className="w-full rounded-xl bg-soft-orange px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90"
                >
                  Offer to Foster
                </button>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleToggleSave}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 px-3 py-2 text-xs font-semibold text-charcoal hover:bg-warm-cream"
                >
                  <Heart className={`h-4 w-4 ${animal.isSaved ? 'fill-soft-orange text-soft-orange' : ''}`} />
                  {animal.isSaved ? 'Saved' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 px-3 py-2 text-xs font-semibold text-charcoal hover:bg-warm-cream"
                >
                  <Share2 className="h-4 w-4" />
                  Share
                </button>
              </div>

              {!isOwner && !isClosedListing && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!isAuthenticated) {
                      navigate('/login');
                      return;
                    }
                    try {
                      const conv = await startConversation({
                        recipientId: animal.poster?.id || animal.createdBy,
                        animalId: animal.id,
                      });
                      navigate(`/messages?conversation=${conv.id}`);
                    } catch (err) {
                      setToast(extractApiError(err, 'Unable to open conversation'));
                    }
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-stone-300 px-3 py-2 text-xs font-semibold text-charcoal hover:bg-warm-cream"
                >
                  <MessageCircle className="h-4 w-4" />
                  Message Poster
                </button>
              )}

              {!isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      navigate('/login');
                      return;
                    }
                    setShowReportModal(true);
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-stone-600 hover:bg-red-50 hover:text-red-700"
                >
                  <Flag className="h-3.5 w-3.5" />
                  Report Listing
                </button>
              )}
            </div>
          </div>

          {/* Poster Info */}
          <div className="rounded-2xl border border-stone-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Posted By</p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <div>
                <p className="font-bold text-charcoal">{animal.poster?.fullName}</p>
                <p className="text-xs text-stone-500">
                  {animal.poster?.role} · Listed {new Date(animal.createdAt).toLocaleDateString()}
                </p>
              </div>
              {animal.poster?.verificationStatus === 'VERIFIED' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-forest-green">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  Verified
                </span>
              )}
            </div>
          </div>

          {isOwner && (
            <div className="space-y-2 rounded-2xl border border-stone-200 bg-warm-cream p-4">
              {['LOST', 'FOUND'].includes(animal.listingType) &&
                ['AVAILABLE', 'PENDING'].includes(animal.status) && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleOutcomeStatusChange('REUNITED')}
                      className="flex-1 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      Mark as Reunited
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOutcomeStatusChange('CLOSED')}
                      className="flex-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      Close Listing
                    </button>
                  </div>
                )}
              <div className="flex gap-2">
                <Link
                  to={`/animals/${animal.id}/edit`}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-forest-green px-3 py-2 text-xs font-semibold text-white hover:bg-forest-green-dark"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit Listing
                </Link>
                {animal.status !== 'ARCHIVED' && (
                  <button
                    type="button"
                    onClick={handleArchive}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    Archive
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Report Modal */}
      {showAdoptionModal && (
        <AdoptionFormModal
          animal={animal}
          onClose={() => setShowAdoptionModal(false)}
          onSuccess={() => {
            setShowAdoptionModal(false);
            setToast('Adoption application submitted! Track it in your Dashboard.');
          }}
        />
      )}
      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-lg font-bold text-charcoal">Report Listing</h2>
            <p className="mt-1 text-xs text-stone-600">
              Help moderators keep PawConnect safe and accurate.
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-charcoal">Reason</label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option>Suspicious or misleading information</option>
                  <option>Duplicate listing</option>
                  <option>Commercial breeding / sale</option>
                  <option>Inappropriate content</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-charcoal">Details (optional)</label>
                <textarea
                  rows={3}
                  value={reportDesc}
                  onChange={(e) => setReportDesc(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  placeholder="Share context for our moderation team..."
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingReport}
                className="rounded-xl bg-soft-orange px-4 py-2 text-xs font-semibold text-white"
              >
                {submittingReport ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
