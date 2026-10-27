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
  getAssignments: (courseId) =>
    apiRequest(`/api/v1/courses/${courseId}/assignments`, { method: 'GET' }),
  createAssignment: (courseId, body) =>
    apiRequest(`/api/v1/courses/${courseId}/assignments`, {
      method: 'POST',
      body: JSON.stringify(body)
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
