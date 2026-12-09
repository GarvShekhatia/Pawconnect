import { Bell, CheckCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api/client.js';
import { getRealtimeSocket } from '../api/socket.js';

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const load = useCallback(async () => {
    try {
      const data = await fetchNotifications({ limit: 8 });
      setItems(data.items || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Ignore transient polling errors
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      void load();
    }, 15000);

    const socket = getRealtimeSocket();
    function onRealtimeNotification(notif) {
      if (!notif?.id) return;
      setItems((prev) => (prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev].slice(0, 8)));
      setUnreadCount((c) => c + 1);
    }
    function onRealtimeSync(syncPayload) {
      if (syncPayload?.markAll) {
        setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
        return;
      }
      if (Array.isArray(syncPayload?.markedIds) && syncPayload.markedIds.length > 0) {
        const markedSet = new Set(syncPayload.markedIds);
        setItems((prev) =>
          prev.map((n) => (markedSet.has(n.id) ? { ...n, isRead: true } : n))
        );
      }
      if (typeof syncPayload?.unreadCount === 'number') {
        setUnreadCount(syncPayload.unreadCount);
      } else {
        void load();
      }
    }
    function onWindowRefresh() {
      void load();
    }

    socket?.on('notification:new', onRealtimeNotification);
    socket?.on('notification:sync', onRealtimeSync);
    if (typeof window !== 'undefined') {
      window.addEventListener('pawconnect:notifications-refresh', onWindowRefresh);
    }

    return () => {
      clearInterval(timer);
      socket?.off('notification:new', onRealtimeNotification);
      socket?.off('notification:sync', onRealtimeSync);
      if (typeof window !== 'undefined') {
        window.removeEventListener('pawconnect:notifications-refresh', onWindowRefresh);
      }
    };
  }, [load]);

  async function handleRead(id) {
    try {
      await markNotificationRead(id);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {}
  }

  async function handleReadAll() {
    try {
      await markAllNotificationsRead();
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {}
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Notifications"
        onClick={() => setOpen((o) => !o)}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-700 hover:bg-warm-cream"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-soft-orange px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 rounded-2xl border border-stone-200 bg-white p-3 shadow-xl">
          <div className="flex items-center justify-between border-b border-stone-100 pb-2">
            <span className="text-xs font-bold uppercase tracking-wide text-charcoal">
              Notifications ({unreadCount})
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleReadAll}
                className="inline-flex items-center gap-1 text-xs font-semibold text-forest-green hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">
            {items.length === 0 ? (
              <p className="py-4 text-center text-xs text-stone-500">No notifications yet.</p>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  onClick={() => !n.isRead && handleRead(n.id)}
                  className={`cursor-pointer rounded-xl p-2.5 text-xs transition ${
                    n.isRead ? 'bg-off-white text-stone-600' : 'bg-warm-cream/80 text-charcoal'
                  }`}
                >
                  <p className="font-semibold">{n.title}</p>
                  <p className="mt-0.5">{n.message}</p>
                </div>
              ))
            )}
          </div>

          <Link
            to="/dashboard?tab=notifications"
            onClick={() => setOpen(false)}
            className="mt-2 block border-t border-stone-100 pt-2 text-center text-xs font-semibold text-forest-green hover:underline"
          >
            View all in Dashboard →
          </Link>
        </div>
      )}
    </div>
  );
}
