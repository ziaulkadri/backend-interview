const express = require('express');

const router = express.Router();

// Global counter for requests served
let requestsServed = 0;

/**
 * Middleware to increment request counter
 */
function incrementCounter(req, res, next) {
  requestsServed++;
  next();
}

/**
 * GET /health
 */
router.get('/', (req, res) => {
  res.json({
    status: 'ok',
    requestsServed,
  });
});

module.exports = {
  router,
  incrementCounter,
  getRequestCount: () => requestsServed,
  resetRequestCount: () => { requestsServed = 0; },
};
