/**
 * Centralized AI Response Validator & Text Sanitizer
 *
 * Enforces declarative schema validation on all Gemini outputs, strips control/HTML
 * sequences, guards against unsupported score overrides, and builds the standardized
 * SpaceOne AI envelope separating `verifiedData` from `aiInsights`.
 */

const sanitizeText = (value, maxLength = 2000) => {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .replace(/\s+\n/g, '\n')
    .trim()
    .slice(0, maxLength);
};

const sanitizeStringArray = (arr, maxItems = 12, maxItemLength = 300) => {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const item of arr) {
    const clean = sanitizeText(String(item || ''), maxItemLength);
    if (clean && !out.includes(clean)) {
      out.push(clean);
    }
    if (out.length >= maxItems) break;
  }
  return out;
};

const validateValueAgainstRule = (val, rule, path) => {
  if (val === undefined || val === null) {
    if (rule.required) {
      return { ok: false, error: `Missing required field: ${path}` };
    }
    return { ok: true, value: rule.default !== undefined ? rule.default : null };
  }

  switch (rule.type) {
    case 'string': {
      if (typeof val !== 'string') {
        return { ok: false, error: `${path} must be a string` };
      }
      const clean = sanitizeText(val, rule.maxLength || 2000);
      if (rule.required && clean.length === 0) {
        return { ok: false, error: `${path} cannot be empty` };
      }
      if (Array.isArray(rule.enum) && !rule.enum.includes(clean)) {
        return { ok: false, error: `${path} has invalid enum value` };
      }
      return { ok: true, value: clean };
    }
    case 'number':
    case 'integer': {
      const num = Number(val);
      if (!Number.isFinite(num)) {
        return { ok: false, error: `${path} must be a finite number` };
      }
      if (rule.type === 'integer' && !Number.isInteger(num)) {
        return { ok: false, error: `${path} must be an integer` };
      }
      const clamped =
        rule.min !== undefined || rule.max !== undefined
          ? Math.min(rule.max ?? num, Math.max(rule.min ?? num, num))
          : num;
      return { ok: true, value: clamped };
    }
    case 'boolean': {
      return { ok: true, value: Boolean(val) };
    }
    case 'array': {
      if (!Array.isArray(val)) {
        return { ok: false, error: `${path} must be an array` };
      }
      const maxItems = rule.maxItems || 20;
      const items = [];
      for (let i = 0; i < Math.min(val.length, maxItems); i += 1) {
        const res = validateValueAgainstRule(val[i], rule.items || { type: 'string' }, `${path}[${i}]`);
        if (!res.ok) return res;
        if (res.value !== null && res.value !== '') {
          items.push(res.value);
        }
      }
      return { ok: true, value: items };
    }
    case 'object': {
      if (typeof val !== 'object' || Array.isArray(val)) {
        return { ok: false, error: `${path} must be an object` };
      }
      if (!rule.properties) {
        // Free-form string map with key/value sanitization
        const cleanMap = {};
        const entries = Object.entries(val).slice(0, rule.maxKeys || 25);
        for (const [k, v] of entries) {
          const cleanKey = sanitizeText(String(k), 80);
          if (!cleanKey) continue;
          cleanMap[cleanKey] = typeof v === 'string' ? sanitizeText(v, rule.maxValueLength || 600) : v;
        }
        return { ok: true, value: cleanMap };
      }
      const cleanObj = {};
      for (const [propKey, propRule] of Object.entries(rule.properties)) {
        const res = validateValueAgainstRule(val[propKey], propRule, `${path}.${propKey}`);
        if (!res.ok) return res;
        cleanObj[propKey] = res.value;
      }
      return { ok: true, value: cleanObj };
    }
    default:
      return { ok: true, value: val };
  }
};

/**
 * Validate raw parsed JSON output from Gemini against a declarative schema.
 * Drops unexpected fields automatically.
 */
const validateStructuredOutput = (data, schema) => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: 'AI output must be a JSON object', data: null };
  }
  if (!schema || !schema.properties) {
    return { ok: true, error: null, data };
  }
  const result = validateValueAgainstRule(data, { type: 'object', properties: schema.properties }, 'root');
  if (!result.ok) {
    return { ok: false, error: result.error, data: null };
  }
  return { ok: true, error: null, data: result.value };
};

const DEFAULT_DISCLAIMER =
  'AI-generated guidance is an interpretation of verified SpaceOne records and does not alter official grades, submission verdicts, or hiring decisions.';

const buildAiEnvelope = ({
  verifiedData,
  aiInsights = null,
  providerStatus = {},
  aiStatus = 'NOT_CONFIGURED',
  disclaimer = DEFAULT_DISCLAIMER,
  notice = ''
}) => {
  const isGeminiActive = Boolean(aiInsights && aiStatus === 'OK');
  let resolvedNotice = notice;
  if (!resolvedNotice && !isGeminiActive) {
    if (aiStatus === 'NOT_CONFIGURED') {
      resolvedNotice =
        'Gemini API key is not configured on this server. Showing verified deterministic SpaceOne analysis only.';
    } else if (aiStatus === 'DISABLED') {
      resolvedNotice = 'AI explanations are currently disabled; showing verified deterministic data only.';
    } else if (aiStatus === 'TIMEOUT' || aiStatus === 'RATE_LIMITED' || aiStatus === 'PROVIDER_ERROR') {
      resolvedNotice =
        'Gemini provider is temporarily unavailable. Verified SpaceOne facts and deterministic calculations remain intact.';
    } else if (aiStatus === 'INVALID_OUTPUT') {
      resolvedNotice =
        'Gemini output failed strict schema validation and was withheld. Verified SpaceOne metrics are displayed below.';
    }
  }

  return {
    verifiedData,
    aiInsights: isGeminiActive ? aiInsights : null,
    aiMeta: {
      provider: providerStatus.provider || 'gemini',
      model: providerStatus.model || 'gemini-2.5-flash',
      source: isGeminiActive ? 'GEMINI_HYBRID' : 'DETERMINISTIC_ONLY',
      status: aiStatus,
      generatedAt: new Date().toISOString(),
      disclaimer,
      notice: resolvedNotice
    }
  };
};

module.exports = {
  DEFAULT_DISCLAIMER,
  sanitizeText,
  sanitizeStringArray,
  validateStructuredOutput,
  buildAiEnvelope
};
