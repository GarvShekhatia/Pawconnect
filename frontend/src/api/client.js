import axios from 'axios';

const ACCESS_TOKEN_KEY = 'pawconnect_access_token';
const REFRESH_TOKEN_KEY = 'pawconnect_refresh_token';

function getSessionStore() {
  return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
}

export function getStoredTokens() {
  const sess = getSessionStore();
  const sessAccess = sess?.getItem(ACCESS_TOKEN_KEY);
  const sessRefresh = sess?.getItem(REFRESH_TOKEN_KEY);
  if (sessAccess) {
    return {
      accessToken: sessAccess,
      refreshToken: sessRefresh || null,
    };
  }

  const localAccess = localStorage.getItem(ACCESS_TOKEN_KEY);
  const localRefresh = localStorage.getItem(REFRESH_TOKEN_KEY);
  if (localAccess && sess) {
    // Pin this tab to its initial session so logging in as another user in a second tab never hijacks this tab.
    sess.setItem(ACCESS_TOKEN_KEY, localAccess);
    if (localRefresh) sess.setItem(REFRESH_TOKEN_KEY, localRefresh);
  }
  return {
    accessToken: localAccess,
    refreshToken: localRefresh,
  };
}

export function setStoredTokens({ accessToken, refreshToken }) {
  const sess = getSessionStore();
  if (accessToken) {
    sess?.setItem(ACCESS_TOKEN_KEY, accessToken);
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  }
  if (refreshToken) {
    sess?.setItem(REFRESH_TOKEN_KEY, refreshToken);
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  }
}

export function clearStoredTokens() {
  const sess = getSessionStore();
  const tabAccess = sess?.getItem(ACCESS_TOKEN_KEY);
  sess?.removeItem(ACCESS_TOKEN_KEY);
  sess?.removeItem(REFRESH_TOKEN_KEY);
  if (!tabAccess || localStorage.getItem(ACCESS_TOKEN_KEY) === tabAccess) {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  }
}

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080/api/v1',
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const { accessToken } = getStoredTokens();
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

let refreshPromise = null;

apiClient.interceptors.response.use(
  (response) => response,
  async (err) => {
    const originalRequest = err.config;
    const status = err.response?.status;
    const reqUrl = String(originalRequest?.url || '');
    const isAuthEndpoint =
      reqUrl.includes('/auth/login') ||
      reqUrl.includes('/auth/register') ||
      reqUrl.includes('/auth/refresh');

    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
      const { refreshToken } = getStoredTokens();
      if (refreshToken) {
        originalRequest._retry = true;
        try {
          if (!refreshPromise) {
            refreshPromise = axios
              .post(
                `${apiClient.defaults.baseURL}/auth/refresh`,
                { refreshToken },
                { timeout: 60000, headers: { 'Content-Type': 'application/json' } }
              )
              .then((res) => {
                setStoredTokens({
                  accessToken: res.data?.accessToken,
                  refreshToken: res.data?.refreshToken,
                });
                return res.data?.accessToken;
              })
              .finally(() => {
                refreshPromise = null;
              });
          }
          const newAccessToken = await refreshPromise;
          if (newAccessToken) {
            originalRequest.headers = originalRequest.headers || {};
            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
            return apiClient(originalRequest);
          }
        } catch {
          clearStoredTokens();
        }
      }
    }
    return Promise.reject(err);
  }
);

export function extractApiFieldErrors(err) {
  if (axios.isAxiosError(err)) {
    const fe = err.response?.data?.fieldErrors;
    if (fe && typeof fe === 'object' && !Array.isArray(fe)) {
      return fe;
    }
  }
  return {};
}

export function extractApiError(err, fallback = 'Something went wrong') {
  if (axios.isAxiosError(err)) {
    const baseMsg = err.response?.data?.message || err.message || fallback;
    const fe = extractApiFieldErrors(err);
    const details = Object.values(fe).filter(Boolean);
    if (details.length > 0 && /^validation failed$/i.test(baseMsg)) {
      return details.join(' · ');
    }
    return baseMsg;
  }
  return err instanceof Error ? err.message : fallback;
}

export async function fetchSystemHealth() {
  const { data } = await apiClient.get('/health');
  return data;
}

// Auth & User Profiles
export async function registerUser(payload) {
  const { data } = await apiClient.post('/auth/register', payload);
  return data;
}

export async function loginUser(payload) {
  const { data } = await apiClient.post('/auth/login', payload);
  return data;
}

