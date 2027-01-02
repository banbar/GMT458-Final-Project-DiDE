'use strict';

const ENVIRONMENTAL_SEVERITIES = Object.freeze(['low', 'medium', 'high']);

function normalizeEnvironmentalSeverity(value) {
  if (value != null && typeof value !== 'string') return null;
  const normalized = String(value == null ? 'medium' : value).trim().toLowerCase();
  return ENVIRONMENTAL_SEVERITIES.includes(normalized) ? normalized : null;
}

module.exports = {
  ENVIRONMENTAL_SEVERITIES,
  normalizeEnvironmentalSeverity,
};
