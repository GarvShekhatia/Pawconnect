import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '../../api/client.js';
import { CreateListingWizard } from './CreateListingWizard.jsx';

vi.mock('../../components/LocationPicker.jsx', () => ({
  LocationPicker: () => <div data-testid="mock-location-picker" />,
}));

describe('Phase 7 Duplicate Warning UI in CreateListingWizard', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('displays possible duplicate alert on Step 6 and allows user to continue or inspect', async () => {
    const dupSpy = vi.spyOn(apiClient, 'checkDuplicateListings').mockResolvedValue({
      aiAvailable: true,
      warning: 'This animal may already have been reported nearby.',
      potentialDuplicates: [
        {
          animalId: 'dup-1',
          name: 'Brownie',
          species: 'DOG',
          areaLabel: 'Central Park, Jaipur',
          similarityScore: 0.91,
          reasons: ['Visual similarity score: 94%', 'Reported within 0.3 km'],
          createdBy: 'owner-2',
        },
      ],
    });

    render(
      <MemoryRouter>
        <CreateListingWizard />
      </MemoryRouter>
    );

    // Step 1 -> 2 -> 3
    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }));
    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }));

    fireEvent.change(screen.getByLabelText(/Name \(optional/i), {
      target: { value: 'Brownie' },
    });
    fireEvent.change(screen.getByLabelText(/Description/i), {
      target: { value: 'Friendly brown dog seen near Central Park Jaipur gate.' },
    });
    // Step 3 -> 4 -> 5 -> 6
    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }));
    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }));
    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }));

    await waitFor(() => expect(dupSpy).toHaveBeenCalledTimes(1));
    expect(dupSpy.mock.calls[0][0].name).toBe('Brownie');
    expect(
      await screen.findByText(/This animal may already have been reported nearby/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/View Possible Duplicate/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Publish Listing/i })).toBeEnabled();
  }, 15000);
});