export async function logoutUser(refreshToken) {
  const { data } = await apiClient.post('/auth/logout', { refreshToken });
  return data;
}

export async function fetchCurrentUser() {
  const { data } = await apiClient.get('/auth/me');
  return data.user;
}

export async function verifyEmailToken(token) {
  const { data } = await apiClient.post('/auth/verify-email', { token });
  return data;
}

export async function resendVerificationEmail(email) {
  const { data } = await apiClient.post('/auth/resend-verification', { email });
  return data;
}

export async function updateMyProfile(payload) {
  const { data } = await apiClient.put('/users/me', payload);
  return data.user;
}

export async function uploadMyAvatar(file) {
  const formData = new FormData();
  formData.append('avatar', file);
  const { data } = await apiClient.post('/users/me/avatar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.user;
}

// Animals & Discovery
export async function fetchAnimals(params = {}) {
  const { data } = await apiClient.get('/animals', { params });
  return data;
}

export async function fetchNearbyAnimals(params) {
  const { data } = await apiClient.get('/animals/nearby', { params });
  return data;
}

export async function fetchAnimalById(id) {
  const { data } = await apiClient.get(`/animals/${id}`);
  return data.animal;
}

export async function createAnimalListing(payload) {
  const { data } = await apiClient.post('/animals', payload);
  return data.animal;
}

export async function updateAnimalListing(id, payload) {
  const { data } = await apiClient.put(`/animals/${id}`, payload);
  return data.animal;
}

export async function archiveAnimalListing(id) {
  const { data } = await apiClient.delete(`/animals/${id}`);
  return data.animal;
}

export async function updateAnimalStatus(id, status) {
  const { data } = await apiClient.patch(`/animals/${id}/status`, { status });
  return data.animal;
}

export async function uploadAnimalImages(animalId, files) {
  const formData = new FormData();
  for (const file of files) {
    formData.append('images', file);
  }
  const { data } = await apiClient.post(`/animals/${animalId}/images`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.images;
}

export async function analyzeAnimalImage(file) {
  const formData = new FormData();
  formData.append('image', file);
  const { data } = await apiClient.post('/animals/ai/analyze-image', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 10000,
  });
  return data;
}

export async function deleteAnimalImage(animalId, imageId) {
  const { data } = await apiClient.delete(`/animals/${animalId}/images/${imageId}`);
  return data;
}

export async function setPrimaryAnimalImage(animalId, imageId) {
  const { data } = await apiClient.patch(`/animals/${animalId}/images/${imageId}/primary`);
  return data;
}

export async function reportAnimalListing(animalId, payload) {
  const { data } = await apiClient.post(`/animals/${animalId}/report`, payload);
  return data.report;
}

export async function saveAnimal(animalId) {
  const { data } = await apiClient.post(`/users/me/saved-animals/${animalId}`);
  return data;
}

export async function unsaveAnimal(animalId) {
  const { data } = await apiClient.delete(`/users/me/saved-animals/${animalId}`);
  return data;
}

export async function fetchSavedAnimals(params = {}) {
  const { data } = await apiClient.get('/users/me/saved-animals', { params });
  return data;
}

// Admin Moderation
export async function fetchAdminDashboard() {
  const { data } = await apiClient.get('/admin/dashboard');
  return data.counts;
}

export async function fetchAdminUsers(params = {}) {
  const { data } = await apiClient.get('/admin/users', { params });
  return data;
}

export async function suspendAdminUser(userId, reason) {
  const { data } = await apiClient.patch(`/admin/users/${userId}/suspend`, { reason });
  return data.user;
}

export async function unsuspendAdminUser(userId) {
  const { data } = await apiClient.patch(`/admin/users/${userId}/unsuspend`);
  return data.user;
}

export async function fetchAdminReports(params = {}) {
  const { data } = await apiClient.get('/admin/reports', { params });
  return data;
}

export async function resolveAdminReport(reportId, payload) {
  const { data } = await apiClient.patch(`/admin/reports/${reportId}`, payload);
  return data.report;
}

export async function removeAdminListing(animalId, reason) {
  const { data } = await apiClient.delete(`/admin/listings/${animalId}`, {
    data: { reason },
  });
  return data.listing;
}

export async function fetchAdminAuditLogs(params = {}) {
  const { data } = await apiClient.get('/admin/audit-logs', { params });
  return data;
}

export async function fetchUserListings(userId, params = {}) {
  const { data } = await apiClient.get(`/users/${userId}/listings`, { params });
  return data;
}

// Adoptions
export async function submitAdoptionApplication(payload) {
  const { data } = await apiClient.post('/adoptions', payload);
  return data.application;
}

export async function fetchMyApplications(params = {}) {
  const { data } = await apiClient.get('/adoptions/my-applications', { params });
  return data;
}

export async function fetchReceivedApplications(params = {}) {
  const { data } = await apiClient.get('/adoptions/received', { params });
  return data;
}

export async function updateAdoptionStatus(applicationId, payload) {
  const { data } = await apiClient.patch(`/adoptions/${applicationId}/status`, payload);
  return data.application;
}

// Rescue Reporting
export async function createRescueRequest(payload) {
  const { data } = await apiClient.post('/rescue', payload);
  return data.rescue;
}

export async function uploadRescueImages(rescueId, files) {
  const formData = new FormData();
  for (const file of files) {
    formData.append('images', file);
  }
  const { data } = await apiClient.post(`/rescue/${rescueId}/images`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.images;
}

export async function fetchRescueRequests(params = {}) {
  const { data } = await apiClient.get('/rescue', { params });
  return data;
}

export async function fetchRescueById(id) {
  const { data } = await apiClient.get(`/rescue/${id}`);
  return data.rescue;
}

export async function updateRescueStatus(id, payload) {
  const { data } = await apiClient.patch(`/rescue/${id}/status`, payload);
  return data.rescue;
}

// Notifications
export async function fetchNotifications(params = {}) {
  const { data } = await apiClient.get('/notifications', { params });
  return data;
}

export async function markNotificationRead(id) {
  const { data } = await apiClient.patch(`/notifications/${id}/read`);
  return data.notification;
}

export async function markAllNotificationsRead() {
  const { data } = await apiClient.patch('/notifications/read-all');
  return data;
}

// Volunteers & Rescue Coordination (Phase 5a)
export async function applyVolunteer(payload) {
  const { data } = await apiClient.post('/volunteers/apply', payload);
  return data.profile;
}

export async function fetchMyVolunteerProfile() {
  const { data } = await apiClient.get('/volunteers/me');
  return data;
}

export async function updateVolunteerAvailability(payload) {
  const { data } = await apiClient.patch('/volunteers/me/availability', payload);
  return data.profile;
}

export async function fetchVerifiedVolunteers(params = {}) {
  const { data } = await apiClient.get('/volunteers/verified', { params });
  return data.items;
}

export async function fetchNearbyRescues(params = {}) {
  const { data } = await apiClient.get('/rescue/nearby', { params });
  return data;
}

export async function assignRescueVolunteer(id, payload) {
  const { data } = await apiClient.post(`/rescue/${id}/assign`, payload);
  return data.rescue;
}

export async function acceptRescueRequest(id, payload = {}) {
  const { data } = await apiClient.post(`/rescue/${id}/accept`, payload);
  return data.rescue;
}

export async function declineRescueRequest(id, payload = {}) {
  const { data } = await apiClient.post(`/rescue/${id}/decline`, payload);
  return data.rescue;
}

export async function fetchAdminVolunteers(params = {}) {
  const { data } = await apiClient.get('/admin/volunteers', { params });
  return data;
}

export async function verifyAdminVolunteer(userId, payload) {
  const { data } = await apiClient.patch(`/admin/volunteers/${userId}/verify`, payload);
  return data.volunteer;
}

// Foster Management (Phase 5b)
export async function upsertFosterProfile(payload) {
  const { data } = await apiClient.post('/foster/profile', payload);
  return data.profile;
}

export async function fetchMyFosterProfile() {
  const { data } = await apiClient.get('/foster/profile/me');
  return data.profile;
}

export async function fetchAvailableFosters(params = {}) {
  const { data } = await apiClient.get('/foster/available', { params });
  return data;
}

export async function createFosterRequest(payload) {
  const { data } = await apiClient.post('/foster/requests', payload);
  return data.request;
}

export async function fetchMyFosterRequests(params = {}) {
  const { data } = await apiClient.get('/foster/requests/my', { params });
  return data;
}

export async function updateFosterRequestStatus(id, payload) {
  const { data } = await apiClient.patch(`/foster/requests/${id}/status`, payload);
  return data.request;
}

// Lost & Found (Phase 5c)
export async function createLostFoundReport(payload) {
  const { data } = await apiClient.post('/lost-found', payload);
  return data.report;
}

export async function uploadLostFoundImages(reportId, files) {
  const formData = new FormData();
  for (const file of files) {
    formData.append('images', file);
  }
  const { data } = await apiClient.post(`/lost-found/${reportId}/images`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.images;
}

export async function fetchLostFoundReports(params = {}) {
  const { data } = await apiClient.get('/lost-found', { params });
  return data;
}

export async function fetchLostFoundById(id) {
  const { data } = await apiClient.get(`/lost-found/${id}`);
  return data.report;
}

export async function fetchLostFoundMatches(id) {
  const { data } = await apiClient.get(`/lost-found/${id}/matches`);
  return data;
}

export async function updateLostFoundStatus(id, payload) {
  const { data } = await apiClient.patch(`/lost-found/${id}/status`, payload);
  return data.report;
}

// Medical Records (Phase 5d)
export async function fetchAnimalMedicalRecords(animalId) {
  const { data } = await apiClient.get(`/animals/${animalId}/medical-records`);
  return data;
}

export async function addAnimalMedicalRecord(animalId, payload) {
  const { data } = await apiClient.post(`/animals/${animalId}/medical-records`, payload);
  return data.record;
}

export async function uploadMedicalRecordDocument(recordId, file) {
  const formData = new FormData();
  formData.append('document', file);
  const { data } = await apiClient.post(`/medical-records/${recordId}/document`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.record;
}

export async function verifyMedicalRecord(recordId, payload = {}) {
  const { data } = await apiClient.patch(`/medical-records/${recordId}/verify`, payload);
  return data.record;
}

// Messaging, Safety & Organizations (Phase 6)
export async function startConversation(payload) {
  const { data } = await apiClient.post('/conversations', payload);
  return data.conversation;
}

export async function fetchConversations() {
  const { data } = await apiClient.get('/conversations');
  return data.items;
}

export async function fetchConversationMessages(conversationId, params = {}) {
  const { data } = await apiClient.get(`/conversations/${conversationId}/messages`, { params });
  return data;
}

export async function sendConversationMessage(conversationId, payload) {
  const { data } = await apiClient.post(`/conversations/${conversationId}/messages`, payload);
  return data.message;
}

export async function markConversationRead(conversationId) {
  const { data } = await apiClient.patch(`/conversations/${conversationId}/read`);
  return data;
}

export async function blockUser(userId, reason) {
  const { data } = await apiClient.post(`/users/${userId}/block`, { reason });
  return data;
}

export async function unblockUser(userId) {
  const { data } = await apiClient.delete(`/users/${userId}/block`);
  return data;
}

export async function fetchBlockedUsers() {
  const { data } = await apiClient.get('/users/me/blocked');
  return data.items;
}

export async function reportUser(userId, payload) {
  const { data } = await apiClient.post(`/users/${userId}/report`, payload);
  return data.report;
}

export async function createOrganization(payload) {
  const { data } = await apiClient.post('/organizations', payload);
  return data.organization;
}

export async function fetchOrganizations(params = {}) {
  const { data } = await apiClient.get('/organizations', { params });
  return data;
}

export async function verifyAdminOrganization(orgId, payload) {
  const { data } = await apiClient.patch(`/admin/organizations/${orgId}/verify`, payload);
  return data.organization;
}

// Phase 7 Duplicate Check
export async function checkDuplicateListings({
  name,
  species,
  color,
  breed,
  description,
  latitude,
  longitude,
  image,
}) {
  const formData = new FormData();
  if (name) formData.append('name', name);
  if (species) formData.append('species', species);
  if (color) formData.append('color', color);
  if (breed) formData.append('breed', breed);
  if (description) formData.append('description', description);
  formData.append('latitude', String(latitude));
  formData.append('longitude', String(longitude));
  if (image) {
    formData.append('image', image);
  }
  const { data } = await apiClient.post('/animals/check-duplicates', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

// Phase 8 Preferences, Recommendations & Admin Analytics
export async function fetchAdopterPreferences() {
  const { data } = await apiClient.get('/users/me/preferences');
  return data;
}

export async function saveAdopterPreferences(payload) {
  const { data } = await apiClient.put('/users/me/preferences', payload);
  return data;
}

export async function fetchRecommendedAnimals(limit = 12) {
  const { data } = await apiClient.get('/animals/recommendations', { params: { limit } });
  return data;
}

export async function fetchAdminAnalytics() {
  const { data } = await apiClient.get('/admin/analytics');
  return data.analytics;
}
