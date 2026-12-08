/**
 * SpaceOne Frontend API Client
 * Manages in-memory access token and automatic silent refresh via HttpOnly cookies
 */

const rawConfiguredApiBase = (import.meta.env?.VITE_API_URL || '').trim().replace(/\/+$/, '');
const API_BASE_URL = rawConfiguredApiBase.endsWith('/api')
  ? rawConfiguredApiBase.slice(0, -4)
  : rawConfiguredApiBase;

export const buildApiUrl = (url) => {
  if (!url || /^https?:\/\//i.test(url)) {
    return url;
  }
  if (!API_BASE_URL) {
    return url;
  }
  return `${API_BASE_URL}${url.startsWith('/') ? url : `/${url}`}`;
};

let inMemoryAccessToken = null;
let inFlightRefreshPromise = null;
let activeInstitutionHeader = null;
let activeRecruiterOrgHeader = null;

export const setAccessToken = (token) => {
  inMemoryAccessToken = token;
};

export const getAccessToken = () => inMemoryAccessToken;

export const setActiveInstitutionHeader = (institutionId) => {
  activeInstitutionHeader = institutionId ? String(institutionId) : null;
};

export const setActiveRecruiterOrgHeader = (orgId) => {
  activeRecruiterOrgHeader = orgId ? String(orgId) : null;
};

const NO_AUTO_REFRESH_PATHS = new Set([
  '/api/auth/login',
  '/api/v1/auth/login',
  '/api/auth/register',
  '/api/v1/auth/register',
  '/api/auth/refresh',
  '/api/v1/auth/refresh',
  '/api/auth/logout',
  '/api/v1/auth/logout',
  '/api/auth/google/callback',
  '/api/v1/auth/google/callback',
  '/api/auth/github/callback',
  '/api/v1/auth/github/callback'
]);

const extractNormalizedPathname = (url = '') => {
  try {
    const parsed = new URL(buildApiUrl(url), 'http://localhost');
    return parsed.pathname.replace(/\/+$/, '');
  } catch {
    return String(url).split('?')[0].replace(/\/+$/, '');
  }
};

const shouldSkipAutoRefresh = (url = '') => NO_AUTO_REFRESH_PATHS.has(extractNormalizedPathname(url));

const isTrustedApiUrl = (targetUrl = '') => {
  if (!/^https?:\/\//i.test(targetUrl)) {
    return true;
  }
  if (API_BASE_URL) {
    try {
      if (new URL(targetUrl).origin === new URL(API_BASE_URL).origin) {
        return true;
      }
    } catch {
      // ignore invalid URL
    }
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    try {
      return new URL(targetUrl).origin === window.location.origin;
    } catch {
      return false;
    }
  }
  return false;
};

/**
 * Deduplicated single-flight refresh so concurrent mount / StrictMode / OAuth callback /
 * 401-retry callers share one refresh token rotation and never trigger false reuse alerts.
 */
