import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '../api/client.js';
import { useAuth } from '../hooks/useAuth.js';
import { MedicalRecordsSection } from './MedicalRecordsSection.jsx';

vi.mock('../hooks/useAuth.js', () => ({
  useAuth: vi.fn(),
}));

describe('Phase 5d MedicalRecordsSection', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('distinguishes Vet Verified vs User Entered records and allows adding a record', async () => {
    useAuth.mockReturnValue({
      user: { id: 'owner-1', fullName: 'Owner', role: 'USER' },
      isAuthenticated: true,
    });

    vi.spyOn(apiClient, 'fetchAnimalMedicalRecords').mockResolvedValue({
      items: [
        {
          id: 'mr-1',
          recordType: 'VACCINATION',
          title: 'DHPPi Vaccine',
          description: 'Administered at Jaipur Pet Clinic.',
          treatmentDate: '2026-12-01',
          addedByName: 'Clinic Staff',
          verificationStatus: 'VET_VERIFIED',
          vetClinicName: 'Jaipur Pet Clinic',
        },
        {
          id: 'mr-2',
          recordType: 'DEWORMING',
          title: 'Home Deworming Dose',
          description: 'Oral tablet given.',
          treatmentDate: '2026-12-03',
          addedByName: 'Owner',
          verificationStatus: 'USER_ENTERED',
        },
      ],
    });
    const addSpy = vi.spyOn(apiClient, 'addAnimalMedicalRecord').mockResolvedValue({
      id: 'mr-3',
      verificationStatus: 'USER_ENTERED',
    });

    render(<MedicalRecordsSection animal={{ id: 'an-1', createdBy: 'owner-1' }} />);

    expect(await screen.findByText('Vet Verified')).toBeInTheDocument();
    expect(screen.getByText('User Entered')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Add Health Record/i }));
    fireEvent.change(screen.getByLabelText(/Record Title/i), {
      target: { value: 'Rabies Booster' },
    });
    fireEvent.change(screen.getByLabelText(/Clinical \/ Care Notes/i), {
      target: { value: 'Annual rabies booster administered safely.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Medical Record/i }));

    await waitFor(() => expect(addSpy).toHaveBeenCalledTimes(1));
  });
});
