import { Ban, Flag, MessageSquare, Send, ShieldAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  blockUser,
  extractApiError,
  fetchBlockedUsers,
  fetchConversationMessages,
  fetchConversations,
  markConversationRead,
  reportUser,
  sendConversationMessage,
  unblockUser,
} from '../../api/client.js';
import { getRealtimeSocket } from '../../api/socket.js';
import { useAuth } from '../../hooks/useAuth.js';

function getConversationActivityMs(conv) {
  const ts = conv?.lastMessageAt || conv?.updatedAt || conv?.createdAt;
  return ts ? new Date(ts).getTime() : 0;
}

function sortConversationsByRecent(list) {
  return [...list].sort((a, b) => getConversationActivityMs(b) - getConversationActivityMs(a));
}

function getOtherPeer(conv, currentUserId) {
  if (conv?.peer && (!currentUserId || conv.peer.id !== currentUserId)) {
    return conv.peer;
  }
  const fallback = Array.isArray(conv?.participants)
    ? conv.participants.find((p) => p.id !== currentUserId)
    : null;
  return fallback || conv?.peer || { id: null, fullName: 'Community Member', city: null };
}

function notifyBellRefresh(conversationId = null) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('pawconnect:notifications-refresh', { detail: { conversationId } })
    );
  }
}

