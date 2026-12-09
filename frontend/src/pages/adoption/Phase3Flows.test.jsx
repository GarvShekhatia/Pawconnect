import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import * as client from '../../api/client.js';
import { AuthContext } from '../../context/AuthContext.jsx';
import { AdoptionFormModal } from './AdoptionFormModal.jsx';
import { RescueBoardPage } from '../rescue/RescueBoardPage.jsx';

describe('Phase 3 Adoption Form & Rescue Notice', () => {
  it('renders all 9 adoption application questions inside AdoptionFormModal', () => {
    render(
      <AdoptionFormModal
        animal={{ id: 'a1', name: 'Bruno', species: 'DOG' }}
        onClose={() => {}}
        onSuccess={() => {}}
      />
    );

    expect(screen.getByText(/Why do you want to adopt this animal/i)).toBeInTheDocument();
    expect(screen.getByText(/Have you owned a pet before/i)).toBeInTheDocument();
    expect(screen.getByText(/Do you live in a house or apartment/i)).toBeInTheDocument();
    expect(screen.getByText(/permission .* to keep pets/i)).toBeInTheDocument();
    expect(screen.getByText(/Who will be responsible for the animal/i)).toBeInTheDocument();
    expect(screen.getByText(/currently have other pets/i)).toBeInTheDocument();
    expect(screen.getByText(/How much time can you dedicate daily/i)).toBeInTheDocument();
    expect(screen.getByText(/financially prepared/i)).toBeInTheDocument();
    expect(screen.getByText(/willing to provide necessary veterinary treatment/i)).toBeInTheDocument();
  });

  it('displays the emergency veterinary services notice on RescueBoardPage', async () => {
    vi.spyOn(client, 'fetchRescueRequests').mockResolvedValueOnce({
      items: [],
      pagination: { page: 1, limit: 12, total: 0, totalPages: 1 },
    });

    render(
      <AuthContext.Provider value={{ user: null, isAuthenticated: false, loading: false }}>
        <MemoryRouter>
          <RescueBoardPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    await waitFor(() => {
      expect(
        screen.getByText(/For immediate medical emergencies, contact local emergency veterinary services/i)
      ).toBeInTheDocument();
    });
  });
});
