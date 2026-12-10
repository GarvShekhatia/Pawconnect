import axios from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient, clearStoredTokens, getStoredTokens, setStoredTokens } from './client.js';

describe('API client 401 token refresh interceptor', () => {
  beforeEach(() => {
    clearStoredTokens();
    vi.restoreAllMocks();
  });

  it('refreshes expired access token once on 401 and retries the original request', async () => {
    setStoredTokens({ accessToken: 'old-access-token', refreshToken: 'valid-refresh-token' });

    const refreshSpy = vi.spyOn(axios, 'post').mockResolvedValueOnce({
      data: {
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
      },
    });

    let callCount = 0;
    const origAdapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = async (config) => {
      callCount += 1;
      if (callCount === 1) {
        const err = new axios.AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, {
          status: 401,
          data: { message: 'Access token expired' },
          headers: {},
          config,
          statusText: 'Unauthorized',
        });
        throw err;
      }
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: { profile: { verificationStatus: 'NOT_APPLIED' }, seenAuth: config.headers.Authorization },
      };
    };

    try {
      const res = await apiClient.get('/volunteers/me');
      expect(res.status).toBe(200);
      expect(res.data.seenAuth).toBe('Bearer new-access-token');
      expect(refreshSpy).toHaveBeenCalledTimes(1);
      expect(getStoredTokens()).toEqual({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
      });
    } finally {
      apiClient.defaults.adapter = origAdapter;
    }
  });
});
