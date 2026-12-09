import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import * as client from '../../api/client.js';
import { AuthContext } from '../../context/AuthContext.jsx';
import { AdminLayout } from '../../layouts/AdminLayout.jsx';
import { AdminDashboardPage } from './AdminDashboardPage.jsx';

describe('Phase 2C Admin UI', () => {
  it('blocks non-admin users from AdminLayout', () => {
    render(
      <AuthContext.Provider value={{ user: { id: 'u1', role: 'USER' }, isAuthenticated: true, loading: false }}>
        <MemoryRouter initialEntries={['/admin']}>
          <Routes>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<div>Secret Admin Counts</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(screen.getByText('Access Restricted')).toBeInTheDocument();
    expect(screen.queryByText('Secret Admin Counts')).not.toBeInTheDocument();
  });

  it('renders admin dashboard counts for ADMIN users', async () => {
    vi.spyOn(client, 'fetchAdminDashboard').mockResolvedValueOnce({
      totalUsers: 12,
      suspendedUsers: 1,
      totalListings: 8,
      activeAdoptionListings: 5,
      activeRescueRequests: 2,
      completedAdoptions: 3,
      openReports: 1,
    });

    render(
      <AuthContext.Provider value={{ user: { id: 'a1', role: 'ADMIN' }, isAuthenticated: true, loading: false }}>
        <MemoryRouter initialEntries={['/admin']}>
          <Routes>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminDashboardPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('Total Users')).toBeInTheDocument();
      expect(screen.getByText('12')).toBeInTheDocument();
      expect(screen.getByText('Open Reports')).toBeInTheDocument();
    });
  });
});
