/**
 * Professional Profile Service (Career Passport USER_PROVIDED + LinkedIn OAUTH_PROFILE)
 *
 * Maintains backward compatibility with existing `User.careerProfile` records while storing
 * normalized career sections inside the dedicated `ProfessionalProfile` collection.
 */

const User = require('../../identity/models/User');
const { ProfessionalProfile } = require('../models');
const { PROVENANCE, createHttpError } = require('../utils/provenance');
const { isSafePublicHttpUrl } = require('../utils/urlValidator');
const { emitActivity } = require('../../../events');

const sanitizeUrlField = (val) => {
  const clean = String(val || '').trim().slice(0, 400);
  if (!clean) return '';
  return isSafePublicHttpUrl(clean) ? clean : '';
};

const getProfessionalProfile = async (userId) => {
  const [pp, user] = await Promise.all([
    ProfessionalProfile.findOne({ userId }).lean(),
    User.findById(userId).select('careerProfile name avatarUrl bio').lean()
  ]);

  if (!user) {
    throw createHttpError('User account not found', 404, 'USER_NOT_FOUND');
  }

  const cp = user.careerProfile || {};
  if (pp) {
    return {
      ...pp,
      provenance: pp.provenance || PROVENANCE.USER_PROVIDED
    };
  }

  // Fallback seamless projection for existing accounts that have User.careerProfile only
  return {
    userId: String(userId),
    headline: cp.headline || '',
    summary: user.bio || '',
    location: cp.location || '',
    careerGoals: cp.careerGoals || '',
    graduationYear: cp.graduationYear ?? null,
    experienceYears: Number(cp.experienceYears) || 0,
    skills: Array.isArray(cp.skills) ? cp.skills : [],
    education: (cp.education || []).map((e) => ({ ...e, provenance: PROVENANCE.USER_PROVIDED })),
    experience: (cp.experience || []).map((e) => ({ ...e, provenance: PROVENANCE.USER_PROVIDED })),
    certifications: (cp.certifications || []).map((c) => ({ ...c, provenance: PROVENANCE.USER_PROVIDED })),
    projects: (cp.projects || []).map((p) => ({ ...p, provenance: PROVENANCE.USER_PROVIDED })),
    achievements: (cp.achievements || []).map((a) => ({ ...a, provenance: PROVENANCE.USER_PROVIDED })),
    linkedinBasics: { connected: false, provenance: PROVENANCE.OAUTH_PROFILE },
    provenance: PROVENANCE.USER_PROVIDED
  };
};

const sanitizeArrayItems = (arr, mapper, max = 25) =>
  Array.isArray(arr) ? arr.slice(0, max).map(mapper).filter(Boolean) : undefined;