export const refreshSessionSingleFlight = async () => {
  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  inFlightRefreshPromise = (async () => {
    const response = await fetch(buildApiUrl('/api/auth/refresh'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include'
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setAccessToken(null);
      const error = new Error(data.message || `Request failed with status ${response.status}`);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    const newAccessToken = data.data?.accessToken || null;
    setAccessToken(newAccessToken);
    return data;
  })();

  try {
    return await inFlightRefreshPromise;
  } finally {
    inFlightRefreshPromise = null;
  }
};

/**
 * Universal fetch wrapper with credentials and automatic token refresh
 */
export const apiRequest = async (url, options = {}) => {
  const targetUrl = buildApiUrl(url);
  const trusted = isTrustedApiUrl(targetUrl);
  const credentialsMode = trusted ? 'include' : 'omit';
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  if (trusted && inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }

  if (trusted && activeInstitutionHeader && !headers['X-Institution-Id'] && !headers['x-institution-id']) {
    headers['X-Institution-Id'] = activeInstitutionHeader;
  }

  if (trusted && activeRecruiterOrgHeader && !headers['X-Recruiter-Org-Id'] && !headers['x-recruiter-org-id']) {
    headers['X-Recruiter-Org-Id'] = activeRecruiterOrgHeader;
  }

  const fetchOptions = {
    ...options,
    headers,
    credentials: credentialsMode
  };

  let response = await fetch(targetUrl, fetchOptions);

  // If unauthorized and not an excluded auth lifecycle endpoint, attempt one single-flight refresh
  if (trusted && response.status === 401 && !shouldSkipAutoRefresh(url)) {
    try {
      const refreshData = await refreshSessionSingleFlight();
      const newAccessToken = refreshData?.data?.accessToken;

      if (newAccessToken) {
        headers.Authorization = `Bearer ${newAccessToken}`;
        response = await fetch(targetUrl, {
          ...options,
          headers,
          credentials: credentialsMode
        });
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
  lookupOrganization: (body) =>
    apiRequest('/api/auth/organization-lookup', { method: 'POST', body: JSON.stringify(body) }),
  completeSetup: (body) =>
    apiRequest('/api/auth/complete-setup', { method: 'POST', body: JSON.stringify(body) }),
  refresh: () => refreshSessionSingleFlight(),
  logout: () => apiRequest('/api/auth/logout', { method: 'POST' }),
  logoutAll: () => apiRequest('/api/auth/logout-all', { method: 'POST' }),
  forgotPassword: (body) => apiRequest('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify(body) }),
  resetPassword: (body) => apiRequest('/api/auth/reset-password', { method: 'POST', body: JSON.stringify(body) }),
  getMe: () => apiRequest('/api/auth/me', { method: 'GET' }),
  changePassword: (body) => apiRequest('/api/auth/change-password', { method: 'POST', body: JSON.stringify(body) }),
  requestEmailVerification: (payload = {}) =>
    apiRequest('/api/auth/request-email-verification', {
      method: 'POST',
      body: JSON.stringify(typeof payload === 'string' ? { email: payload } : payload)
    }),
  verifyEmail: (payload) => {
    const body = typeof payload === 'string' ? { otp: payload } : payload;
    return apiRequest('/api/auth/verify-email', { method: 'POST', body: JSON.stringify(body) });
  },
  startGoogleOAuth: (mode = 'login') =>
    apiRequest(`/api/auth/google${mode === 'link' ? '?mode=link' : ''}`, { method: 'GET' }),
  startGitHubOAuth: (mode = 'login') =>
    apiRequest(`/api/auth/github${mode === 'link' ? '?mode=link' : ''}`, { method: 'GET' }),
  completeGoogleCallback: (body) =>
    apiRequest('/api/auth/google/callback', { method: 'POST', body: JSON.stringify(body) }),
  completeGitHubCallback: (body) =>
    apiRequest('/api/auth/github/callback', { method: 'POST', body: JSON.stringify(body) }),
  linkOAuthProvider: (body) =>
    apiRequest('/api/auth/providers/link', { method: 'POST', body: JSON.stringify(body) }),
  unlinkOAuthProvider: (provider) =>
    apiRequest(`/api/auth/providers/${provider}`, { method: 'DELETE' })
};

const toQueryString = (params = {}) => {
  const clean = {};
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      clean[k] = String(v).trim();
    }
  });
  const qs = new URLSearchParams(clean).toString();
  return qs ? `?${qs}` : '';
};

export const adminAPI = {
  // Dashboard & Analytics
  getDashboardOverview: (params = {}) =>
    apiRequest(`/api/v1/admin/dashboard/overview${toQueryString(params)}`, { method: 'GET' }),
  getDashboardActivity: (params = {}) =>
    apiRequest(`/api/v1/admin/dashboard/activity${toQueryString(params)}`, { method: 'GET' }),
  getDashboardModuleStats: () =>
    apiRequest('/api/v1/admin/dashboard/module-statistics', { method: 'GET' }),

  // Roles & Permission Explorer
  getPermissionMatrix: () => apiRequest('/api/v1/admin/permissions/matrix', { method: 'GET' }),
  listRoles: () => apiRequest('/api/v1/admin/roles', { method: 'GET' }),
  getRoleDetail: (roleId) => apiRequest(`/api/v1/admin/roles/${encodeURIComponent(roleId)}`, { method: 'GET' }),
  listPermissions: (params = {}) =>
    apiRequest(`/api/v1/admin/permissions${toQueryString(params)}`, { method: 'GET' }),
  getPermissionUsage: () => apiRequest('/api/v1/admin/permissions/usage', { method: 'GET' }),
  createUser: (body) =>
    apiRequest('/api/v1/admin/users', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  deleteUser: (userId, { reason, confirm = true, hardDelete = false }) =>
    apiRequest(`/api/v1/admin/users/${userId}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason, confirm, hardDelete })
    }),
  deleteInstitution: (institutionId, { reason, confirm = true, confirmInstitutionName = '' }) =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason, confirm, confirmInstitutionName })
    }),
  deleteCourse: (courseId, { reason, confirm = true }) =>
    apiRequest(`/api/v1/admin/learning/courses/${courseId}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason, confirm })
    }),
  updateExamStatus: (examId, body) =>
    apiRequest(`/api/v1/admin/assessments/exams/${examId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  deleteExam: (examId, { reason, confirm = true }) =>
    apiRequest(`/api/v1/admin/assessments/exams/${examId}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason, confirm })
    }),
  updateCodingProblemStatus: (problemId, body) =>
    apiRequest(`/api/v1/admin/coding/problems/${problemId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  deleteCodingProblem: (problemId, { reason, confirm = true }) =>
    apiRequest(`/api/v1/admin/coding/problems/${problemId}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason, confirm })
    }),
  updateUserProfile: (userId, body) =>
    apiRequest(`/api/v1/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  assignPlatformRole: (userId, { platformRole, confirm = true, reason = '' }) =>
    apiRequest(`/api/v1/admin/users/${userId}/platform-role`, {
      method: 'POST',
      body: JSON.stringify({ platformRole, confirm, reason })
    }),
  suspendUser: (userId, { reason, confirm = true }) =>
    apiRequest(`/api/v1/admin/users/${userId}/suspend`, {
      method: 'POST',
      body: JSON.stringify({ reason, confirm })
    }),
  activateUser: (userId, reason = '') =>
    apiRequest(`/api/v1/admin/users/${userId}/activate`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    }),
  revokeAllUserSessions: (userId, reason = '') =>
    apiRequest(`/api/v1/admin/users/${userId}/revoke-sessions`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    }),
  assignUserInstitutionRole: (userId, body) =>
    apiRequest(`/api/v1/admin/users/${userId}/institution-role`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  removeUserInstitutionRole: (userId, { institutionId, reason = '' }) =>
    apiRequest(`/api/v1/admin/users/${userId}/institution-role`, {
      method: 'DELETE',
      body: JSON.stringify({ institutionId, reason })
    }),
  listInstitutions: (params = {}) =>
    apiRequest(`/api/v1/admin/institutions${toQueryString(params)}`, { method: 'GET' }),
  createInstitution: (body) =>
    apiRequest('/api/v1/admin/institutions', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  getInstitutionDetail: (institutionId) =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}`, { method: 'GET' }),
  updateInstitution: (institutionId, body) =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  approveInstitution: (institutionId, reason = '') =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}/approve`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    }),
  suspendInstitution: (institutionId, { reason, confirm = true }) =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}/suspend`, {
      method: 'POST',
      body: JSON.stringify({ reason, confirm })
    }),
  activateInstitution: (institutionId, payload = '') => {
    const body =
      payload && typeof payload === 'object'
        ? { confirm: payload.confirm !== false, reason: payload.reason || '' }
        : { confirm: true, reason: payload || '' };
    return apiRequest(`/api/v1/admin/institutions/${institutionId}/activate`, {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },
  reactivateInstitution: (institutionId, { reason = '', confirm = true } = {}) =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}/reactivate`, {
      method: 'POST',
      body: JSON.stringify({ reason, confirm })
    }),
  addInstitutionMember: (institutionId, body) =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}/members`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  updateInstitutionMember: (institutionId, membershipId, body) =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}/members/${membershipId}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  removeInstitutionMember: (institutionId, membershipId, reason = '') =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}/members/${membershipId}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason })
    }),
  getInstitutionAuditLogs: (institutionId, params = {}) =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}/audit-logs${toQueryString(params)}`, {
      method: 'GET'
    }),
  listAllMemberships: (params = {}) =>
    apiRequest(`/api/v1/admin/memberships${toQueryString(params)}`, { method: 'GET' }),
  listDocuments: (params = {}) =>
    apiRequest(`/api/v1/admin/documents${toQueryString(params)}`, { method: 'GET' }),
  reviewDocument: (documentId, body) =>
    apiRequest(`/api/v1/admin/documents/${documentId}/verify`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  getLearningOverview: (params = {}) =>
    apiRequest(`/api/v1/admin/learning/overview${toQueryString(params)}`, { method: 'GET' }),
  updateCourseStatus: (courseId, body) =>
    apiRequest(`/api/v1/admin/learning/courses/${courseId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  getAssessmentsOverview: (params = {}) =>
    apiRequest(`/api/v1/admin/assessments/overview${toQueryString(params)}`, { method: 'GET' }),
  getCodingOverview: (params = {}) =>
    apiRequest(`/api/v1/admin/coding/overview${toQueryString(params)}`, { method: 'GET' }),
  listSecurityEvents: (params = {}) =>
    apiRequest(`/api/v1/admin/security/events${toQueryString(params)}`, { method: 'GET' }),
  listSessions: (params = {}) =>
    apiRequest(`/api/v1/admin/sessions${toQueryString(params)}`, { method: 'GET' }),
  listUserSessions: (userId, params = {}) =>
    apiRequest(`/api/v1/admin/users/${userId}/sessions${toQueryString(params)}`, { method: 'GET' }),
  revokeUserSession: (userId, sessionId, reason = '') =>
    apiRequest(`/api/v1/admin/users/${userId}/sessions/${sessionId}/revoke`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    }),
  getAuditLogDetail: (auditId) =>
    apiRequest(`/api/v1/admin/audit-logs/${auditId}`, { method: 'GET' }),
  getIntegrations: () => apiRequest('/api/v1/admin/integrations', { method: 'GET' }),
  getSettings: () => apiRequest('/api/v1/admin/settings', { method: 'GET' }),
  updateSettings: (body) =>
    apiRequest('/api/v1/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  listUsers: (params = {}) =>
    apiRequest(`/api/v1/admin/users${toQueryString(params)}`, { method: 'GET' }),
  getUserDetail: (userId) => apiRequest(`/api/v1/admin/users/${userId}`, { method: 'GET' }),
  updateUserRole: (userId, platformRole, confirm = true) =>
    apiRequest(`/api/v1/admin/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ platformRole, confirm })
    }),
  updateUserStatus: (userId, status) =>
    apiRequest(`/api/v1/admin/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    }),
  listInstitutionMembers: (institutionId, params = {}) =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}/members${toQueryString(params)}`, { method: 'GET' }),
  resendInstitutionInvitation: (institutionId, membershipId) =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}/members/${membershipId}/resend-invite`, {
      method: 'POST'
    }),
  revokeInstitutionInvitation: (institutionId, membershipId, reason = '') =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}/members/${membershipId}/revoke-invite`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    }),
  listInstitutionDepartments: (institutionId, params = {}) =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}/departments${toQueryString(params)}`, {
      method: 'GET'
    }),
  createInstitutionDepartment: (institutionId, body) =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}/departments`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  updateInstitutionDepartment: (institutionId, departmentId, body) =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}/departments/${departmentId}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  archiveInstitutionDepartment: (institutionId, departmentId, body = {}) =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}/departments/${departmentId}`, {
      method: 'DELETE',
      body: JSON.stringify(body)
    }),
  inviteInstitutionMember: (institutionId, body) =>
    apiRequest(`/api/v1/institutions/${institutionId}/memberships/invite`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  updateInstitutionMemberRole: (institutionId, membershipId, role, confirm = true) =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}/memberships/${membershipId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role, confirm })
    }),
  updateInstitutionMemberStatus: (institutionId, membershipId, status) =>
    apiRequest(`/api/v1/institutions/${institutionId}/memberships/${membershipId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    }),
  getAuditLogs: (params = {}) =>
    apiRequest(`/api/v1/admin/audit-logs${toQueryString(params)}`, { method: 'GET' }),
  getUserPermissions: (userId) =>
    apiRequest(`/api/v1/admin/users/${userId}/permissions`, { method: 'GET' }),
  updateUserPermissions: (userId, body) =>
    apiRequest(`/api/v1/admin/users/${userId}/permissions`, {
      method: 'PUT',
      body: JSON.stringify(body)
    }),
  listOrganizationApplications: (params = {}) =>
    apiRequest(`/api/v1/admin/organization-applications${toQueryString(params)}`, { method: 'GET' }),
  getOrganizationApplication: (applicationId) =>
    apiRequest(`/api/v1/admin/organization-applications/${applicationId}`, { method: 'GET' }),
  reviewOrganizationApplication: (applicationId, body = {}) =>
    apiRequest(`/api/v1/admin/organization-applications/${applicationId}/review`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  approveOrganizationApplication: (applicationId, body = {}) =>
    apiRequest(`/api/v1/admin/organization-applications/${applicationId}/approve`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  rejectOrganizationApplication: (applicationId, body = {}) =>
    apiRequest(`/api/v1/admin/organization-applications/${applicationId}/reject`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  requestOrgApplicationInfo: (applicationId, body = {}) =>
    apiRequest(`/api/v1/admin/organization-applications/${applicationId}/request-info`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  getGlobalDataSummary: () => apiRequest('/api/v1/admin/data/summary', { method: 'GET' }),
  listGlobalData: (domain, params = {}) =>
    apiRequest(`/api/v1/admin/data/${encodeURIComponent(domain)}${toQueryString(params)}`, {
      method: 'GET'
    }),
  updateGlobalDataStatus: (domain, recordId, body) =>
    apiRequest(`/api/v1/admin/data/${encodeURIComponent(domain)}/${recordId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  softDeleteGlobalData: (domain, recordId, body = {}) =>
    apiRequest(`/api/v1/admin/data/${encodeURIComponent(domain)}/${recordId}`, {
      method: 'DELETE',
      body: JSON.stringify(body)
    })
};

export const institutionAPI = {
  sendApplicationOtp: (body) =>
    apiRequest('/api/v1/institutions/applications/otp/send', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  verifyApplicationOtp: (body) =>
    apiRequest('/api/v1/institutions/applications/otp/verify', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  submitApplication: (body) =>
    apiRequest('/api/v1/institutions/applications', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  getApplicationStatus: (params = {}) =>
    apiRequest(`/api/v1/institutions/applications/status${toQueryString(params)}`, {
      method: 'GET'
    }),
  respondToAdditionalInfo: (applicationId, body) =>
    apiRequest(`/api/v1/institutions/applications/${applicationId}/respond`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  listDepartments: (institutionId, params = {}) =>
    apiRequest(`/api/v1/institutions/${institutionId}/departments${toQueryString(params)}`, {
      method: 'GET'
    }),
  listPublicDirectory: (params = {}) =>
    apiRequest(`/api/v1/institutions/directory/public${toQueryString(params)}`, { method: 'GET' })
};

export const userAPI = {
  getProfile: () => apiRequest('/api/users/me', { method: 'GET' }),
  updateProfile: (body) => apiRequest('/api/users/me', { method: 'PATCH', body: JSON.stringify(body) }),
  uploadAvatar: (body) => apiRequest('/api/v1/users/me/avatar', { method: 'POST', body: JSON.stringify(body) }),
  deleteAvatar: () => apiRequest('/api/v1/users/me/avatar', { method: 'DELETE' }),
  getMyMemberships: () => apiRequest('/api/users/me/memberships', { method: 'GET' }),
  acceptInvitation: (institutionId) =>
    apiRequest(`/api/institutions/${institutionId}/memberships/accept`, { method: 'POST' })
};

export const codingPlatformAPI = {
  listMine: () => apiRequest('/api/v1/profile/coding-platforms', { method: 'GET' }),
  create: (body) =>
    apiRequest('/api/v1/profile/coding-platforms', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  update: (id, body) =>
    apiRequest(`/api/v1/profile/coding-platforms/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  remove: (id) =>
    apiRequest(`/api/v1/profile/coding-platforms/${id}`, {
      method: 'DELETE'
    }),
  listForUser: (userId) =>
    apiRequest(`/api/v1/profile/${userId}/coding-platforms`, { method: 'GET' })
};

export const notificationAPI = {
  list: (params = {}) =>
    apiRequest(`/api/v1/notifications${toQueryString(params)}`, { method: 'GET' }),
  getUnreadCount: () =>
    apiRequest('/api/v1/notifications/unread-count', { method: 'GET' }),
  markAsRead: (notificationId) =>
    apiRequest(`/api/v1/notifications/${notificationId}/read`, { method: 'PATCH' }),
  markAllAsRead: () =>
    apiRequest('/api/v1/notifications/read-all', { method: 'PATCH' }),
  getComposerOptions: () =>
    apiRequest('/api/v1/notifications/composer-options', { method: 'GET' }),
  previewAudience: (body) =>
    apiRequest('/api/v1/notifications/preview-audience', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  dispatch: (body) =>
    apiRequest('/api/v1/notifications/dispatch', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  listDispatches: (params = {}) =>
    apiRequest(`/api/v1/notifications/dispatches${toQueryString(params)}`, { method: 'GET' })
};

export const learningAPI = {
  // Courses
  listCourses: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/api/v1/courses${qs ? `?${qs}` : ''}`, { method: 'GET' });
  },
  getCourse: (courseId) => apiRequest(`/api/v1/courses/${courseId}`, { method: 'GET' }),
  createCourse: (body) => apiRequest('/api/v1/courses', { method: 'POST', body: JSON.stringify(body) }),
  updateCourse: (courseId, body) =>
    apiRequest(`/api/v1/courses/${courseId}`, { method: 'PATCH', body: JSON.stringify(body) }),
  addModule: (courseId, body) =>
    apiRequest(`/api/v1/courses/${courseId}/modules`, { method: 'POST', body: JSON.stringify(body) }),
  addLesson: (courseId, moduleId, body) =>
    apiRequest(`/api/v1/courses/${courseId}/modules/${moduleId}/lessons`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  getLesson: (lessonId) => apiRequest(`/api/v1/lessons/${lessonId}`, { method: 'GET' }),
  updateLesson: (lessonId, body) =>
    apiRequest(`/api/v1/lessons/${lessonId}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),

  // Enrollments & Progress
  enrollCourse: (courseId) =>
    apiRequest(`/api/v1/courses/${courseId}/enrollments`, { method: 'POST' }),
  getMyProgress: (courseId) =>
    apiRequest(`/api/v1/courses/${courseId}/progress/me`, { method: 'GET' }),
  completeLesson: (lessonId) =>
    apiRequest(`/api/v1/lessons/${lessonId}/completion`, { method: 'PUT' }),
  addReview: (courseId, body) =>
    apiRequest(`/api/v1/courses/${courseId}/reviews`, { method: 'POST', body: JSON.stringify(body) }),

  // Assignments
  getAssignmentCreateContext: () =>
    apiRequest('/api/v1/assignments/create-context', { method: 'GET' }),
  getMyAssignments: () =>
    apiRequest('/api/v1/assignments/me', { method: 'GET' }),
  getManagedAssignments: (params = {}) =>
    apiRequest(`/api/v1/assignments/manage${toQueryString(params)}`, { method: 'GET' }),
  getAssignment: (assignmentId) =>
    apiRequest(`/api/v1/assignments/${assignmentId}`, { method: 'GET' }),
  getAssignments: (courseId) =>
    apiRequest(`/api/v1/courses/${courseId}/assignments`, { method: 'GET' }),
  createAssignment: (courseId, body) =>
    apiRequest(`/api/v1/courses/${courseId}/assignments`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  createAssignmentStandalone: (body) =>
    apiRequest('/api/v1/assignments', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  updateAssignment: (assignmentId, body) =>
    apiRequest(`/api/v1/assignments/${assignmentId}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  publishAssignment: (assignmentId) =>
    apiRequest(`/api/v1/assignments/${assignmentId}/publish`, {
      method: 'POST'
    }),
  deleteAssignment: (assignmentId, body = {}) =>
    apiRequest(`/api/v1/assignments/${assignmentId}`, {
      method: 'DELETE',
      body: JSON.stringify(body)
    }),
  retryAssignmentNotifications: (assignmentId) =>
    apiRequest(`/api/v1/assignments/${assignmentId}/retry-notifications`, {
      method: 'POST'
    }),
  submitAssignment: (assignmentId, body) =>
    apiRequest(`/api/v1/assignments/${assignmentId}/submissions`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  getAssignmentSubmissions: (assignmentId) =>
    apiRequest(`/api/v1/assignments/${assignmentId}/submissions`, { method: 'GET' }),
  gradeSubmission: (submissionId, body) =>
    apiRequest(`/api/v1/assignment-submissions/${submissionId}/grade`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),

  // Exams & Attempts
  listExams: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/api/v1/exams${qs ? `?${qs}` : ''}`, { method: 'GET' });
  },
  getExam: (examId) => apiRequest(`/api/v1/exams/${examId}`, { method: 'GET' }),
  createExam: (body) => apiRequest('/api/v1/exams', { method: 'POST', body: JSON.stringify(body) }),
  updateExam: (examId, body) =>
    apiRequest(`/api/v1/exams/${examId}`, { method: 'PATCH', body: JSON.stringify(body) }),
  publishExam: (examId) =>
    apiRequest(`/api/v1/exams/${examId}/publish`, { method: 'POST' }),
  listQuestionBanks: () => apiRequest('/api/v1/question-banks', { method: 'GET' }),
  createQuestionBank: (body) =>
    apiRequest('/api/v1/question-banks', { method: 'POST', body: JSON.stringify(body) }),
  listQuestions: (bankId) =>
    apiRequest(`/api/v1/question-banks/${bankId}/questions`, { method: 'GET' }),
  addQuestion: (bankId, body) =>
    apiRequest(`/api/v1/question-banks/${bankId}/questions`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  startExamAttempt: (examId) =>
    apiRequest(`/api/v1/exams/${examId}/attempts`, { method: 'POST' }),
  saveDraftAnswers: (attemptId, answers) =>
    apiRequest(`/api/v1/exams/attempts/${attemptId}/answers`, {
      method: 'PUT',
      body: JSON.stringify({ answers })
    }),
  submitExamAttempt: (attemptId, answers) =>
    apiRequest(`/api/v1/exams/attempts/${attemptId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers })
    }),
  getAttemptResult: (attemptId) =>
    apiRequest(`/api/v1/exams/attempts/${attemptId}/result`, { method: 'GET' })
};

export const codingAPI = {
  getLanguages: () => apiRequest('/api/v1/coding/languages', { method: 'GET' }),
  listProblems: (params = {}, headers = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/api/v1/coding/problems${qs ? `?${qs}` : ''}`, {
      method: 'GET',
      headers
    });
  },
  getProblem: (idOrSlug, headers = {}) =>
    apiRequest(`/api/v1/coding/problems/${idOrSlug}`, { method: 'GET', headers }),
  getProblemManage: (idOrSlug, headers = {}) =>
    apiRequest(`/api/v1/coding/problems/${idOrSlug}/manage`, { method: 'GET', headers }),
  createProblem: (body, headers = {}) =>
    apiRequest('/api/v1/coding/problems', {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    }),
  updateProblem: (idOrSlug, body, headers = {}) =>
    apiRequest(`/api/v1/coding/problems/${idOrSlug}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(body)
    }),
  publishProblem: (idOrSlug, headers = {}) =>
    apiRequest(`/api/v1/coding/problems/${idOrSlug}/publish`, {
      method: 'POST',
      headers
    }),
  archiveProblem: (idOrSlug, headers = {}) =>
    apiRequest(`/api/v1/coding/problems/${idOrSlug}/archive`, {
      method: 'POST',
      headers
    }),
  runCode: (body) =>
    apiRequest('/api/v1/coding/run', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  submitSolution: (body) =>
    apiRequest('/api/v1/coding/submissions', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  listMySubmissions: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/api/v1/coding/submissions/me${qs ? `?${qs}` : ''}`, {
      method: 'GET'
    });
  },
  getSubmission: (submissionId) =>
    apiRequest(`/api/v1/coding/submissions/${submissionId}`, { method: 'GET' }),
  getMyProgress: () => apiRequest('/api/v1/coding/progress/me', { method: 'GET' }),

  // PLATFORM_ADMIN Quota & Discrepancy Management
  getAdminQuota: () => apiRequest('/api/v1/coding/admin/quota', { method: 'GET' }),
  listAdminReservations: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/api/v1/coding/admin/reservations${qs ? `?${qs}` : ''}`, {
      method: 'GET'
    });
  },
  adminSettleReservation: (reservationId, body) =>
    apiRequest(`/api/v1/coding/admin/reservations/${reservationId}/settle`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  triggerQuotaSweep: (body = {}) =>
    apiRequest('/api/v1/coding/admin/quota/sweep', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  listAdminDiscrepancies: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/api/v1/coding/admin/discrepancies${qs ? `?${qs}` : ''}`, {
      method: 'GET'
    });
  }
};

export const recruiterAPI = {
  registerOrganization: (body) =>
    apiRequest('/api/v1/recruitment/recruiter/organizations', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  listMyOrganizations: () =>
    apiRequest('/api/v1/recruitment/recruiter/organizations/mine', { method: 'GET' }),
  getOverview: () =>
    apiRequest('/api/v1/recruitment/recruiter/overview', { method: 'GET' }),
  getOrganization: () =>
    apiRequest('/api/v1/recruitment/recruiter/organization', { method: 'GET' }),
  updateOrganization: (body) =>
    apiRequest('/api/v1/recruitment/recruiter/organization', {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  getVerification: () =>
    apiRequest('/api/v1/recruitment/recruiter/verification', { method: 'GET' }),
  submitVerification: (body) =>
    apiRequest('/api/v1/recruitment/recruiter/verification', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  listMembers: () =>
    apiRequest('/api/v1/recruitment/recruiter/members', { method: 'GET' }),
  addMember: (body) =>
    apiRequest('/api/v1/recruitment/recruiter/members', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  updateMember: (memberId, body) =>
    apiRequest(`/api/v1/recruitment/recruiter/members/${memberId}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  removeMember: (memberId) =>
    apiRequest(`/api/v1/recruitment/recruiter/members/${memberId}`, { method: 'DELETE' }),
  searchCandidates: (params = {}) =>
    apiRequest(`/api/v1/recruitment/recruiter/candidates${toQueryString(params)}`, {
      method: 'GET'
    }),
  getCandidateProfile: (candidateId) =>
    apiRequest(`/api/v1/recruitment/recruiter/candidates/${candidateId}`, { method: 'GET' }),
  requestContact: (candidateId, body = {}) =>
    apiRequest(`/api/v1/recruitment/recruiter/candidates/${candidateId}/contact-requests`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  listShortlists: (params = {}) =>
    apiRequest(`/api/v1/recruitment/recruiter/shortlists${toQueryString(params)}`, {
      method: 'GET'
    }),
  saveCandidate: (body) =>
    apiRequest('/api/v1/recruitment/recruiter/shortlists', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  removeShortlist: (candidateId) =>
    apiRequest(`/api/v1/recruitment/recruiter/shortlists/${candidateId}`, { method: 'DELETE' }),
  listOpportunities: (params = {}) =>
    apiRequest(`/api/v1/recruitment/recruiter/opportunities${toQueryString(params)}`, {
      method: 'GET'
    }),
  createOpportunity: (body) =>
    apiRequest('/api/v1/recruitment/recruiter/opportunities', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  getOpportunity: (opportunityId) =>
    apiRequest(`/api/v1/recruitment/recruiter/opportunities/${opportunityId}`, { method: 'GET' }),
  updateOpportunity: (opportunityId, body) =>
    apiRequest(`/api/v1/recruitment/recruiter/opportunities/${opportunityId}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  publishOpportunity: (opportunityId) =>
    apiRequest(`/api/v1/recruitment/recruiter/opportunities/${opportunityId}/publish`, {
      method: 'POST'
    }),
  unpublishOpportunity: (opportunityId) =>
    apiRequest(`/api/v1/recruitment/recruiter/opportunities/${opportunityId}/unpublish`, {
      method: 'POST'
    }),
  closeOpportunity: (opportunityId) =>
    apiRequest(`/api/v1/recruitment/recruiter/opportunities/${opportunityId}/close`, {
      method: 'POST'
    }),
  archiveOpportunity: (opportunityId) =>
    apiRequest(`/api/v1/recruitment/recruiter/opportunities/${opportunityId}/archive`, {
      method: 'POST'
    }),
  assignOpportunity: (opportunityId, body) =>
    apiRequest(`/api/v1/recruitment/recruiter/opportunities/${opportunityId}/assign`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  listOpportunityApplicants: (opportunityId, params = {}) =>
    apiRequest(
      `/api/v1/recruitment/recruiter/opportunities/${opportunityId}/applicants${toQueryString(params)}`,
      { method: 'GET' }
    ),
  getAnalytics: (params = {}) =>
    apiRequest(`/api/v1/recruitment/recruiter/analytics${toQueryString(params)}`, {
      method: 'GET'
    }),
  listApplications: (params = {}) =>
    apiRequest(`/api/v1/recruitment/recruiter/applications${toQueryString(params)}`, {
      method: 'GET'
    }),
  updateApplicationStatus: (applicationId, body) =>
    apiRequest(`/api/v1/recruitment/recruiter/applications/${applicationId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  addApplicationNote: (applicationId, note) =>
    apiRequest(`/api/v1/recruitment/recruiter/applications/${applicationId}/notes`, {
      method: 'POST',
      body: JSON.stringify({ note })
    }),
  inviteTeamMember: (body) =>
    apiRequest('/api/v1/recruitment/recruiter/invitations/team', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  listTeamInvitations: () =>
    apiRequest('/api/v1/recruitment/recruiter/invitations/team', { method: 'GET' }),
  revokeTeamInvitation: (invitationId) =>
    apiRequest(`/api/v1/recruitment/recruiter/invitations/team/${invitationId}`, {
      method: 'DELETE'
    }),
  listInvitations: () =>
    apiRequest('/api/v1/recruitment/recruiter/invitations', { method: 'GET' }),
  sendInvitation: (body) =>
    apiRequest('/api/v1/recruitment/recruiter/invitations', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  listPipeline: (params = {}) =>
    apiRequest(`/api/v1/recruitment/recruiter/pipeline${toQueryString(params)}`, { method: 'GET' }),
  addToPipeline: (body) =>
    apiRequest('/api/v1/recruitment/recruiter/pipeline', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  updatePipelineEntry: (entryId, body) =>
    apiRequest(`/api/v1/recruitment/recruiter/pipeline/${entryId}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  addPipelineNote: (entryId, body) =>
    apiRequest(`/api/v1/recruitment/recruiter/pipeline/${entryId}/notes`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  getCampusStudents: (params = {}) =>
    apiRequest(`/api/v1/recruitment/recruiter/placement/students${toQueryString(params)}`, {
      method: 'GET'
    }),
  getPlacementAnalytics: (params = {}) =>
    apiRequest(`/api/v1/recruitment/recruiter/placement/analytics${toQueryString(params)}`, {
      method: 'GET'
    }),
  scheduleInterview: (applicationId, body) =>
    apiRequest(`/api/v1/recruitment/recruiter/applications/${applicationId}/interviews`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  rescheduleInterview: (applicationId, interviewId, body) =>
    apiRequest(`/api/v1/recruitment/recruiter/applications/${applicationId}/interviews/${interviewId}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  cancelInterview: (applicationId, interviewId, reason = '') =>
    apiRequest(`/api/v1/recruitment/recruiter/applications/${applicationId}/interviews/${interviewId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    }),
  completeInterview: (applicationId, interviewId, notes = '') =>
    apiRequest(`/api/v1/recruitment/recruiter/applications/${applicationId}/interviews/${interviewId}/complete`, {
      method: 'POST',
      body: JSON.stringify({ notes })
    }),
  getAssessmentCatalog: () =>
    apiRequest('/api/v1/recruitment/recruiter/assessments/catalog', { method: 'GET' }),
  getApplicationAssessments: (applicationId) =>
    apiRequest(`/api/v1/recruitment/recruiter/applications/${applicationId}/assessments`, {
      method: 'GET'
    }),
  listActivity: (params = {}) =>
    apiRequest(`/api/v1/recruitment/recruiter/activity${toQueryString(params)}`, { method: 'GET' }),
  aiSearch: (body) =>
    apiRequest('/api/v1/recruitment/recruiter/ai/search', {
      method: 'POST',
      body: JSON.stringify(body)
    })
};

export const recruitmentAPI = {
  listOpportunities: (params = {}) =>
    apiRequest(`/api/v1/recruitment/opportunities${toQueryString(params)}`, { method: 'GET' }),
  getOpportunity: (opportunityId) =>
    apiRequest(`/api/v1/recruitment/opportunities/${opportunityId}`, { method: 'GET' }),
  checkEligibility: (opportunityId) =>
    apiRequest(`/api/v1/recruitment/opportunities/${opportunityId}/eligibility`, { method: 'GET' }),
  saveOpportunity: (opportunityId) =>
    apiRequest(`/api/v1/recruitment/opportunities/${opportunityId}/save`, { method: 'POST' }),
  unsaveOpportunity: (opportunityId) =>
    apiRequest(`/api/v1/recruitment/opportunities/${opportunityId}/save`, { method: 'DELETE' }),
  reportOpportunity: (opportunityId, body) =>
    apiRequest(`/api/v1/recruitment/opportunities/${opportunityId}/report`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  applyToOpportunity: (opportunityId, body = {}) =>
    apiRequest(`/api/v1/recruitment/opportunities/${opportunityId}/apply`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  uploadResume: (body) =>
    apiRequest('/api/v1/recruitment/resumes/upload', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  getMyResume: () => apiRequest('/api/v1/recruitment/resumes/me', { method: 'GET' }),
  deleteMyResume: () => apiRequest('/api/v1/recruitment/resumes/me', { method: 'DELETE' }),
  getResumeDownloadUrl: (resumeId) =>
    `/api/v1/recruitment/resumes/${encodeURIComponent(String(resumeId || ''))}`,
  listMyApplications: (params = {}) =>
    apiRequest(`/api/v1/recruitment/applications/me${toQueryString(params)}`, { method: 'GET' }),
  withdrawApplication: (applicationId) =>
    apiRequest(`/api/v1/recruitment/applications/${applicationId}/withdraw`, {
      method: 'POST'
    }),
  listMyInvitations: () =>
    apiRequest('/api/v1/recruitment/invitations/me', { method: 'GET' }),
  respondToInvitation: (invitationId, body) =>
    apiRequest(`/api/v1/recruitment/invitations/${invitationId}/respond`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  listMyContactRequests: () =>
    apiRequest('/api/v1/recruitment/contact-requests/me', { method: 'GET' }),
  respondToContactRequest: (requestId, body) =>
    apiRequest(`/api/v1/recruitment/contact-requests/${requestId}/respond`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  getMyVisibility: () =>
    apiRequest('/api/v1/recruitment/visibility/me', { method: 'GET' }),
  updateMyVisibility: (body) =>
    apiRequest('/api/v1/recruitment/visibility/me', {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  revokeOrgConsent: (organizationId) =>
    apiRequest('/api/v1/recruitment/visibility/me/revoke-org', {
      method: 'POST',
      body: JSON.stringify({ organizationId })
    }),
  restoreOrgConsent: (organizationId) =>
    apiRequest('/api/v1/recruitment/visibility/me/restore-org', {
      method: 'POST',
      body: JSON.stringify({ organizationId })
    }),
  listMyAccessHistory: (params = {}) =>
    apiRequest(`/api/v1/recruitment/visibility/me/access-history${toQueryString(params)}`, {
      method: 'GET'
    })
};

export const adminRecruitmentAPI = {
  getOverview: () =>
    apiRequest('/api/v1/admin/recruitment/overview', { method: 'GET' }),
  listOrganizations: (params = {}) =>
    apiRequest(`/api/v1/admin/recruitment/organizations${toQueryString(params)}`, {
      method: 'GET'
    }),
  reviewVerification: (orgId, body) =>
    apiRequest(`/api/v1/admin/recruitment/organizations/${orgId}/verification`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  listOpportunities: (params = {}) =>
    apiRequest(`/api/v1/admin/recruitment/opportunities${toQueryString(params)}`, {
      method: 'GET'
    }),
  moderateOpportunity: (opportunityId, body) =>
    apiRequest(`/api/v1/admin/recruitment/opportunities/${opportunityId}/moderate`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  listAuditLogs: (params = {}) =>
    apiRequest(`/api/v1/admin/recruitment/audit-logs${toQueryString(params)}`, { method: 'GET' }),
  getSettings: () =>
    apiRequest('/api/v1/admin/recruitment/settings', { method: 'GET' }),
  updateSettings: (body) =>
    apiRequest('/api/v1/admin/recruitment/settings', {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  listEmployerApplications: (params = {}) =>
    apiRequest(`/api/v1/admin/recruitment/employer-applications${toQueryString(params)}`, {
      method: 'GET'
    }),
  startReviewEmployerApplication: (applicationId) =>
    apiRequest(`/api/v1/admin/recruitment/employer-applications/${applicationId}/review`, {
      method: 'PATCH'
    }),
  requestEmployerAppInfo: (applicationId, note) =>
    apiRequest(`/api/v1/admin/recruitment/employer-applications/${applicationId}/request-info`, {
      method: 'POST',
      body: JSON.stringify({ note })
    }),
  approveEmployerApplication: (applicationId, internalNote = '') =>
    apiRequest(`/api/v1/admin/recruitment/employer-applications/${applicationId}/approve`, {
      method: 'POST',
      body: JSON.stringify({ internalNote })
    }),
  rejectEmployerApplication: (applicationId, reason, internalNote = '') =>
    apiRequest(`/api/v1/admin/recruitment/employer-applications/${applicationId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason, internalNote })
    }),
  createEmployerDirectly: (body) =>
    apiRequest('/api/v1/admin/recruitment/organizations', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  setEmployerStatus: (orgId, organizationStatus, reason = '') =>
    apiRequest(`/api/v1/admin/recruitment/organizations/${orgId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ organizationStatus, reason })
    })
};

export const employerOnboardingAPI = {
  sendOtp: (body) =>
    apiRequest('/api/v1/recruitment/employer/applications/send-otp', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  verifyOtp: (body) =>
    apiRequest('/api/v1/recruitment/employer/applications/verify-otp', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  submitApplication: (body) =>
    apiRequest('/api/v1/recruitment/employer/applications', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  getApplicationStatus: (params = {}) =>
    apiRequest(`/api/v1/recruitment/employer/applications/status${toQueryString(params)}`, {
      method: 'GET'
    }),
  acceptTeamInvitation: (token) =>
    apiRequest('/api/v1/recruitment/employer/invitations/accept', {
      method: 'POST',
      body: JSON.stringify({ token })
    })
};

export const aiAPI = {
  getStatus: () => apiRequest('/api/v1/ai/status', { method: 'GET' }),

  // Student Career Coach & Study Assistant
  getCareerInsights: () => apiRequest('/api/v1/ai/career/insights', { method: 'GET' }),
  getCareerReadiness: () => apiRequest('/api/v1/ai/career/readiness', { method: 'GET' }),
  getSavedCourseRecommendations: () =>
    apiRequest('/api/v1/ai/career/recommendations?savedOnly=true', { method: 'GET' }),
  generateCourseRecommendations: (body = {}) =>
    apiRequest('/api/v1/ai/career/recommendations', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  getCourseRecommendations: (params = {}) =>
    apiRequest(`/api/v1/ai/career/recommendations${toQueryString(params)}`, { method: 'GET' }),
  listRoadmaps: () => apiRequest('/api/v1/ai/career/roadmaps', { method: 'GET' }),
  createRoadmap: (body) =>
    apiRequest('/api/v1/ai/career/roadmaps', { method: 'POST', body: JSON.stringify(body) }),
  updateRoadmapProgress: (roadmapId, body) =>
    apiRequest(`/api/v1/ai/career/roadmaps/${roadmapId}/progress`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  toggleRoadmapMilestone: (roadmapId, milestoneId, completed) =>
    apiRequest(`/api/v1/ai/career/roadmaps/${roadmapId}/milestones/${milestoneId}`, {
      method: 'PATCH',
      body: JSON.stringify({ completed })
    }),
  regenerateRoadmap: (roadmapId, body = {}) =>
    apiRequest(`/api/v1/ai/career/roadmaps/${roadmapId}/regenerate`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  archiveRoadmap: (roadmapId) =>
    apiRequest(`/api/v1/ai/career/roadmaps/${roadmapId}`, { method: 'DELETE' }),
  studyAssist: (body) =>
    apiRequest('/api/v1/ai/study/assist', { method: 'POST', body: JSON.stringify(body) }),

  // Coding Arena AI Assistant
  codingHint: (body) =>
    apiRequest('/api/v1/ai/coding/hint', { method: 'POST', body: JSON.stringify(body) }),
  codingExplainError: (body) =>
    apiRequest('/api/v1/ai/coding/explain-error', { method: 'POST', body: JSON.stringify(body) }),
  codingReview: (body) =>
    apiRequest('/api/v1/ai/coding/review', { method: 'POST', body: JSON.stringify(body) }),
  codingImprove: (body) =>
    apiRequest('/api/v1/ai/coding/improve', { method: 'POST', body: JSON.stringify(body) }),

  // Recruiter Intelligence
  recruiterSearch: (body) =>
    apiRequest('/api/v1/ai/recruiter/search', { method: 'POST', body: JSON.stringify(body) }),
  recruiterMatch: (body) =>
    apiRequest('/api/v1/ai/recruiter/match', { method: 'POST', body: JSON.stringify(body) }),
  recruiterCompare: (body) =>
    apiRequest('/api/v1/ai/recruiter/compare', { method: 'POST', body: JSON.stringify(body) }),

  // Teacher Academic Assistant
  teacherGenerateAssessment: (body) =>
    apiRequest('/api/v1/ai/teacher/generate-assessment', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  teacherPerformance: (params = {}) =>
    apiRequest(`/api/v1/ai/teacher/performance${toQueryString(params)}`, { method: 'GET' }),
  teacherAssignmentFeedback: (body) =>
    apiRequest('/api/v1/ai/teacher/assignment-feedback', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  teacherCourseAssistant: (body) =>
    apiRequest('/api/v1/ai/teacher/course-assistant', {
      method: 'POST',
      body: JSON.stringify(body)
    }),

  // Institution & Community/Admin AI
  institutionInsights: (params = {}) =>
    apiRequest(`/api/v1/ai/institution/insights${toQueryString(params)}`, { method: 'GET' }),
  institutionReport: (body) =>
    apiRequest('/api/v1/ai/institution/reports', { method: 'POST', body: JSON.stringify(body) }),
  hackathonAssistant: (body) =>
    apiRequest('/api/v1/ai/community/hackathon-assistant', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  moderationTriage: (body) =>
    apiRequest('/api/v1/ai/community/moderation-triage', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  adminUsage: (params = {}) =>
    apiRequest(`/api/v1/ai/usage${toQueryString(params)}`, { method: 'GET' }),
  adminInsights: (params = {}) =>
    apiRequest(`/api/v1/ai/admin/insights${toQueryString(params)}`, { method: 'GET' }),

  // Conversations & Feedback
  listConversations: (params = {}) =>
    apiRequest(`/api/v1/ai/conversations${toQueryString(params)}`, { method: 'GET' }),
  getConversation: (conversationId) =>
    apiRequest(`/api/v1/ai/conversations/${conversationId}`, { method: 'GET' }),
  submitFeedback: (body) =>
    apiRequest('/api/v1/ai/feedback', { method: 'POST', body: JSON.stringify(body) })
};

export const integrationsAPI = {
  listProviders: () => apiRequest('/api/v1/integrations/providers', { method: 'GET' }),
  listConnections: () => apiRequest('/api/v1/integrations/connections', { method: 'GET' }),
  getNormalizedProfile: () => apiRequest('/api/v1/integrations/normalized-profile', { method: 'GET' }),
  initiateOAuth: (provider) =>
    apiRequest(`/api/v1/integrations/oauth/${provider}/initiate`, { method: 'POST' }),
  connectCodeforces: (username) =>
    apiRequest('/api/v1/integrations/codeforces/connect', {
      method: 'POST',
      body: JSON.stringify({ username })
    }),
  connectPublicHandle: (username) =>
    apiRequest('/api/v1/integrations/codeforces/connect', {
      method: 'POST',
      body: JSON.stringify({ username })
    }),
  startHandleChallenge: () =>
    apiRequest('/api/v1/integrations/codeforces/challenge', { method: 'POST' }),
  verifyHandleOwnership: () =>
    apiRequest('/api/v1/integrations/codeforces/verify', { method: 'POST' }),
  startCodeforcesChallenge: () =>
    apiRequest('/api/v1/integrations/codeforces/challenge', { method: 'POST' }),
  verifyCodeforcesOwnership: () =>
    apiRequest('/api/v1/integrations/codeforces/verify', { method: 'POST' }),
  updateGitHubRepositories: (repoIds) =>
    apiRequest('/api/v1/integrations/github/repositories', {
      method: 'PUT',
      body: JSON.stringify({ repoIds })
    }),
  getGitHubContributions: (params = {}) =>
    apiRequest(`/api/v1/integrations/github/contributions${toQueryString(params)}`, {
      method: 'GET'
    }),
  getCodeforcesCalendar: (params = {}) =>
    apiRequest(`/api/v1/integrations/codeforces/calendar${toQueryString(params)}`, {
      method: 'GET'
    }),
  getSpaceOneCalendar: (params = {}) =>
    apiRequest(`/api/v1/integrations/spaceone/calendar${toQueryString(params)}`, {
      method: 'GET'
    }),
  upsertManualProfile: (provider, body) =>
    apiRequest(`/api/v1/integrations/manual/${provider}`, {
      method: 'PUT',
      body: JSON.stringify(body)
    }),
  updateVisibility: (provider, visibility) =>
    apiRequest(`/api/v1/integrations/${provider}/visibility`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility })
    }),
  syncProvider: (provider) =>
    apiRequest(`/api/v1/integrations/${provider}/sync`, { method: 'POST' }),
  disconnectProvider: (provider) =>
    apiRequest(`/api/v1/integrations/${provider}`, { method: 'DELETE' }),
  getProfessionalProfile: () =>
    apiRequest('/api/v1/integrations/professional-profile', { method: 'GET' }),
  updateProfessionalProfile: (body) =>
    apiRequest('/api/v1/integrations/professional-profile', {
      method: 'PUT',
      body: JSON.stringify(body)
    }),
  getLatestSkillAnalysis: () =>
    apiRequest('/api/v1/integrations/skill-intelligence/latest', { method: 'GET' }),
  getSkillAnalysisHistory: (params = {}) =>
    apiRequest(`/api/v1/integrations/skill-intelligence/history${toQueryString(params)}`, {
      method: 'GET'
    }),
  runSkillAnalysis: (body = {}) =>
    apiRequest('/api/v1/integrations/skill-intelligence/analyze', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  listRoadmaps: () => apiRequest('/api/v1/integrations/roadmaps', { method: 'GET' }),
  generateRoadmap: (body = {}) =>
    apiRequest('/api/v1/integrations/roadmaps/generate', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  updateRoadmapProgress: (roadmapId, body) =>
    apiRequest(`/api/v1/integrations/roadmaps/${roadmapId}/progress`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    })
};

export const communityAPI = {
  listPosts: (params = {}) =>
    apiRequest(`/api/v1/community/posts${toQueryString(params)}`, { method: 'GET' }),
  getPost: (postId) =>
    apiRequest(`/api/v1/community/posts/${postId}`, { method: 'GET' }),
  createPost: (body) =>
    apiRequest('/api/v1/community/posts', { method: 'POST', body: JSON.stringify(body) }),
  updatePost: (postId, body) =>
    apiRequest(`/api/v1/community/posts/${postId}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deletePost: (postId) =>
    apiRequest(`/api/v1/community/posts/${postId}`, { method: 'DELETE' }),
  addComment: (postId, body) =>
    apiRequest(`/api/v1/community/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  toggleUpvote: (postId) =>
    apiRequest(`/api/v1/community/posts/${postId}/upvote`, { method: 'POST' }),
  reportContent: (body) =>
    apiRequest('/api/v1/community/reports', { method: 'POST', body: JSON.stringify(body) }),
  listReports: (params = {}) =>
    apiRequest(`/api/v1/community/reports${toQueryString(params)}`, { method: 'GET' }),
  resolveReport: (reportId, body) =>
    apiRequest(`/api/v1/community/reports/${reportId}/resolve`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  moderatePost: (postId, body) =>
    apiRequest(`/api/v1/community/posts/${postId}/moderate`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    })
};

export const hackathonAPI = {
  list: (params = {}) =>
    apiRequest(`/api/v1/hackathons${toQueryString(params)}`, { method: 'GET' }),
  getDetail: (hackathonId) =>
    apiRequest(`/api/v1/hackathons/${hackathonId}`, { method: 'GET' }),
  create: (body) =>
    apiRequest('/api/v1/hackathons', { method: 'POST', body: JSON.stringify(body) }),
  update: (hackathonId, body) =>
    apiRequest(`/api/v1/hackathons/${hackathonId}`, { method: 'PATCH', body: JSON.stringify(body) }),
  createTeam: (hackathonId, body) =>
    apiRequest(`/api/v1/hackathons/${hackathonId}/teams`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  joinTeam: (hackathonId, body) =>
    apiRequest(`/api/v1/hackathons/${hackathonId}/teams/join`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  submitProject: (hackathonId, body) =>
    apiRequest(`/api/v1/hackathons/${hackathonId}/submissions`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  scoreSubmission: (hackathonId, submissionId, body) =>
    apiRequest(`/api/v1/hackathons/${hackathonId}/submissions/${submissionId}/score`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  postAnnouncement: (hackathonId, body) =>
    apiRequest(`/api/v1/hackathons/${hackathonId}/announcements`, {
      method: 'POST',
      body: JSON.stringify(body)
    })
};
