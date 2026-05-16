const rateLimit = require('express-rate-limit');

/**
 * Rate limiting middleware factory
 * Prevents API abuse by limiting requests from a single IP
 */

// Main API limiter - stricter for the aggregation endpoint
const regionInsightsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // Max 30 requests per IP per 15 minutes
  message: {
    error: 'Too many requests from this IP',
    retryAfter: 'Please try again after 15 minutes',
  },
  standardHeaders: true, // Return rate limit info in `RateLimit-*` headers
  legacyHeaders: false, // Disable `X-RateLimit-*` headers
  skip: (req) => {
    // Skip rate limiting if using cached data (from caching header)
    return false;
  },
});

// Lenient limiter for health check (can be called frequently)
const healthLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 100, // Max 100 requests per IP per minute
  message: {
    error: 'Too many health check requests',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Global limiter for root endpoint (documentation)
const rootLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 60, // Max 60 requests per IP per minute
  message: {
    error: 'Too many requests',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

module.exports = {
  regionInsightsLimiter,
  healthLimiter,
  rootLimiter,
};
