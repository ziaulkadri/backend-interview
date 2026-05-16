const express = require('express');
const regionInsightsRouter = require('./routes/regionInsights');
const { router: healthRouter, incrementCounter } = require('./routes/health');
const { regionInsightsLimiter, healthLimiter, rootLimiter } = require('./utils/rateLimiter');

const app = express();
const PORT = 3000;

// Middleware
app.use(express.json());

// Increment request counter for all requests (except root)
app.use((req, res, next) => {
  if (req.path !== '/' && req.path !== '/health') {
    incrementCounter(req, res, next);
  } else {
    next();
  }
});

// Routes
app.get('/', rootLimiter, (req, res) => {
  res.json({
    message: 'Country Insights Aggregator API',
    endpoints: [
      {
        method: 'GET',
        path: '/region-insights?region=Asia,Africa',
        description: 'Get aggregated country data grouped by currency with top countries details',
        rateLimit: '30 requests per 15 minutes per IP',
      },
      {
        method: 'GET',
        path: '/health',
        description: 'Health check endpoint with request count',
        rateLimit: '100 requests per 1 minute per IP',
      },
    ],
  });
});

app.use('/region-insights', regionInsightsLimiter, regionInsightsRouter);
app.use('/health', healthLimiter, healthRouter);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not found',
    path: req.path,
  });
});

// Error handler middleware
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(err.statusCode || 500).json({
    error: 'Internal server error',
    message: err.message,
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`✓ Country Insights Aggregator API running on http://localhost:${PORT}`);
  console.log(`  GET /region-insights?region=Asia,Africa - Main endpoint`);
  console.log(`  GET /health - Health check`);
});

module.exports = app;
