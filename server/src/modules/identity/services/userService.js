const User = require('../models/User');
const { getStorageProvider } = require('../../storage/storageProvider');

const INTERNAL_AVATAR_PATH_REGEX = /^\/api\/v1\/users\/avatars\/[a-f0-9-]{16,80}$/i;

/**
 * Retrieve user profile by user ID
 */
const getUserProfile = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }
  return user;
};

const safeHttpUrl = (val) => {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim().slice(0, 500);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
};

const sanitizeStringArray = (arr, maxItems = 30, maxLen = 60) => {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    if (typeof item !== 'string') continue;
    const cleaned = item.trim().slice(0, maxLen);
    if (!cleaned) continue;
    const lower = cleaned.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(cleaned);
    if (out.length >= maxItems) break;
  }
  return out;
};

/**
 * Update permitted profile fields with strict mass-assignment protection
 */
const updateUserProfile = async (userId, updates = {}) => {
  const user = await User.findById(userId);
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }

  // Strictly permit only safe user-editable fields
  if (typeof updates.name === 'string' && updates.name.trim().length >= 2) {
    user.name = updates.name.trim();
  }

  if (typeof updates.bio === 'string') {
    user.bio = updates.bio.trim();
  }

  if (typeof updates.avatarUrl === 'string') {
    const trimmedAvatar = updates.avatarUrl.trim();
    if (!trimmedAvatar) {
      if (user.avatarStorageKey) {
        try {
          await getStorageProvider().deleteObject({ key: user.avatarStorageKey });
        } catch {
          // Non-fatal cleanup
        }
        user.avatarStorageKey = '';
      }
      user.avatarUrl = '';
    } else if (INTERNAL_AVATAR_PATH_REGEX.test(trimmedAvatar)) {
      user.avatarUrl = trimmedAvatar;
    } else {
      if (trimmedAvatar.length > 500) {
        const error = new Error('Avatar URL cannot exceed 500 characters');
        error.statusCode = 400;
        throw error;
      }
      const validatedAvatar = safeHttpUrl(trimmedAvatar);
      if (!validatedAvatar) {
        const error = new Error('Avatar URL must be a valid HTTP or HTTPS URL');
        error.statusCode = 400;
        throw error;
      }
      if (user.avatarStorageKey && user.avatarUrl !== validatedAvatar) {
        try {
          await getStorageProvider().deleteObject({ key: user.avatarStorageKey });
        } catch {
          // Non-fatal cleanup
        }
        user.avatarStorageKey = '';
      }
      user.avatarUrl = validatedAvatar;
    }
  }

  if (updates.careerProfile && typeof updates.careerProfile === 'object') {
    const cp = updates.careerProfile;
    if (!user.careerProfile) user.careerProfile = {};

    if (typeof cp.headline === 'string') {
      user.careerProfile.headline = cp.headline.trim().slice(0, 160);
    }
    if (typeof cp.location === 'string') {
      user.careerProfile.location = cp.location.trim().slice(0, 120);
    }
    if (typeof cp.phone === 'string') {
      user.careerProfile.phone = cp.phone.trim().slice(0, 40);
    }
    if (cp.graduationYear === null || cp.graduationYear === '') {
      user.careerProfile.graduationYear = null;
    } else if (cp.graduationYear !== undefined) {
      const yr = Number(cp.graduationYear);
      if (Number.isInteger(yr) && yr >= 1980 && yr <= 2040) {
        user.careerProfile.graduationYear = yr;
      }
    }
    if (cp.experienceYears !== undefined) {
      const exp = Number(cp.experienceYears);
      if (!Number.isNaN(exp) && exp >= 0 && exp <= 60) {
        user.careerProfile.experienceYears = Math.round(exp * 10) / 10;
      }
    }
    if (Array.isArray(cp.skills)) {
      user.careerProfile.skills = sanitizeStringArray(cp.skills, 40, 60);
    }
    if (Array.isArray(cp.education)) {
      user.careerProfile.education = cp.education
        .filter((item) => item && typeof item === 'object' && (item.institution || item.degree))
        .slice(0, 15)
        .map((item) => ({
          institution: String(item.institution || '').trim().slice(0, 160),
          degree: String(item.degree || '').trim().slice(0, 120),
          fieldOfStudy: String(item.fieldOfStudy || '').trim().slice(0, 120),
          startYear: Number.isInteger(Number(item.startYear)) ? Number(item.startYear) : null,
          endYear: Number.isInteger(Number(item.endYear)) ? Number(item.endYear) : null,
          grade: String(item.grade || '').trim().slice(0, 40)
        }));
    }
    if (Array.isArray(cp.experience)) {
      user.careerProfile.experience = cp.experience
        .filter((item) => item && typeof item === 'object' && (item.title || item.organization))
        .slice(0, 20)
        .map((item) => ({
          title: String(item.title || '').trim().slice(0, 140),
          organization: String(item.organization || '').trim().slice(0, 140),
          location: String(item.location || '').trim().slice(0, 120),
          startDate: String(item.startDate || '').trim().slice(0, 30),
          endDate: String(item.endDate || '').trim().slice(0, 30),
          current: Boolean(item.current),
          description: String(item.description || '').trim().slice(0, 1000)
        }));
    }
    if (Array.isArray(cp.projects)) {
      user.careerProfile.projects = cp.projects
        .filter((item) => item && typeof item === 'object' && item.title)
        .slice(0, 20)
        .map((item) => ({
          title: String(item.title || '').trim().slice(0, 140),
          description: String(item.description || '').trim().slice(0, 1200),
          techStack: sanitizeStringArray(item.techStack, 15, 40),
          repoUrl: safeHttpUrl(item.repoUrl),
          liveUrl: safeHttpUrl(item.liveUrl)
        }));
    }
    if (Array.isArray(cp.achievements)) {
      user.careerProfile.achievements = cp.achievements
        .filter((item) => item && typeof item === 'object' && item.title)
        .slice(0, 20)
        .map((item) => ({
          title: String(item.title || '').trim().slice(0, 160),
          issuer: String(item.issuer || '').trim().slice(0, 140),
          date: String(item.date || '').trim().slice(0, 40),
          description: String(item.description || '').trim().slice(0, 600)
        }));
    }
    if (Array.isArray(cp.certifications)) {
      user.careerProfile.certifications = cp.certifications
        .filter((item) => item && typeof item === 'object' && item.title)
        .slice(0, 20)
        .map((item) => ({
          title: String(item.title || '').trim().slice(0, 160),
          issuer: String(item.issuer || '').trim().slice(0, 140),
          issueDate: String(item.issueDate || '').trim().slice(0, 40),
          credentialUrl: safeHttpUrl(item.credentialUrl)
        }));
    }
  }

  await user.save();
  return user;
};

module.exports = {
  getUserProfile,
  updateUserProfile
};
