import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '../../api/client.js';
import { useAuth } from '../../hooks/useAuth.js';
import { RescueDetailPage } from '../rescue/RescueDetailPage.jsx';
import { VolunteerPortalPage } from './VolunteerPortalPage.jsx';

vi.mock('../../hooks/useAuth.js', () => ({
  useAuth: vi.fn(),
}));

describe('Phase 5a Volunteer Portal & Rescue Coordination', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('submits a volunteer application when not yet applied', async () => {
    useAuth.mockReturnValue({
      user: { id: 'u1', fullName: 'Volunteer Candidate', role: 'USER' },
      isAuthenticated: true,
    });

    vi.spyOn(apiClient, 'fetchMyVolunteerProfile').mockResolvedValue({
      profile: null,
      assignments: [],
    });
    const applySpy = vi.spyOn(apiClient, 'applyVolunteer').mockResolvedValue({
      userId: 'u1',
      verificationStatus: 'PENDING',
      isAvailable: false,
      serviceRadiusKm: 10,
      bio: 'Animal lover helping street rescues in Jaipur.',
      experience: 'Handled rescued puppies safely.',
    });

    render(
      <MemoryRouter>
        <VolunteerPortalPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Status: NOT APPLIED/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Motivation & Bio/i), {
      target: { value: 'Animal lover helping street rescues in Jaipur.' },
    });
    fireEvent.change(screen.getByLabelText(/Animal Handling Experience/i), {
      target: { value: 'Handled rescued puppies safely.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Submit Application/i }));

    await waitFor(() => expect(applySpy).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Volunteer profile saved/i)).toBeInTheDocument();
  });

  it('lets a verified volunteer accept an open rescue on RescueDetailPage', async () => {
    useAuth.mockReturnValue({
      user: { id: 'vol-1', fullName: 'Verified Rescuer', role: 'USER' },
      isAuthenticated: true,
    });

    vi.spyOn(apiClient, 'fetchRescueById').mockResolvedValue({
      id: 'res-1',
      reporterId: 'rep-1',
      species: 'DOG',
      animalCount: 1,
      emergencyType: 'INJURY',
      description: 'Dog needing rescue near Statue Circle.',
      urgency: 'HIGH',
      status: 'OPEN',
      location: { latitude: 26.91, longitude: 75.79, areaLabel: 'C-Scheme, Jaipur' },
      updates: [],
      createdAt: '2026-12-08T12:00:00Z',
    });
    vi.spyOn(apiClient, 'fetchMyVolunteerProfile').mockResolvedValue({
      profile: { userId: 'vol-1', verificationStatus: 'VERIFIED', isAvailable: true },
      assignments: [],
    });
    const acceptSpy = vi.spyOn(apiClient, 'acceptRescueRequest').mockResolvedValue({
      id: 'res-1',
      reporterId: 'rep-1',
      assignedVolunteerId: 'vol-1',
      assignedVolunteerName: 'Verified Rescuer',
      species: 'DOG',
      animalCount: 1,
      emergencyType: 'INJURY',
      description: 'Dog needing rescue near Statue Circle.',
      urgency: 'HIGH',
      status: 'ACCEPTED',
      location: { latitude: 26.91, longitude: 75.79, areaLabel: 'C-Scheme, Jaipur' },
      exactLocation: { latitude: 26.9124, longitude: 75.7873 },
      updates: [],
      createdAt: '2026-12-08T12:00:00Z',
    });

    render(
      <MemoryRouter initialEntries={['/rescue/res-1']}>
        <Routes>
          <Route path="/rescue/:id" element={<RescueDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    const acceptBtn = await screen.findByRole('button', { name: /Accept Rescue/i });
    fireEvent.click(acceptBtn);

    await waitFor(() => expect(acceptSpy).toHaveBeenCalledWith('res-1', { note: undefined }));
    expect(await screen.findByText(/Start Rescue \(In Progress\)/i)).toBeInTheDocument();
  });
});
