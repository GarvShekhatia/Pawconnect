import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as client from '../api/client.js';
import { AuthContext } from '../context/AuthContext.jsx';
import { AdminLayout } from '../layouts/AdminLayout.jsx';
import { PreferencesPage } from './PreferencesPage.jsx';
import { AdminAnalyticsPage } from './admin/AdminAnalyticsPage.jsx';
import { CreateListingWizard } from './animals/CreateListingWizard.jsx';

describe('Phase 8 Preferences, Recommendations, Suggest-Info & Admin Analytics UI', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads and saves adopter preferences and shows offline fallback badge when AI is offline', async () => {
    vi.spyOn(client, 'fetchAdopterPreferences').mockResolvedValueOnce({
      hasSavedPreferences: true,
      preferences: {
        preferredSpecies: 'DOG',
        preferredSize: 'MEDIUM',
        minAgeMonths: 6,
        maxAgeMonths: 36,
        livingEnvironment: 'HOUSE_WITH_YARD',
        activityLevel: 'MODERATE',
        hasOtherPets: false,
        hasDogs: false,
        hasCats: false,
        hasChildren: false,
        petExperience: 'FIRST_TIME',
        preferredDistanceKm: 25,
        areaLabel: 'C-Scheme, Jaipur',
        latitude: 26.905,
        longitude: 75.806,
      },
    });
    vi.spyOn(client, 'fetchRecommendedAnimals')
      .mockResolvedValueOnce({
        aiAvailable: false,
        hasSavedPreferences: true,
        items: [
          {
            animalId: 'a-1',
            name: 'Sunny',
            species: 'DOG',
            size: 'MEDIUM',
            color: 'Golden / Tan',
            areaLabel: 'Central Park, Jaipur',
            distanceKm: 1.8,
            matchScore: 93,
            reasons: ['Matches preferred species (DOG)', 'Compatible activity level (MODERATE)'],
          },
        ],
      })
      .mockResolvedValueOnce({
        aiAvailable: true,
        hasSavedPreferences: true,
        items: [
          {
            animalId: 'a-1',
            name: 'Sunny',
            species: 'DOG',
            size: 'MEDIUM',
            color: 'Golden / Tan',
            areaLabel: 'Central Park, Jaipur',
            distanceKm: 1.8,
            matchScore: 95,
            reasons: ['Matches preferred species (Dog)'],
          },
        ],
      });
    const saveSpy = vi.spyOn(client, 'saveAdopterPreferences').mockResolvedValueOnce({
      hasSavedPreferences: true,
      preferences: { preferredSpecies: 'DOG' },
    });

    render(
      <MemoryRouter>
        <PreferencesPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('AI Offline · Local Weighted Scoring')).toBeInTheDocument();
    expect(screen.getByText('Sunny')).toBeInTheDocument();
    expect(screen.getByText('93% match')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Save Preferences/i }));

    await waitFor(() => expect(saveSpy).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('AI Scoring Active')).toBeInTheDocument();
    expect(screen.getByText('95% match')).toBeInTheDocument();
  });

  it('renders platform analytics and breakdowns on /admin/analytics for ADMIN', async () => {
    vi.spyOn(client, 'fetchAdminAnalytics').mockResolvedValueOnce({
      summary: {
        totalUsers: 24,
        usersLast30d: 6,
        totalAnimals: 15,
        animalsLast30d: 4,
        totalApplications: 10,
        completedAdoptions: 3,
        totalRescues: 5,
        resolvedRescues: 4,
        totalFosterAssignments: 3,
        activeFosters: 2,
        reunitedLostFound: 2,
        savedAdopterPreferences: 9,
        totalMedicalRecords: 7,
      },
      usersByRole: [{ role: 'USER', count: 20 }],
      listingsBySpecies: [{ species: 'DOG', count: 10 }],
      adoptionsByStatus: [{ status: 'COMPLETED', count: 3 }],
      rescuesByStatus: [{ status: 'RESCUED', count: 4 }],
      lostFoundByStatus: [{ report_type: 'LOST', status: 'REUNITED', count: 2 }],
      embeddingsByModel: [{ embedding_model: 'dinov2-small', embedding_version: 'v1', count: 12 }],
      dailyActivity: [{ date: '2026-12-09', new_listings: 2, adoption_applications: 1 }],
    });

    render(
      <AuthContext.Provider value={{ user: { id: 'adm-1', role: 'ADMIN' }, isAuthenticated: true, loading: false }}>
        <MemoryRouter initialEntries={['/admin/analytics']}>
          <Routes>
            <Route path="/admin" element={<AdminLayout />}>
              <Route path="analytics" element={<AdminAnalyticsPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(await screen.findByText('Platform Analytics')).toBeInTheDocument();
    expect(screen.getByText('Completed Adoptions')).toBeInTheDocument();
    expect(screen.getByText('dinov2-small (v1)')).toBeInTheDocument();
  });

  it('populates editable species and coat colour hints without guessing size on CreateListingWizard', async () => {
    vi.spyOn(client, 'analyzeAnimalImage').mockResolvedValueOnce({
      aiAvailable: true,
      classification: { species: 'dog', confidence: 0.91 },
      quality: { is_acceptable: true, blur_score: 120, brightness: 130, format: 'JPEG', message: 'Image quality is acceptable' },
      suggestions: {
        species_suggestion: { value: 'DOG', confidence: 0.91, editable: true },
        coat_color_suggestion: { value: 'Golden / Tan', confidence: 0.85, editable: true },
        never_guessed_fields: ['age_months', 'vaccinated', 'sterilized', 'medical_condition', 'uncertain_breed'],
      },
    });

    const { container } = render(
      <AuthContext.Provider value={{ user: { id: 'u1', role: 'USER' }, isAuthenticated: true, loading: false }}>
        <MemoryRouter>
          <CreateListingWizard />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    fireEvent.click(screen.getByText('Next Step'));

    const fileInput = container.querySelector('input[type="file"]');
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'buddy.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    expect(await screen.findByText(/Photo Quality: Image quality is acceptable/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Next Step'));
    expect(await screen.findByText(/AI Suggestion:/i)).toBeInTheDocument();
    expect(screen.getByText(/Coat Colour: Golden \/ Tan/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Primary Coat Color/i)).toHaveValue('Golden / Tan');
    expect(screen.getByLabelText(/^Size$/i)).toHaveValue('MEDIUM');
  });
});
