import { createContext, useCallback, useEffect, useState } from 'react';
import {
  clearStoredTokens,
  fetchCurrentUser,
  getStoredTokens,
  loginUser,
  logoutUser,
  registerUser,
  setStoredTokens,
} from '../api/client.js';
import { disconnectRealtimeSocket } from '../api/socket.js';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadSession = useCallback(async () => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const currentUser = await fetchCurrentUser();
      setUser(currentUser);
    } catch {
      clearStoredTokens();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const register = useCallback(async (payload) => {
    const data = await registerUser(payload);
    disconnectRealtimeSocket();
    setStoredTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
    setUser(data.user);
    return data.user;
  }, []);

  const login = useCallback(async (payload) => {
    const data = await loginUser(payload);
    disconnectRealtimeSocket();
    setStoredTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    const { refreshToken } = getStoredTokens();
    try {
      await logoutUser(refreshToken);
    } catch {
      // Clear local session even if server token already expired.
    } finally {
      disconnectRealtimeSocket();
      clearStoredTokens();
      setUser(null);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const currentUser = await fetchCurrentUser();
    setUser(currentUser);
    return currentUser;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        register,
        login,
        logout,
        setUser,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
