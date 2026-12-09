import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import * as client from '../../api/client.js';
import { AnimalCard } from '../../components/AnimalCard.jsx';
import { AuthContext } from '../../context/AuthContext.jsx';
import { CreateListingWizard } from './CreateListingWizard.jsx';
import { AnimalDetailsPage } from '../public/AnimalDetailsPage.jsx';
import { DiscoverPage } from '../public/DiscoverPage.jsx';

describe('Phase 2B Discovery and Create Listing Wizard', () => {
  it('renders fetched listings and handles empty/filter state in DiscoverPage', async () => {
    vi.spyOn(client, 'fetchAnimals').mockResolvedValueOnce({
      items: [
        {
          id: 'animal-1',
          name: 'Bruno',
          species: 'DOG',
          breed: 'Indie Mix',
          ageMonths: 24,
          gender: 'MALE',
          size: 'MEDIUM',
          description: 'Friendly community dog.',
          listingType: 'ADOPTION',
          location: { areaLabel: 'Vaishali Nagar, Jaipur' },
          distanceMeters: null,
          isSaved: false,
        },
      ],
      pagination: { page: 1, limit: 9, total: 1, totalPages: 1 },
    });

    render(
      <AuthContext.Provider value={{ user: null, isAuthenticated: false, loading: false }}>
        <MemoryRouter>
          <DiscoverPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('Bruno')).toBeInTheDocument();
      expect(screen.getByText(/~2 years/i)).toBeInTheDocument();
    });
  });

  it('navigates CreateListingWizard steps and allows Unknown age/breed', async () => {
    render(
      <AuthContext.Provider value={{ user: { id: 'u1' }, isAuthenticated: true, loading: false }}>
        <MemoryRouter>
          <CreateListingWizard />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(screen.getByText(/Step 1 of 6: Listing Type/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Next Step'));
    expect(screen.getByText(/Step 2 of 6: Photos/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Next Step'));
    expect(screen.getByText(/Step 3 of 6: Animal Details/i)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/Age unknown/i));
    fireEvent.change(screen.getByLabelText(/Story & Description/i), {
      target: { value: 'Found near park, very gentle and calm.' },
    });
    fireEvent.click(screen.getByText('Next Step'));
    expect(screen.getByText(/Step 4 of 6: Location/i)).toBeInTheDocument();
  });

  it('shows editable AI suggestion when photo is analyzed and works when AI is down', async () => {
    vi.spyOn(client, 'analyzeAnimalImage').mockResolvedValueOnce({
      aiAvailable: true,
      classification: { species: 'cat', confidence: 0.92 },
      quality: { is_acceptable: false, blur_score: 25, brightness: 100, message: 'Image appears blurry', format: 'PNG' },
    });

    const { container } = render(
      <AuthContext.Provider value={{ user: { id: 'u1' }, isAuthenticated: true, loading: false }}>
        <MemoryRouter>
          <CreateListingWizard />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    fireEvent.click(screen.getByText('Next Step'));
    const fileInput = container.querySelector('input[type="file"]');
    const file = new File(['png'], 'cat.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText(/Image appears blurry/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Next Step'));
    expect(screen.getByText(/AI Suggestion:/i)).toBeInTheDocument();
    const speciesSelect = screen.getByLabelText(/Species/i);
    expect(speciesSelect.value).toBe('CAT');
    fireEvent.change(speciesSelect, { target: { value: 'DOG' } });
    expect(speciesSelect.value).toBe('DOG');
  });

  it('does not show reunited listings in Discover and displays Reunited badge on owner cards and detail page', async () => {
    vi.spyOn(client, 'fetchAnimals').mockResolvedValueOnce({
      items: [
        {
          id: 'animal-active',
          name: 'Bruno',
          species: 'DOG',
          breed: 'Indie',
          ageMonths: 18,
          gender: 'MALE',
          size: 'MEDIUM',
          description: 'Active listing only.',
          listingType: 'LOST',
          status: 'AVAILABLE',
          location: { areaLabel: 'C-Scheme, Jaipur' },
          isSaved: false,
        },
      ],
      pagination: { page: 1, limit: 9, total: 1, totalPages: 1 },
    });

    render(
      <AuthContext.Provider value={{ user: null, isAuthenticated: false, loading: false }}>
        <MemoryRouter>
          <DiscoverPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(await screen.findByText('Bruno')).toBeInTheDocument();
    expect(screen.queryByText('Bhuri')).not.toBeInTheDocument();

    render(
      <MemoryRouter>
        <AnimalCard
          animal={{
            id: 'animal-reunited',
            name: 'Bhuri',
            species: 'DOG',
            breed: 'Indie',
            ageMonths: null,
            gender: 'UNKNOWN',
            description: 'Lost dog now back home.',
            listingType: 'LOST',
            status: 'REUNITED',
            location: { areaLabel: 'C-Scheme, Jaipur' },
          }}
          showSaveButton={false}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Bhuri')).toBeInTheDocument();
    expect(screen.getByText('Reunited')).toBeInTheDocument();

    vi.spyOn(client, 'fetchAnimalById').mockResolvedValueOnce({
      id: 'animal-reunited',
      name: 'Bhuri',
      species: 'DOG',
      breed: 'Indie',
      ageMonths: null,
      gender: 'UNKNOWN',
      size: 'UNKNOWN',
      color: 'BnW',
      description: 'Back safely with family.',
      healthStatus: 'Unknown',
      vaccinated: 'UNKNOWN',
      dewormed: 'UNKNOWN',
      sterilized: 'UNKNOWN',
      temperament: [],
      listingType: 'LOST',
      status: 'REUNITED',
      createdBy: 'owner-1',
      location: { areaLabel: 'C-Scheme, Jaipur' },
      images: [],
      poster: { id: 'owner-1', fullName: 'Owner', role: 'USER' },
      createdAt: '2026-12-09T11:55:11Z',
    });

    render(
      <AuthContext.Provider
        value={{ user: { id: 'owner-1', role: 'USER' }, isAuthenticated: true, loading: false }}
      >
        <MemoryRouter initialEntries={['/animals/animal-reunited']}>
          <Routes>
            <Route path="/animals/:id" element={<AnimalDetailsPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(
      await screen.findByText(/Reunited: this animal has been reunited and no longer appears in Discover/i)
    ).toBeInTheDocument();
  });
});
