import { AxiosError } from 'axios';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '../../api/client.js';
import { useAuth } from '../../hooks/useAuth.js';
import { CreateLostFoundPage } from './CreateLostFoundPage.jsx';
import { LostFoundBoardPage } from './LostFoundBoardPage.jsx';
import { LostFoundDetailPage } from './LostFoundDetailPage.jsx';

vi.mock('../../hooks/useAuth.js', () => ({
  useAuth: vi.fn(),
}));

describe('Phase 5c Lost & Found Pages', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders lost & found reports and filters by LOST/FOUND', async () => {
    useAuth.mockReturnValue({ user: null, isAuthenticated: false });
    const fetchSpy = vi.spyOn(apiClient, 'fetchLostFoundReports').mockResolvedValue({
      items: [
        {
          id: 'lf-1',
          reportType: 'LOST',
          name: 'Coco',
          species: 'DOG',
          color: 'White',
          status: 'ACTIVE',
          distinguishingFeatures: 'Red collar and notched left ear',
          location: { areaLabel: 'C-Scheme, Jaipur' },
        },
      ],
    });

    render(
      <MemoryRouter>
        <LostFoundBoardPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Coco · White/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Filter report type/i), {
      target: { value: 'FOUND' },
    });

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith({ reportType: 'FOUND' }));
  });

  it('displays human-review disclaimer on candidate matches and lets reporter mark REUNITED', async () => {
    useAuth.mockReturnValue({
      user: { id: 'rep-1', fullName: 'Owner', role: 'USER' },
      isAuthenticated: true,
    });

    vi.spyOn(apiClient, 'fetchLostFoundById').mockResolvedValue({
      id: 'lf-1',
      reporterId: 'rep-1',
      reportType: 'LOST',
      name: 'Coco',
      species: 'DOG',
      breed: 'Spitz Mix',
      color: 'White',
      status: 'ACTIVE',
      eventTimestamp: '2026-12-08T10:30:00Z',
      distinguishingFeatures: 'Red collar and notched left ear',
      location: { areaLabel: 'C-Scheme, Jaipur' },
    });
    vi.spyOn(apiClient, 'fetchLostFoundMatches').mockResolvedValue({
      disclaimer: 'Candidates are ranked for human review only. PawConnect never auto-reunites animals.',
      items: [
        {
          id: 'lf-2',
          reportType: 'FOUND',
          species: 'DOG',
          color: 'White',
          location: { areaLabel: 'Civil Lines, Jaipur' },
          distanceMeters: 1200,
        },
      ],
    });
    const updateSpy = vi.spyOn(apiClient, 'updateLostFoundStatus').mockResolvedValue({
      id: 'lf-1',
      reporterId: 'rep-1',
      reportType: 'LOST',
      name: 'Coco',
      species: 'DOG',
      breed: 'Spitz Mix',
      color: 'White',
      status: 'REUNITED',
      eventTimestamp: '2026-12-08T10:30:00Z',
      distinguishingFeatures: 'Red collar and notched left ear',
      location: { areaLabel: 'C-Scheme, Jaipur' },
    });

    render(
      <MemoryRouter initialEntries={['/lost-found/lf-1']}>
        <Routes>
          <Route path="/lost-found/:id" element={<LostFoundDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText(/never auto-reunites animals/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Reunited With This/i }));

    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith('lf-1', {
        status: 'REUNITED',
        reunitedWithReportId: 'lf-2',
      })
    );
  });

  it('shows per-field validation errors for short features / future date and converts valid datetime-local + numbers cleanly', async () => {
    useAuth.mockReturnValue({
      user: { id: 'rep-1', fullName: 'Owner', role: 'USER' },
      isAuthenticated: true,
    });

    const createSpy = vi.spyOn(apiClient, 'createLostFoundReport');
    const uploadSpy = vi.spyOn(apiClient, 'uploadLostFoundImages').mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={['/lost-found/new']}>
        <Routes>
          <Route path="/lost-found/new" element={<CreateLostFoundPage />} />
          <Route path="/lost-found/:id" element={<div>Report Created Detail</div>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Coat Color/i), { target: { value: 'BnW' } });
    fireEvent.change(screen.getByLabelText(/Area \/ Neighbourhood Label/i), {
      target: { value: 'cscheme jaipur' },
    });
    fireEvent.change(screen.getByLabelText(/Last Seen Date & Time/i), {
      target: { value: '2099-01-01T10:00' },
    });
    fireEvent.change(screen.getByLabelText(/Distinguishing Features/i), {
      target: { value: 'narangi' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Submit Report/i }));

    expect(createSpy).not.toHaveBeenCalled();
    expect(
      await screen.findByText(/^Last seen \/ found date and time cannot be in the future$/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/^Please describe distinguishing features \(min 10 chars\)$/i)
    ).toBeInTheDocument();

    // Also verifies backend 400 fieldErrors render cleanly beneath fields
    const axios400 = new AxiosError('Request failed with status code 400');
    axios400.response = {
      status: 400,
      data: {
        message: 'Validation failed',
        fieldErrors: { areaLabel: 'Area label rejected by server' },
      },
    };
    createSpy.mockRejectedValueOnce(axios400).mockResolvedValueOnce({ id: 'lf-new' });

    fireEvent.change(screen.getByLabelText(/Last Seen Date & Time/i), {
      target: { value: '2026-12-08T10:00' },
    });
    fireEvent.change(screen.getByLabelText(/Distinguishing Features/i), {
      target: { value: 'White chest patch and red nylon collar' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Submit Report/i }));
    const serverAlerts = await screen.findAllByText(/^Area label rejected by server$/i);
    expect(serverAlerts.some((el) => el.getAttribute('role') === 'alert')).toBe(true);

    // Valid submit without photo sends ISO string & numeric lat/lng
    fireEvent.click(screen.getByRole('button', { name: /Submit Report/i }));
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(2));
    const sentPayload = createSpy.mock.calls[1][0];
    expect(typeof sentPayload.latitude).toBe('number');
    expect(typeof sentPayload.longitude).toBe('number');
    expect(sentPayload.eventTimestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(uploadSpy).not.toHaveBeenCalled();
    expect(await screen.findByText('Report Created Detail')).toBeInTheDocument();
  });
});
