const mongoose = require('mongoose');

/**
 * Single Authoritative Quota Ledger (one document per calendar month 'YYYY-MM').
 * activeReservations[reservationId] is the ONLY authoritative source of truth for
 * reservation state and quota counter accounting.
 */
const providerUsageSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true
    },
    month: {
      type: String,
      required: true,
      index: true
    },
    monthlyRuns: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },
    monthlySingleRuns: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },
    monthlyTestRuns: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },
    monthlySubmissionsCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },
    monthlyRunRequestsCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },
    // Count of OPEN entries in activeReservations (RESERVED | DISPATCHED | UNCERTAIN)
    inFlightCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },
    // Total keys in activeReservations (OPEN + SETTLED awaiting history projection/purge)
    ledgerEntryCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },
    days: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({})
    },
    activeReservations: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({})
    }
  },
  {
    timestamps: true,
    minimize: false,
    versionKey: false
  }
);

module.exports =
  mongoose.models.ProviderUsage || mongoose.model('ProviderUsage', providerUsageSchema);
