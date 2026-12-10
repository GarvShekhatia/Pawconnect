import { useCallback, useEffect, useState } from 'react';
import {
  extractApiError,
  fetchAdminUsers,
  suspendAdminUser,
  unsuspendAdminUser,
} from '../../api/client.js';
import { useAuth } from '../../hooks/useAuth.js';

export function UsersModerationPage() {
  const { user: currentUser } = useAuth();
  const [q, setQ] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reasonDrafts, setReasonDrafts] = useState({});

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAdminUsers(q ? { q } : {});
      setUsers(data.items || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load users'));
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  async function handleSuspend(userId) {
    const reason = (reasonDrafts[userId] || '').trim() || 'Suspended by administrator';
    try {
      const updated = await suspendAdminUser(userId, reason);
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, ...updated } : u)));
    } catch (err) {
      setError(extractApiError(err, 'Unable to suspend user'));
    }
  }

  async function handleUnsuspend(userId) {
    try {
      const updated = await unsuspendAdminUser(userId);
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, ...updated } : u)));
    } catch (err) {
      setError(extractApiError(err, 'Unable to unsuspend user'));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search users by name or email..."
          className="w-full max-w-sm rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm"
        />
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
          Loading users...
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-off-white text-xs uppercase text-stone-500">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-charcoal">{u.fullName}</p>
                    <p className="text-xs text-stone-500">{u.email}</p>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>{u.role}</span>
                      {u.volunteerStatus && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            u.volunteerStatus === 'VERIFIED'
                              ? 'bg-emerald-50 text-forest-green'
                              : u.volunteerStatus === 'PENDING'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          Volunteer: {u.volunteerStatus}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        u.accountStatus === 'ACTIVE'
                          ? 'bg-emerald-50 text-forest-green'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {u.accountStatus}
                    </span>
                    {u.suspendedReason && (
                      <p className="mt-1 text-xs text-stone-500">{u.suspendedReason}</p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {u.id === currentUser?.id ? (
                      <span className="text-xs text-stone-400">Current admin</span>
                    ) : u.accountStatus === 'ACTIVE' ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          placeholder="Reason"
                          value={reasonDrafts[u.id] || ''}
                          onChange={(e) =>
                            setReasonDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))
                          }
                          className="w-36 rounded-lg border border-stone-300 px-2 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleSuspend(u.id)}
                          className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                        >
                          Suspend
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleUnsuspend(u.id)}
                        className="rounded-lg bg-forest-green px-3 py-1 text-xs font-semibold text-white hover:bg-forest-green-dark"
                      >
                        Unsuspend
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