const updateProfessionalProfile = async ({ userId, payload = {} }) => {
  const existing = await getProfessionalProfile(userId);

  const nextFields = {
    headline:
      payload.headline !== undefined ? String(payload.headline || '').trim().slice(0, 180) : existing.headline || '',
    summary:
      payload.summary !== undefined ? String(payload.summary || '').trim().slice(0, 1200) : existing.summary || '',
    location:
      payload.location !== undefined ? String(payload.location || '').trim().slice(0, 120) : existing.location || '',
    careerGoals:
      payload.careerGoals !== undefined
        ? String(payload.careerGoals || '').trim().slice(0, 300)
        : existing.careerGoals || '',
    graduationYear:
      payload.graduationYear !== undefined
        ? payload.graduationYear === null || payload.graduationYear === ''
          ? null
          : Math.min(2045, Math.max(1970, Number(payload.graduationYear) || 2026))
        : existing.graduationYear ?? null,
    experienceYears:
      payload.experienceYears !== undefined
        ? Math.min(60, Math.max(0, Number(payload.experienceYears) || 0))
        : Number(existing.experienceYears) || 0,
    skills:
      Array.isArray(payload.skills)
        ? [...new Set(payload.skills.map((s) => String(s || '').trim().slice(0, 60)).filter(Boolean))].slice(0, 40)
        : existing.skills || [],
    education:
      sanitizeArrayItems(payload.education, (e) => ({
        institution: String(e?.institution || '').trim().slice(0, 160),
        degree: String(e?.degree || '').trim().slice(0, 120),
        fieldOfStudy: String(e?.fieldOfStudy || '').trim().slice(0, 120),
        startYear: e?.startYear ? Number(e.startYear) : null,
        endYear: e?.endYear ? Number(e.endYear) : null,
        grade: String(e?.grade || '').trim().slice(0, 40),
        provenance: PROVENANCE.USER_PROVIDED
      })) ?? existing.education ?? [],
    experience:
      sanitizeArrayItems(payload.experience, (e) => ({
        title: String(e?.title || '').trim().slice(0, 140),
        organization: String(e?.organization || '').trim().slice(0, 160),
        location: String(e?.location || '').trim().slice(0, 120),
        startDate: String(e?.startDate || '').trim().slice(0, 40),
        endDate: String(e?.endDate || '').trim().slice(0, 40),
        current: Boolean(e?.current),
        description: String(e?.description || '').trim().slice(0, 1000),
        provenance: PROVENANCE.USER_PROVIDED
      })) ?? existing.experience ?? [],
    certifications:
      sanitizeArrayItems(payload.certifications, (c) => ({
        title: String(c?.title || '').trim().slice(0, 160),
        issuer: String(c?.issuer || '').trim().slice(0, 140),
        issueDate: String(c?.issueDate || '').trim().slice(0, 40),
        credentialUrl: sanitizeUrlField(c?.credentialUrl),
        provenance: PROVENANCE.USER_PROVIDED
      })) ?? existing.certifications ?? [],
    projects:
      sanitizeArrayItems(payload.projects, (p) => ({
        title: String(p?.title || '').trim().slice(0, 160),
        description: String(p?.description || '').trim().slice(0, 1200),
        techStack: Array.isArray(p?.techStack)
          ? p.techStack.map((t) => String(t || '').trim().slice(0, 50)).filter(Boolean).slice(0, 15)
          : [],
        repoUrl: sanitizeUrlField(p?.repoUrl),
        liveUrl: sanitizeUrlField(p?.liveUrl),
        provenance: PROVENANCE.USER_PROVIDED
      })) ?? existing.projects ?? [],
    achievements:
      sanitizeArrayItems(payload.achievements, (a) => ({
        title: String(a?.title || '').trim().slice(0, 160),
        issuer: String(a?.issuer || '').trim().slice(0, 120),
        date: String(a?.date || '').trim().slice(0, 40),
        description: String(a?.description || '').trim().slice(0, 600),
        provenance: PROVENANCE.USER_PROVIDED
      })) ?? existing.achievements ?? [],
    provenance: PROVENANCE.USER_PROVIDED
  };

  const updated = await ProfessionalProfile.findOneAndUpdate(
    { userId },
    { $set: nextFields },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  ).lean();

  // Keep User.careerProfile synchronized for backward compatibility across existing modules
  await User.findByIdAndUpdate(userId, {
    $set: {
      'careerProfile.headline': nextFields.headline,
      'careerProfile.location': nextFields.location,
      'careerProfile.graduationYear': nextFields.graduationYear,
      'careerProfile.experienceYears': nextFields.experienceYears,
      'careerProfile.skills': nextFields.skills,
      'careerProfile.education': nextFields.education.map(({ provenance, ...rest }) => rest),
      'careerProfile.experience': nextFields.experience.map(({ provenance, ...rest }) => rest),
      'careerProfile.certifications': nextFields.certifications.map(({ provenance, ...rest }) => rest),
      'careerProfile.projects': nextFields.projects.map(({ provenance, ...rest }) => rest),
      'careerProfile.achievements': nextFields.achievements.map(({ provenance, ...rest }) => rest)
    }
  });

  emitActivity('passport.professional_profile.updated', {
    userId: String(userId)
  });

  return updated;
};

module.exports = {
  getProfessionalProfile,
  updateProfessionalProfile
};
