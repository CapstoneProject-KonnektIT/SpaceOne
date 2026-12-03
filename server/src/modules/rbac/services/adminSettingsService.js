/**
 * Admin Platform Settings & Integrations Status Service
 *
 * Persists operational platform settings in MongoDB (PlatformSetting singleton)
 * and reports strictly non-secret configuration readiness for external providers.
 * Never returns environment secrets, passwords, API keys, or private credentials.
 */

const mongoose = require('mongoose');
const PlatformSetting = require('../models/PlatformSetting');
const auditService = require('../auditService');
const oauthService = require('../../identity/services/oauthService');
const emailService = require('../../identity/services/emailService');
const { getCodingConfig } = require('../../coding/config/codingConfig');
const { getAiProviderStatus } = require('../../../services/aiProviderService');

const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const getOrCreateSettings = async () => {
  let doc = await PlatformSetting.findOne({ key: 'default' }).populate('updatedBy', 'name email');
  if (!doc) {
    doc = await PlatformSetting.create({ key: 'default' });
  }
  return doc;
};

const updatePlatformSettings = async ({ updates = {}, actor, ipAddress = '' }) => {
  const doc = await getOrCreateSettings();
  const changedFields = [];

  if (updates.platformName !== undefined) {
    if (typeof updates.platformName !== 'string' || updates.platformName.trim().length < 2) {
      throw createHttpError('platformName must be at least 2 characters', 400);
    }
    doc.platformName = updates.platformName.trim().slice(0, 120);
    changedFields.push('platformName');
  }

  if (updates.platformDescription !== undefined) {
    if (typeof updates.platformDescription !== 'string') {
      throw createHttpError('platformDescription must be a string', 400);
    }
    doc.platformDescription = updates.platformDescription.trim().slice(0, 500);
    changedFields.push('platformDescription');
  }

  for (const boolKey of ['maintenanceMode', 'registrationEnabled', 'emailVerificationRequired']) {
    if (updates[boolKey] !== undefined) {
      if (typeof updates[boolKey] !== 'boolean') {
        throw createHttpError(`${boolKey} must be a boolean`, 400);
      }
      doc[boolKey] = updates[boolKey];
      changedFields.push(boolKey);
    }
  }

  if (updates.defaultAccountPolicies && typeof updates.defaultAccountPolicies === 'object') {
    const p = updates.defaultAccountPolicies;
    if (p.allowOAuthRegistration !== undefined) {
      doc.defaultAccountPolicies.allowOAuthRegistration = Boolean(p.allowOAuthRegistration);
      changedFields.push('defaultAccountPolicies.allowOAuthRegistration');
    }
    if (p.maxActiveSessionsPerUser !== undefined) {
      const val = Number(p.maxActiveSessionsPerUser);
      if (!Number.isInteger(val) || val < 1 || val > 50) {
        throw createHttpError('maxActiveSessionsPerUser must be an integer between 1 and 50', 400);
      }
      doc.defaultAccountPolicies.maxActiveSessionsPerUser = val;
      changedFields.push('defaultAccountPolicies.maxActiveSessionsPerUser');
    }
    if (p.sessionLifetimeDays !== undefined) {
      const val = Number(p.sessionLifetimeDays);
      if (!Number.isInteger(val) || val < 1 || val > 30) {
        throw createHttpError('sessionLifetimeDays must be an integer between 1 and 30', 400);
      }
      doc.defaultAccountPolicies.sessionLifetimeDays = val;
      changedFields.push('defaultAccountPolicies.sessionLifetimeDays');
    }
  }

  if (updates.featureFlags && typeof updates.featureFlags === 'object') {
    const allowedFlags = [
      'googleOAuthEnabled',
      'githubOAuthEnabled',
      'learningEnabled',
      'assessmentsEnabled',
      'codingArenaEnabled',
      'communityEnabled',
      'hackathonsEnabled',
      'careerPassportEnabled',
      'recruitmentEnabled',
      'aiEnabled'
    ];
    for (const flag of allowedFlags) {
      if (updates.featureFlags[flag] !== undefined) {
        doc.featureFlags[flag] = Boolean(updates.featureFlags[flag]);
        changedFields.push(`featureFlags.${flag}`);
      }
    }
  }

  if (updates.aiSettings && typeof updates.aiSettings === 'object') {
    const as = updates.aiSettings;
    if (!doc.aiSettings) doc.aiSettings = {};
    for (const boolKey of [
      'enabled',
      'studentAiEnabled',
      'codingAiEnabled',
      'recruiterAiEnabled',
      'teacherAiEnabled',
      'institutionAiEnabled',
      'communityAiEnabled',
      'adminAiEnabled'
    ]) {
      if (as[boolKey] !== undefined) {
        doc.aiSettings[boolKey] = Boolean(as[boolKey]);
        changedFields.push(`aiSettings.${boolKey}`);
      }
    }
    if (as.dailyLimits && typeof as.dailyLimits === 'object') {
      if (!doc.aiSettings.dailyLimits) doc.aiSettings.dailyLimits = {};
      for (const limitKey of ['student', 'teacher', 'recruiter', 'institutionAdmin', 'platformAdmin']) {
        if (as.dailyLimits[limitKey] !== undefined) {
          const val = Number(as.dailyLimits[limitKey]);
          const maxCap = limitKey === 'platformAdmin' ? 1000 : 500;
          if (!Number.isInteger(val) || val < 1 || val > maxCap) {
            throw createHttpError(`aiSettings.dailyLimits.${limitKey} must be an integer between 1 and ${maxCap}`, 400);
          }
          doc.aiSettings.dailyLimits[limitKey] = val;
          changedFields.push(`aiSettings.dailyLimits.${limitKey}`);
        }
      }
    }
    if (as.conversationRetentionDays !== undefined) {
      const days = Number(as.conversationRetentionDays);
      if (!Number.isInteger(days) || days < 7 || days > 365) {
        throw createHttpError('aiSettings.conversationRetentionDays must be an integer between 7 and 365', 400);
      }
      doc.aiSettings.conversationRetentionDays = days;
      changedFields.push('aiSettings.conversationRetentionDays');
    }
  }

  if (updates.recruitmentSettings && typeof updates.recruitmentSettings === 'object') {
    const rs = updates.recruitmentSettings;
    if (!doc.recruitmentSettings) doc.recruitmentSettings = {};
    if (rs.requireOpportunityApproval !== undefined) {
      doc.recruitmentSettings.requireOpportunityApproval = Boolean(rs.requireOpportunityApproval);
      changedFields.push('recruitmentSettings.requireOpportunityApproval');
    }
    if (rs.aiTalentSearchEnabled !== undefined) {
      doc.recruitmentSettings.aiTalentSearchEnabled = Boolean(rs.aiTalentSearchEnabled);
      changedFields.push('recruitmentSettings.aiTalentSearchEnabled');
    }
    if (rs.maxDailyInvitationsPerOrg !== undefined) {
      const val = Number(rs.maxDailyInvitationsPerOrg);
      if (!Number.isInteger(val) || val < 1 || val > 500) {
        throw createHttpError('maxDailyInvitationsPerOrg must be an integer between 1 and 500', 400);
      }
      doc.recruitmentSettings.maxDailyInvitationsPerOrg = val;
      changedFields.push('recruitmentSettings.maxDailyInvitationsPerOrg');
    }
  }

  if (updates.notificationSettings && typeof updates.notificationSettings === 'object') {
    const n = updates.notificationSettings;
    if (n.securityAlertsEnabled !== undefined) {
      doc.notificationSettings.securityAlertsEnabled = Boolean(n.securityAlertsEnabled);
      changedFields.push('notificationSettings.securityAlertsEnabled');
    }
    if (n.adminDigestEnabled !== undefined) {
      doc.notificationSettings.adminDigestEnabled = Boolean(n.adminDigestEnabled);
      changedFields.push('notificationSettings.adminDigestEnabled');
    }
    if (n.supportEmail !== undefined) {
      doc.notificationSettings.supportEmail = String(n.supportEmail || '').trim().slice(0, 254);
      changedFields.push('notificationSettings.supportEmail');
    }
  }

  doc.updatedBy = actor._id;
  await doc.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    action: 'platform.settings.updated',
    ipAddress,
    status: 'SUCCESS',
    metadata: { changedFields }
  });

  return PlatformSetting.findById(doc._id).populate('updatedBy', 'name email');
};

