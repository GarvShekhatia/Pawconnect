import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SystemStatusPage } from './SystemStatusPage.jsx';
import * as client from '../api/client.js';

describe('SystemStatusPage', () => {
  it('renders backend, database, storage, and AI statuses from the backend', async () => {
    vi.spyOn(client, 'fetchSystemHealth').mockResolvedValueOnce({
      status: 'UP',
      timestamp: '2026-01-01T00:00:00Z',
      backend: { status: 'UP', detail: 'Node.js Express API running', metadata: { nodeVersion: 'v24.18.0' } },
      database: { status: 'UP', detail: 'PostgreSQL + PostGIS connected', metadata: { postgisVersion: '3.4' } },
      storage: { status: 'UP', detail: 'MinIO bucket reachable', metadata: { bucket: 'pawconnect-media' } },
      aiService: { status: 'UP', detail: 'FastAPI AI service reachable', metadata: {} },
    });

    render(<SystemStatusPage />);

    await waitFor(() => {
      expect(screen.getByText('Express Backend')).toBeInTheDocument();
      expect(screen.getByText('PostgreSQL + PostGIS')).toBeInTheDocument();
      expect(screen.getByText('MinIO Object Storage')).toBeInTheDocument();
      expect(screen.getByText('FastAPI AI Service')).toBeInTheDocument();
    });
  });

  it('renders an alert when the backend cannot be reached', async () => {
    vi.spyOn(client, 'fetchSystemHealth').mockRejectedValueOnce(new Error('Network Error'));

    render(<SystemStatusPage />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Backend Connection Error');
      expect(screen.getByRole('alert')).toHaveTextContent('Network Error');
    });
  });
});
