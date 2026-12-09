import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '../../api/client.js';
import { useAuth } from '../../hooks/useAuth.js';
import { FosterPortalPage } from './FosterPortalPage.jsx';

vi.mock('../../hooks/useAuth.js', () => ({
  useAuth: vi.fn(),
}));

describe('Phase 5b Foster Portal UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('saves a foster caregiver profile and displays available fosters & requests', async () => {
    useAuth.mockReturnValue({
      user: { id: 'u1', fullName: 'Foster Hero', role: 'USER' },
      isAuthenticated: true,
    });

    vi.spyOn(apiClient, 'fetchMyFosterProfile').mockResolvedValue(null);
    vi.spyOn(apiClient, 'fetchAvailableFosters').mockResolvedValue({ items: [] });
    vi.spyOn(apiClient, 'fetchMyFosterRequests').mockResolvedValue({
      items: [
        {
          id: 'fr-1',
          animalId: 'an-1',
          fosterUserId: 'f2',
          requesterId: 'f2',
          startDate: '2026-12-10',
          status: 'REQUESTED',
          animal: {
            id: 'an-1',
            name: 'Biscuit',
            species: 'CAT',
            breed: 'Indie',
            ownerId: 'u1',
          },
          fosterUser: { id: 'f2', fullName: 'Caregiver Sam' },
          requester: { id: 'f2', fullName: 'Caregiver Sam' },
        },
      ],
    });
    vi.spyOn(apiClient, 'fetchUserListings').mockResolvedValue({ items: [] });

    const upsertSpy = vi.spyOn(apiClient, 'upsertFosterProfile').mockResolvedValue({
      id: 'fp-1',
      userId: 'u1',
      preferredSpecies: 'BOTH',
      availableFrom: '2026-12-01',
      availableSpace: 'Spare room',
      capacity: 1,
      areaLabel: 'C-Scheme, Jaipur',
      status: 'AVAILABLE',
    });

    const updateStatusSpy = vi.spyOn(apiClient, 'updateFosterRequestStatus').mockResolvedValue({
      id: 'fr-1',
      status: 'APPROVED',
    });

    render(
      <MemoryRouter>
        <FosterPortalPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Become a Foster Caregiver/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Available Space/i), {
      target: { value: 'Quiet spare bedroom' },
    });
    fireEvent.change(screen.getByLabelText(/Area Label/i), {
      target: { value: 'C-Scheme, Jaipur' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Foster Profile/i }));

    await waitFor(() => expect(upsertSpy).toHaveBeenCalledTimes(1));

    const approveBtn = await screen.findByRole('button', { name: /^Approve$/i });
    fireEvent.click(approveBtn);

    await waitFor(() =>
      expect(updateStatusSpy).toHaveBeenCalledWith('fr-1', { status: 'APPROVED' })
    );
  });
});
