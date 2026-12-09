import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ProtectedRoute } from '../../components/ProtectedRoute.jsx';
import { RoleGuard } from '../../components/RoleGuard.jsx';
import { AuthContext } from '../../context/AuthContext.jsx';
import { RegisterPage } from './RegisterPage.jsx';

function renderWithAuth(authValue, ui, initialEntries = ['/']) {
  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </AuthContext.Provider>
  );
}

describe('Phase 2A Frontend Route Protection & RBAC', () => {
  it('redirects unauthenticated visitors from ProtectedRoute to /login', () => {
    renderWithAuth(
      { user: null, isAuthenticated: false, loading: false },
      <Routes>
        <Route
          path="/settings/profile"
          element={
            <ProtectedRoute>
              <div>Private Profile</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>Login Screen</div>} />
      </Routes>,
      ['/settings/profile']
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
    expect(screen.queryByText('Private Profile')).not.toBeInTheDocument();
  });

  it('blocks unauthorized roles inside RoleGuard', () => {
    renderWithAuth(
      { user: { id: '1', role: 'USER' }, isAuthenticated: true, loading: false },
      <RoleGuard allowedRoles={['ADMIN']}>
        <div>Admin Secret Panel</div>
      </RoleGuard>
    );

    expect(screen.getByText('Access Restricted')).toBeInTheDocument();
    expect(screen.queryByText('Admin Secret Panel')).not.toBeInTheDocument();
  });

  it('never offers ADMIN as a public registration option', () => {
    renderWithAuth(
      {
        user: null,
        isAuthenticated: false,
        loading: false,
        register: async () => ({}),
      },
      <RegisterPage />
    );

    const roleSelect = screen.getByLabelText('Account type');
    const options = Array.from(roleSelect.querySelectorAll('option')).map((o) => o.value);
    expect(options).toEqual(['USER', 'VOLUNTEER', 'ORGANIZATION']);
    expect(options).not.toContain('ADMIN');
  });
});