export function MessagesPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('conversation') || '';

  const [conversations, setConversations] = useState([]);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const seenMessageIdsRef = useRef(new Set());
  const conversationsRef = useRef([]);
  conversationsRef.current = conversations;

  const loadSidebar = useCallback(async () => {
    try {
      const [convList, blockedList] = await Promise.all([
        fetchConversations(),
        fetchBlockedUsers(),
      ]);
      const sorted = sortConversationsByRecent(convList || []);
      setConversations(sorted);
      setBlockedUsers(blockedList || []);
      if (!selectedId && sorted.length > 0) {
        setSearchParams({ conversation: sorted[0].id }, { replace: true });
      }
    } catch (err) {
      setError(extractApiError(err, 'Failed to load conversations'));
    } finally {
      setLoading(false);
    }
  }, [selectedId, setSearchParams]);

  const loadMessages = useCallback(async () => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    try {
      const res = await fetchConversationMessages(selectedId);
      const items = res.items || [];
      items.forEach((m) => seenMessageIdsRef.current.add(m.id));
      setMessages(items);
      setConversations((prev) =>
        prev.map((c) => (c.id === selectedId ? { ...c, unreadCount: 0 } : c))
      );
      notifyBellRefresh(selectedId);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load conversation messages'));
    }
  }, [selectedId]);

  useEffect(() => {
    void loadSidebar();
  }, [loadSidebar]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    const socket = getRealtimeSocket();
    if (!socket) return undefined;

    function joinSelected() {
      if (selectedId) {
        socket.emit('conversation:join', { conversationId: selectedId });
      }
    }

    joinSelected();

    function onNewMessage(msg) {
      if (!msg?.id) return;
      const alreadySeen = seenMessageIdsRef.current.has(msg.id);
      seenMessageIdsRef.current.add(msg.id);

      const isForSelected = msg.conversationId === selectedId;
      const isFromSelf = Boolean(user?.id && msg.senderId === user.id);

      if (isForSelected) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        if (!isFromSelf) {
          void markConversationRead(selectedId)
            .then(() => notifyBellRefresh(selectedId))
            .catch(() => {});
        }
      }

      const foundInList = conversationsRef.current.some((c) => c.id === msg.conversationId);
      setConversations((prev) => {
        const next = prev.map((c) => {
          if (c.id !== msg.conversationId) return c;
          return {
            ...c,
            lastMessageContent: msg.content || 'Sent an image attachment',
            lastMessageType: msg.messageType || 'TEXT',
            lastMessageAt: msg.createdAt,
            unreadCount: isForSelected
              ? 0
              : alreadySeen || isFromSelf
              ? c.unreadCount
              : Number(c.unreadCount || 0) + 1,
          };
        });
        return sortConversationsByRecent(next);
      });

      if (!foundInList) {
        void loadSidebar();
      }
    }

    socket.on('connect', joinSelected);
    socket.on('message:new', onNewMessage);
    return () => {
      socket.off('connect', joinSelected);
      socket.off('message:new', onNewMessage);
    };
  }, [selectedId, user?.id, loadSidebar]);

  const activeConv = conversations.find((c) => c.id === selectedId) || null;
  const activePeer = activeConv ? getOtherPeer(activeConv, user?.id) : null;

  async function handleSend(e) {
    e.preventDefault();
    const content = draft.trim();
    if (!content || !selectedId) return;
    setSending(true);
    setError('');
    try {
      const msg = await sendConversationMessage(selectedId, { content, messageType: 'TEXT' });
      seenMessageIdsRef.current.add(msg.id);
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      setConversations((prev) =>
        sortConversationsByRecent(
          prev.map((c) =>
            c.id === selectedId
              ? {
                  ...c,
                  lastMessageContent: msg.content || 'Sent an image attachment',
                  lastMessageType: msg.messageType || 'TEXT',
                  lastMessageAt: msg.createdAt,
                  unreadCount: 0,
                }
              : c
          )
        )
      );
      setDraft('');
    } catch (err) {
      setError(extractApiError(err, 'Failed to send message'));
    } finally {
      setSending(false);
    }
  }

  async function handleBlockPeer() {
    if (!activePeer?.id) return;
    setError('');
    try {
      await blockUser(activePeer.id, 'Blocked from conversation');
      setFeedback(`${activePeer.fullName} blocked. Messaging disabled.`);
      await loadSidebar();
    } catch (err) {
      setError(extractApiError(err, 'Could not block user'));
    }
  }

  async function handleUnblock(userId) {
    setError('');
    try {
      await unblockUser(userId);
      setFeedback('User unblocked.');
      await loadSidebar();
    } catch (err) {
      setError(extractApiError(err, 'Could not unblock user'));
    }
  }

  async function handleReportPeer() {
    if (!activePeer?.id) return;
    setError('');
    try {
      await reportUser(activePeer.id, {
        reason: 'Inappropriate or abusive chat behavior',
      });
      setFeedback('User reported to administrators for review.');
    } catch (err) {
      setError(extractApiError(err, 'Could not submit report'));
    }
  }

  if (loading) {
    return <div className="p-10 text-center text-sm text-stone-600">Loading inbox...</div>;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-4 flex items-center gap-2">
        <MessageSquare className="h-6 w-6 text-forest-green" />
        <h1 className="text-2xl font-bold text-charcoal">Messages</h1>
      </div>

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}
      {feedback && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {feedback}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Sidebar: Conversations + Blocked */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-wide text-stone-500">
              Conversations
            </h2>
            {conversations.length === 0 ? (
              <p className="mt-3 text-xs text-stone-500">
                No conversations yet. Click &ldquo;Message Poster&rdquo; on an animal listing to start chatting.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {conversations.map((conv) => {
                  const convPeer = getOtherPeer(conv, user?.id);
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => setSearchParams({ conversation: conv.id })}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        conv.id === selectedId
                          ? 'border-forest-green bg-forest-green/5'
                          : 'border-stone-200 hover:bg-warm-cream'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-charcoal">{convPeer.fullName}</span>
                        {conv.unreadCount > 0 && (
                          <span className="rounded-full bg-soft-orange px-2 py-0.5 text-[10px] font-bold text-white">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                      {conv.animalName && (
                        <p className="text-[11px] font-medium text-forest-green">
                          Re: {conv.animalName}
                        </p>
                      )}
                      <p className="mt-1 truncate text-xs text-stone-500">
                        {conv.lastMessageContent || 'Start the conversation'}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {blockedUsers.length > 0 && (
            <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
              <h2 className="text-xs font-bold uppercase tracking-wide text-stone-500">
                Blocked Users ({blockedUsers.length})
              </h2>
              <div className="mt-2 space-y-2">
                {blockedUsers.map((b) => (
                  <div key={b.blockedId} className="flex items-center justify-between text-xs">
                    <span>{b.fullName}</span>
                    <button
                      type="button"
                      onClick={() => handleUnblock(b.blockedId)}
                      className="font-semibold text-forest-green hover:underline"
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Active Conversation */}
        <div className="flex min-h-[26rem] flex-col rounded-2xl border border-stone-200 bg-white p-5 shadow-sm lg:col-span-2">
          {!activeConv ? (
            <div className="flex flex-1 items-center justify-center text-sm text-stone-500">
              Select a conversation to view messages.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
                <div>
                  <h2 data-testid="chat-header-peer" className="font-bold text-charcoal">
                    {activePeer?.fullName}
                  </h2>
                  <p className="text-xs text-stone-500">
                    {activePeer?.city || 'Community Member'}
                    {activeConv.animalName ? ` · About ${activeConv.animalName}` : ''}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleBlockPeer}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Block
                  </button>
                  <button
                    type="button"
                    onClick={handleReportPeer}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    Report
                  </button>
                </div>
              </div>

              <div className="my-4 flex-1 space-y-2.5 overflow-y-auto">
                {messages.length === 0 ? (
                  <p className="text-center text-xs text-stone-400">No messages yet.</p>
                ) : (
                  messages.map((m) => {
                    const isSelf = m.senderId === user?.id;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-md rounded-2xl px-4 py-2 text-sm ${
                            isSelf
                              ? 'bg-forest-green text-white'
                              : 'bg-warm-cream text-charcoal'
                          }`}
                        >
                          <p>{m.content}</p>
                        </div>
                        <span className="mt-0.5 text-[10px] text-stone-400">
                          {new Date(m.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              <form onSubmit={handleSend} className="flex gap-2 border-t border-stone-100 pt-3">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message..."
                  aria-label="Message input"
                  className="flex-1 rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-forest-green px-4 py-2 text-sm font-semibold text-white hover:bg-forest-green-dark disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  Send
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
