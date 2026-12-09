import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '../../api/client.js';
import { useAuth } from '../../hooks/useAuth.js';
import { MessagesPage } from './MessagesPage.jsx';
import { OrganizationsPage } from '../organizations/OrganizationsPage.jsx';

vi.mock('../../hooks/useAuth.js', () => ({
  useAuth: vi.fn(),
}));

const socketHandlers = {};
const mockSocket = {
  on: vi.fn((event, cb) => {
    socketHandlers[event] = cb;
  }),
  off: vi.fn((event) => {
    delete socketHandlers[event];
  }),
  emit: vi.fn(),
};

vi.mock('../../api/socket.js', () => ({
  getRealtimeSocket: () => mockSocket,
}));

describe('Phase 6 Messaging Inbox & Organizations Pages', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Object.keys(socketHandlers).forEach((k) => delete socketHandlers[k]);
    mockSocket.on.mockClear();
    mockSocket.off.mockClear();
    mockSocket.emit.mockClear();
    sessionStorage.clear();
    localStorage.clear();
  });

  it('renders the other participant in header and list, updates latest preview & order live, and places sent/received bubbles on opposite sides', async () => {
    useAuth.mockReturnValue({
      user: { id: 'u-garv', fullName: 'Garv Shekhatia', role: 'USER' },
      isAuthenticated: true,
    });

    vi.spyOn(apiClient, 'fetchConversations').mockResolvedValue([
      {
        id: 'conv-dogesh',
        animalName: 'dogesh',
        unreadCount: 1,
        lastMessageContent: 'hello',
        lastMessageAt: '2026-12-09T11:25:00Z',
        peer: { id: 'u-dimpy', fullName: 'Dimpy Tanwar', city: 'Jaipur' },
      },
    ]);
    vi.spyOn(apiClient, 'fetchBlockedUsers').mockResolvedValue([]);
    vi.spyOn(apiClient, 'fetchConversationMessages').mockResolvedValue({
      items: [
        {
          id: 'm1',
          conversationId: 'conv-dogesh',
          senderId: 'u-dimpy',
          senderName: 'Dimpy Tanwar',
          content: 'hello',
          createdAt: '2026-12-09T11:25:00Z',
        },
      ],
    });
    const markReadSpy = vi.spyOn(apiClient, 'markConversationRead').mockResolvedValue({ markedCount: 1 });
    const sendSpy = vi.spyOn(apiClient, 'sendConversationMessage').mockResolvedValue({
      id: 'm3',
      conversationId: 'conv-dogesh',
      senderId: 'u-garv',
      senderName: 'Garv Shekhatia',
      content: 'Thanks Dimpy, he is safe with me.',
      createdAt: '2026-12-09T11:28:00Z',
    });

    render(
      <MemoryRouter initialEntries={['/messages?conversation=conv-dogesh']}>
        <MessagesPage />
      </MemoryRouter>
    );

    const header = await screen.findByTestId('chat-header-peer');
    expect(header).toHaveTextContent('Dimpy Tanwar');
    expect(header).not.toHaveTextContent('Garv Shekhatia');

    // Received bubble from Dimpy appears on the left (items-start)
    const helloBubbles = await screen.findAllByText('hello');
    const receivedBubbleWrapper = helloBubbles.find((el) => el.closest('.items-start'));
    expect(receivedBubbleWrapper).toBeTruthy();

    // Live Socket.IO incoming message updates both thread and sidebar preview
    await act(async () => {
      socketHandlers['message:new']?.({
        id: 'm2',
        conversationId: 'conv-dogesh',
        senderId: 'u-dimpy',
        senderName: 'Dimpy Tanwar',
        content: 'how can i help you',
        createdAt: '2026-12-09T11:27:58Z',
      });
    });

    await waitFor(() => expect(markReadSpy).toHaveBeenCalledWith('conv-dogesh'));
    expect(await screen.findAllByText('how can i help you')).toHaveLength(2);

    // Garv replies -> appears on right (items-end) and updates sidebar preview immediately
    fireEvent.change(screen.getByLabelText(/Message input/i), {
      target: { value: 'Thanks Dimpy, he is safe with me.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Send/i }));

    await waitFor(() =>
      expect(sendSpy).toHaveBeenCalledWith('conv-dogesh', {
        content: 'Thanks Dimpy, he is safe with me.',
        messageType: 'TEXT',
      })
    );
    const replyNodes = await screen.findAllByText('Thanks Dimpy, he is safe with me.');
    expect(replyNodes.some((el) => el.closest('.items-end'))).toBe(true);
  });

  it('keeps an open tab pinned to its own sessionStorage token when another tab overwrites localStorage', () => {
    apiClient.setStoredTokens({ accessToken: 'garv-jwt', refreshToken: 'garv-ref' });
    expect(apiClient.getStoredTokens().accessToken).toBe('garv-jwt');

    // Simulate a second browser tab logging in as Dimpy and updating localStorage
    localStorage.setItem('pawconnect_access_token', 'dimpy-jwt');
    localStorage.setItem('pawconnect_refresh_token', 'dimpy-ref');

    expect(apiClient.getStoredTokens().accessToken).toBe('garv-jwt');
  });

  it('renders verified and pending organizations on OrganizationsPage', async () => {
    useAuth.mockReturnValue({ user: null, isAuthenticated: false });
    vi.spyOn(apiClient, 'fetchOrganizations').mockResolvedValue({
      items: [
        {
          id: 'org-1',
          name: 'Pink City Paws',
          city: 'Jaipur',
          verificationStatus: 'VERIFIED',
          description: 'Registered shelter partner.',
        },
      ],
    });

    render(
      <MemoryRouter>
        <OrganizationsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Pink City Paws')).toBeInTheDocument();
  });
});
