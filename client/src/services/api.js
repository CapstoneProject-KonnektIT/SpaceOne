/**
 * SpaceOne Frontend API Client
 * Manages in-memory access token and automatic silent refresh via HttpOnly cookies
 */

let inMemoryAccessToken = null;

export const setAccessToken = (token) => {
  inMemoryAccessToken = token;
};

export const getAccessToken = () => inMemoryAccessToken;

/**
 * Universal fetch wrapper with credentials and automatic token refresh
 */
export const apiRequest = async (url, options = {}) => {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  if (inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }

  const fetchOptions = {
    ...options,
    headers,
    credentials: 'include' // Always send/receive HttpOnly cookies
  };

  let response = await fetch(url, fetchOptions);

  // If unauthorized and not an auth endpoint, attempt automatic token refresh
  if (response.status === 401 && !url.includes('/api/auth/login') && !url.includes('/api/auth/refresh')) {
    try {
      const refreshRes = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });

      if (refreshRes.ok) {
        const refreshData = await refreshRes.json();
        const newAccessToken = refreshData.data?.accessToken;
        setAccessToken(newAccessToken);

        // Retry original request with new token
        headers.Authorization = `Bearer ${newAccessToken}`;
        response = await fetch(url, {
          ...options,
          headers,
          credentials: 'include'
        });
      } else {
        setAccessToken(null);
      }
    } catch {
      setAccessToken(null);
    }
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || `Request failed with status ${response.status}`);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
};

export const authAPI = {
  register: (body) => apiRequest('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body) => apiRequest('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  refresh: () => apiRequest('/api/auth/refresh', { method: 'POST' }),
  logout: () => apiRequest('/api/auth/logout', { method: 'POST' }),
  logoutAll: () => apiRequest('/api/auth/logout-all', { method: 'POST' }),
  getMe: () => apiRequest('/api/auth/me', { method: 'GET' }),
  changePassword: (body) => apiRequest('/api/auth/change-password', { method: 'POST', body: JSON.stringify(body) })
};

export const userAPI = {
  getProfile: () => apiRequest('/api/users/me', { method: 'GET' }),
  updateProfile: (body) => apiRequest('/api/users/me', { method: 'PATCH', body: JSON.stringify(body) }),
  getMyMemberships: () => apiRequest('/api/users/me/memberships', { method: 'GET' })
};
