import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as client from '../api/client.js';
import { AuthContext } from '../context/AuthContext.jsx';
import { AnimalCard } from './AnimalCard.jsx';
import { AnimalImage } from './AnimalImage.jsx';
import { AnimalDetailsPage } from '../pages/public/AnimalDetailsPage.jsx';

describe('Reusable AnimalImage Component & Media Delivery', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses Tailwind aspect-ratio + object-cover + lazy loading and rewrites legacy MinIO URLs', () => {
    const { container } = render(
      <AnimalImage
        src="http://localhost:9000/pawconnect-media/animals/03d8b40b-2297-4ec8-8332-0e171c4ac057/dogesh.jpg"
        alt="dogesh"
        aspect="16/10"
      />
    );

    const wrapper = container.firstChild;
    expect(wrapper.className).toContain('aspect-[16/10]');
    expect(wrapper.className).toContain('bg-warm-cream');
    expect(wrapper.className).toContain('rounded-2xl');

    const img = screen.getByRole('img', { name: 'dogesh' });
    expect(img.tagName).toBe('IMG');
    expect(img.getAttribute('src')).toBe(
      'http://localhost:8080/api/v1/media/animals/03d8b40b-2297-4ec8-8332-0e171c4ac057/dogesh.jpg'
    );
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.className).toContain('object-cover');
  });

  it('shows cream paw-print placeholder when src is missing or when onError fires', () => {
    const { rerender } = render(<AnimalImage src={null} alt="Missing photo" aspect="4/3" />);
    expect(screen.getByText('No photo uploaded yet')).toBeInTheDocument();
    expect(screen.queryByRole('img', { hidden: false })?.tagName).not.toBe('IMG');

    rerender(<AnimalImage src="/api/v1/media/animals/u1/broken.jpg" alt="Broken photo" aspect="4/3" />);
    const imgEl = screen.getByAltText('Broken photo');
    expect(imgEl.tagName).toBe('IMG');

    fireEvent.error(imgEl);
    expect(screen.queryByAltText('Broken photo')).not.toBeInTheDocument();
    expect(screen.getByText('No photo uploaded yet')).toBeInTheDocument();
  });

  it('renders dogesh photo inside AnimalCard (4:3) and AnimalDetailsPage (16:10)', async () => {
    const dogesh = {
      id: '03d8b40b-2297-4ec8-8332-0e171c4ac057',
      name: 'dogesh',
      species: 'DOG',
      breed: 'Indie Mix',
      ageMonths: 12,
      gender: 'MALE',
      size: 'MEDIUM',
      color: 'Brown',
      listingType: 'FOUND',
      status: 'AVAILABLE',
      description: 'Found dog near Malviya Nagar Jaipur.',
      healthStatus: 'Healthy',
      vaccinated: 'UNKNOWN',
      dewormed: 'UNKNOWN',
      sterilized: 'UNKNOWN',
      temperament: [],
      activityLevel: 'MODERATE',
      goodWithDogs: 'UNKNOWN',
      goodWithCats: 'UNKNOWN',
      goodWithKids: 'UNKNOWN',
      location: { areaLabel: 'Malviya nagar, jaipur', latitude: 26.85, longitude: 75.81, isApproximate: true },
      primaryImageUrl: '/api/v1/media/animals/03d8b40b-2297-4ec8-8332-0e171c4ac057/54ddf905-e352-4f70-98b4-a56a702afec6.jpg',
      images: [
        {
          id: 'img-1',
          imageUrl: '/api/v1/media/animals/03d8b40b-2297-4ec8-8332-0e171c4ac057/54ddf905-e352-4f70-98b4-a56a702afec6.jpg',
          isPrimary: true,
        },
      ],
      poster: { id: 'u1', fullName: 'Garv', role: 'USER', verificationStatus: 'PENDING' },
    };

    const { unmount } = render(
      <MemoryRouter>
        <AnimalCard animal={dogesh} showSaveButton={false} />
      </MemoryRouter>
    );
    const cardImg = screen.getByAltText('dogesh');
    expect(cardImg.getAttribute('src')).toBe(
      'http://localhost:8080/api/v1/media/animals/03d8b40b-2297-4ec8-8332-0e171c4ac057/54ddf905-e352-4f70-98b4-a56a702afec6.jpg'
    );
    expect(cardImg.parentElement.className).toContain('aspect-[4/3]');
    unmount();

    vi.spyOn(client, 'fetchAnimalById').mockResolvedValueOnce(dogesh);
    vi.spyOn(client, 'fetchAnimalMedicalRecords').mockResolvedValueOnce([]);
    render(
      <AuthContext.Provider value={{ user: null, isAuthenticated: false, loading: false }}>
        <MemoryRouter initialEntries={[`/animals/${dogesh.id}`]}>
          <Routes>
            <Route path="/animals/:id" element={<AnimalDetailsPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    const galleryImg = await screen.findByAltText('dogesh');
    expect(galleryImg.getAttribute('src')).toBe(
      'http://localhost:8080/api/v1/media/animals/03d8b40b-2297-4ec8-8332-0e171c4ac057/54ddf905-e352-4f70-98b4-a56a702afec6.jpg'
    );
    expect(galleryImg.parentElement.className).toContain('aspect-[16/10]');
    expect(galleryImg.getAttribute('loading')).toBe('eager');
  });
});