const safeInspect = (fn) => {
  try {
    return { ok: true, value: fn() };
  } catch (err) {
    return { ok: false, error: err.message, code: err.code || null };
  }
};

const getIntegrationsStatus = () => {
  const google = safeInspect(() => oauthService.getGoogleConfig());
  const github = safeInspect(() => oauthService.getGitHubConfig());
  const smtp = safeInspect(() => emailService.getSmtpConfig());
  const coding = safeInspect(() => getCodingConfig());
  const aiStatus = getAiProviderStatus();

  const cloudinaryConfigured = Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );

  return {
    environment: process.env.NODE_ENV || 'development',
    secretManagementNotice:
      'Environment secrets are managed strictly on the server deployment host and are never returned to or editable from the browser.',
    integrations: [
      {
        id: 'google_oauth',
        name: 'Google OAuth 2.0',
        category: 'Authentication',
        configured: google.ok,
        status: google.ok ? 'CONFIGURED' : 'NOT_CONFIGURED',
        details: google.ok
          ? { callbackUrl: google.value.callbackUrl }
          : { reason: google.code || 'Missing credentials' }
      },
      {
        id: 'github_oauth',
        name: 'GitHub OAuth 2.0',
        category: 'Authentication',
        configured: github.ok,
        status: github.ok ? 'CONFIGURED' : 'NOT_CONFIGURED',
        details: github.ok
          ? { callbackUrl: github.value.callbackUrl }
          : { reason: github.code || 'Missing credentials' }
      },
      {
        id: 'smtp_email',
        name: 'SMTP Email Delivery (Nodemailer)',
        category: 'Communications',
        configured: smtp.ok,
        status: smtp.ok ? 'CONFIGURED' : 'NOT_CONFIGURED',
        details: smtp.ok
          ? {
              host: smtp.value.host,
              port: smtp.value.port,
              secure: smtp.value.secure,
              fromName: smtp.value.fromName,
              fromEmail: smtp.value.fromEmail
            }
          : { reason: smtp.code || 'Missing SMTP configuration' }
      },
      {
        id: 'onlinecompiler',
        name: 'OnlineCompiler.io Code Judge',
        category: 'Coding Execution',
        configured: Boolean(coding.ok && coding.value.configured && coding.value.apiKeyConfigured),
        status:
          coding.ok && coding.value.configured && coding.value.apiKeyConfigured
            ? 'CONFIGURED'
            : 'NOT_CONFIGURED',
        details: coding.ok
          ? {
              apiUrl: coding.value.apiUrl,
              monthlyQuota: coding.value.monthlyQuota,
              dailyLimit: coding.value.dailyLimit,
              timezone: coding.value.quotaTimezone
            }
          : { reason: 'Invalid coding provider config' }
      },
      {
        id: 'mongodb',
        name: 'MongoDB Database',
        category: 'Database',
        configured: mongoose.connection.readyState === 1,
        status: mongoose.connection.readyState === 1 ? 'CONNECTED' : 'DISCONNECTED',
        details: {
          readyState: mongoose.connection.readyState
        }
      },
      {
        id: 'gemini_ai',
        name: 'Google Gemini AI Intelligence',
        category: 'AI & Intelligence',
        configured: aiStatus.configured,
        status: aiStatus.configured ? 'CONFIGURED' : 'NOT_CONFIGURED',
        details: {
          provider: aiStatus.provider,
          enabled: aiStatus.enabled,
          model: aiStatus.model,
          timeoutMs: aiStatus.timeoutMs,
          mode: aiStatus.configured ? 'Gemini + Deterministic Engine' : 'Deterministic Fallback Only'
        }
      },
      {
        id: 'cloud_storage',
        name: 'Cloud Media Storage (Cloudinary / S3)',
        category: 'Storage',
        configured: cloudinaryConfigured,
        status: cloudinaryConfigured ? 'CONFIGURED' : 'NOT_CONFIGURED',
        details: {
          note: cloudinaryConfigured
            ? 'Cloudinary environment variables present'
            : 'Using URL references / local upload defaults'
        }
      }
    ]
  };
};

module.exports = {
  getOrCreateSettings,
  updatePlatformSettings,
  getIntegrationsStatus
};
