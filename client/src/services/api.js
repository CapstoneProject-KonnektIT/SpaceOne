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

export const setAccessToken = (token) => {
  inMemoryAccessToken = token;
};

export const getAccessToken = () => inMemoryAccessToken;

export const setActiveInstitutionHeader = (institutionId) => {
  activeInstitutionHeader = institutionId ? String(institutionId) : null;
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
  deleteInstitution: (institutionId, { reason, confirm = true, hardDelete = false }) =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason, confirm, hardDelete })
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
  activateInstitution: (institutionId, reason = '') =>
    apiRequest(`/api/v1/admin/institutions/${institutionId}/activate`, {
      method: 'POST',
      body: JSON.stringify({ reason })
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
    apiRequest(`/api/v1/admin/audit-logs${toQueryString(params)}`, { method: 'GET' })
};

export const userAPI = {
  getProfile: () => apiRequest('/api/users/me', { method: 'GET' }),
  updateProfile: (body) => apiRequest('/api/users/me', { method: 'PATCH', body: JSON.stringify(body) }),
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
    apiRequest('/api/v1/notifications/read-all', { method: 'PATCH' })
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
