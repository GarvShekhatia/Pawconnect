import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  extractApiError,
  fetchMyApplications,
  fetchNotifications,
  fetchReceivedApplications,
  fetchRescueRequests,
  fetchSavedAnimals,
  fetchUserListings,
  markAllNotificationsRead,
  updateAdoptionStatus,
} from '../../api/client.js';
import { AnimalCard } from '../../components/AnimalCard.jsx';
import { useAuth } from '../../hooks/useAuth.js';

const TABS = [
  { id: 'listings', label: 'My Listings' },
  { id: 'my-apps', label: 'My Applications' },
  { id: 'received', label: 'Applications Received' },
  { id: 'rescues', label: 'My Rescues' },
  { id: 'saved', label: 'Saved Animals' },
  { id: 'notifications', label: 'Notifications' },
];

export function UserDashboardPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'listings';

  const [listings, setListings] = useState([]);
  const [myApps, setMyApps] = useState([]);
  const [receivedApps, setReceivedApps] = useState([]);
  const [rescues, setRescues] = useState([]);
  const [saved, setSaved] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');

  const loadAll = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const [listRes, myRes, recRes, rescueRes, savedRes, notifRes] = await Promise.all([
        fetchUserListings(user.id),
        fetchMyApplications(),
        fetchReceivedApplications(),
        fetchRescueRequests({ reporterId: user.id }),
        fetchSavedAnimals(),
        fetchNotifications(),
      ]);
      setListings(listRes.items || []);
      setMyApps(myRes.items || []);
      setReceivedApps(recRes.items || []);
      setRescues(rescueRes.items || []);
      setSaved(savedRes.items || []);
      setNotifications(notifRes.items || []);
    } catch (err) {
      setFeedback(extractApiError(err, 'Failed to load dashboard data'));
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleApplicationAction(appId, status) {
    setFeedback('');
    try {
      await updateAdoptionStatus(appId, { status });
      setFeedback(`Application updated to ${status}.`);
      await loadAll();
    } catch (err) {
      setFeedback(extractApiError(err, 'Could not update application status'));
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">My Dashboard</h1>
          <p className="text-sm text-stone-600">
            Manage your listings, adoption applications, rescues, and notifications
          </p>
        </div>
        <Link
          to="/settings/profile"
          className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-charcoal hover:bg-warm-cream"
        >
          Account Settings
        </Link>
      </div>

      <div className="mt-6 flex flex-wrap gap-2 border-b border-stone-200 pb-3">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSearchParams({ tab: t.id })}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
              activeTab === t.id
                ? 'bg-forest-green text-white'
                : 'bg-white text-stone-700 hover:bg-warm-cream'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div role="status" className="mt-4 rounded-xl border border-stone-200 bg-warm-cream px-4 py-3 text-sm text-charcoal">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-600">
          Loading dashboard...
        </div>
      ) : (
        <div className="mt-6">
          {activeTab === 'listings' && (
            listings.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
                You haven&apos;t posted any animal listings yet.{' '}
                <Link to="/animals/new" className="font-semibold text-forest-green underline">
                  Create one
                </Link>
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {listings.map((a) => (
                  <AnimalCard key={a.id} animal={a} showSaveButton={false} />
                ))}
              </div>
            )
          )}

          {activeTab === 'my-apps' && (
            myApps.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
                No adoption applications submitted yet.
              </div>
            ) : (
              <div className="space-y-3">
                {myApps.map((app) => (
                  <div key={app.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5">
                    <div>
                      <Link to={`/animals/${app.animalId}`} className="font-bold text-charcoal hover:underline">
                        {app.animal.name || app.animal.species} ({app.animal.areaLabel})
                      </Link>
                      <p className="mt-1 text-xs text-stone-600">
                        Status: <span className="font-semibold text-forest-green">{app.status}</span> · Applied{' '}
                        {new Date(app.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    {['PENDING', 'UNDER_REVIEW', 'SHORTLISTED', 'ACCEPTED'].includes(app.status) && (
                      <button
                        type="button"
                        onClick={() => handleApplicationAction(app.id, 'WITHDRAWN')}
                        className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )
          )}

          {activeTab === 'received' && (
            receivedApps.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
                No adoption applications received yet.
              </div>
            ) : (
              <div className="space-y-4">
                {receivedApps.map((app) => (
                  <div key={app.id} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-bold text-charcoal">
                          {app.applicant.fullName} applied for {app.animal.name || app.animal.species}
                        </p>
                        <p className="mt-1 text-xs text-stone-600">
                          Status: <span className="font-semibold text-forest-green">{app.status}</span> · Housing: {app.housingType} · Daily time: {app.dailyTimeCommitment}
                        </p>
                        <p className="mt-2 text-sm text-stone-700">{app.reason}</p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {app.status === 'PENDING' && (
                          <button
                            type="button"
                            onClick={() => handleApplicationAction(app.id, 'UNDER_REVIEW')}
                            className="rounded-lg border border-stone-300 px-3 py-1 text-xs font-semibold"
                          >
                            Review
                          </button>
                        )}
                        {['PENDING', 'UNDER_REVIEW'].includes(app.status) && (
                          <button
                            type="button"
                            onClick={() => handleApplicationAction(app.id, 'SHORTLISTED')}
                            className="rounded-lg bg-warm-cream px-3 py-1 text-xs font-semibold text-charcoal"
                          >
                            Shortlist
                          </button>
                        )}
                        {['PENDING', 'UNDER_REVIEW', 'SHORTLISTED'].includes(app.status) && (
                          <button
                            type="button"
                            onClick={() => handleApplicationAction(app.id, 'ACCEPTED')}
                            className="rounded-lg bg-forest-green px-3 py-1 text-xs font-semibold text-white"
                          >
                            Accept
                          </button>
                        )}
                        {app.status === 'ACCEPTED' && (
                          <button
                            type="button"
                            onClick={() => handleApplicationAction(app.id, 'COMPLETED')}
                            className="rounded-lg bg-soft-orange px-3 py-1 text-xs font-semibold text-white"
                          >
                            Confirm Adoption
                          </button>
                        )}
                        {['PENDING', 'UNDER_REVIEW', 'SHORTLISTED', 'ACCEPTED'].includes(app.status) && (
                          <button
                            type="button"
                            onClick={() => handleApplicationAction(app.id, 'REJECTED')}
                            className="rounded-lg border border-red-200 px-3 py-1 text-xs font-semibold text-red-700"
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {activeTab === 'rescues' && (
            rescues.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
                No rescue reports submitted yet.
              </div>
            ) : (
              <div className="space-y-3">
                {rescues.map((r) => (
                  <Link
                    key={r.id}
                    to={`/rescue/${r.id}`}
                    className="block rounded-2xl border border-stone-200 bg-white p-4 hover:border-soft-orange"
                  >
                    <p className="font-bold text-charcoal">
                      {r.species} ({r.emergencyType}) — {r.urgency} · {r.status}
                    </p>
                    <p className="mt-1 text-xs text-stone-600">{r.location.areaLabel}</p>
                  </Link>
                ))}
              </div>
            )
          )}

          {activeTab === 'saved' && (
            saved.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
                No saved animals yet.
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {saved.map((a) => (
                  <AnimalCard key={a.id} animal={a} showSaveButton={false} />
                ))}
              </div>
            )
          )}

          {activeTab === 'notifications' && (
            <div className="space-y-3">
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await markAllNotificationsRead();
                    void loadAll();
                  }}
                  className="rounded-xl bg-forest-green px-4 py-2 text-xs font-semibold text-white"
                >
                  Mark All Read
                </button>
              )}
              {notifications.length === 0 ? (
                <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
                  No notifications yet.
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-2xl border border-stone-200 p-4 text-sm ${
                      n.isRead ? 'bg-white text-stone-600' : 'bg-warm-cream text-charcoal'
                    }`}
                  >
                    <p className="font-bold">{n.title}</p>
                    <p className="mt-0.5">{n.message}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
