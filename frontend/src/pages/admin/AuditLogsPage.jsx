import { useEffect, useState } from 'react';
import { extractApiError, fetchAdminAuditLogs } from '../../api/client.js';

export function AuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError('');
      try {
        const data = await fetchAdminAuditLogs();
        setLogs(data.items || []);
      } catch (err) {
        setError(extractApiError(err, 'Failed to load audit logs'));
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  if (loading) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
        Loading audit logs...
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">
        {error}
      </div>
    );
  }

  if (logs.length === 0) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
        No administrative actions recorded yet.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-stone-200 bg-off-white text-xs uppercase text-stone-500">
          <tr>
            <th className="px-4 py-3">Time</th>
            <th className="px-4 py-3">Actor</th>
            <th className="px-4 py-3">Action</th>
            <th className="px-4 py-3">Target</th>
            <th className="px-4 py-3">Details</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {logs.map((log) => (
            <tr key={log.id}>
              <td className="whitespace-nowrap px-4 py-3 text-xs text-stone-600">
                {new Date(log.createdAt).toLocaleString()}
              </td>
              <td className="px-4 py-3 text-xs">
                <p className="font-semibold text-charcoal">{log.actor.fullName}</p>
                <p className="text-stone-500">{log.actor.email}</p>
              </td>
              <td className="px-4 py-3 font-mono text-xs font-semibold text-forest-green">
                {log.action}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-stone-700">
                {log.targetType}: {log.targetId.slice(0, 8)}…
              </td>
              <td className="px-4 py-3 font-mono text-xs text-stone-600">
                {JSON.stringify(log.details)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
