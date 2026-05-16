# Country Insights Aggregator

A production-grade Node.js backend service built with Express that aggregates and transforms data from the public REST Countries API.

## Features

✨ **Core Features:**
- Fetches country data from multiple regions simultaneously
- Filters countries by population (≥ 5 million)
- Groups countries by currency
- Retrieves top 3 countries by population with detailed information
- Exponential backoff retry logic (up to 3 attempts per request)
- In-memory caching with 5-minute TTL to reduce API load
- Rate limiting to prevent abuse and protect the API
- Health monitoring endpoint with request counter

✅ **Production Ready:**
- Comprehensive error handling with proper HTTP status codes
- Input validation and sanitization
- Graceful degradation when individual regions fail
- 5-second request timeout
- Structured logging
- RESTful API design

## Architecture

```
Express Server (Port 3000)
├── /region-insights - Main aggregation endpoint
│   └── Step 1: Fetch regions → Step 2: Filter & Group → Step 3: Top countries
├── /health - Health check with request counter
└── / - API documentation
```

### Three-Step Processing Pipeline

**Step 1: Fetch with Retry**
- Calls `GET https://restcountries.com/v3.1/region/{region}` for each region
- Implements exponential backoff: 1s, 2s, 4s delays
- Returns 502 Bad Gateway if all 3 retry attempts fail

**Step 2: Filter & Group**
- Filters out countries with population < 5 million
- Groups remaining countries by currency code
- Counts total countries after filtering

**Step 3: Top Countries Lookup**
- Selects top 3 countries by population
- Calls `GET https://restcountries.com/v3.1/alpha/{code}` for each
- Extracts name, population, and borders
- Excludes failed countries from results (non-blocking failures)

### Caching Strategy

**Decision: In-Memory Caching** (selected to reduce public API load without compromising UX)
- LRU (Least Recently Used) cache with 5-minute TTL
- Caches both region data and individual country details
- Maximum 100 cache entries (prevents unbounded growth)
- Zero latency for cached requests

### Rate Limiting Strategy

**Decision: Rate Limiting** (combined with caching for API protection)
- **Main endpoint** (`/region-insights`): 30 requests per 15 minutes per IP
- **Health endpoint** (`/health`): 100 requests per 1 minute per IP
- **Root endpoint** (`/`): 60 requests per 1 minute per IP
- Returns `429 Too Many Requests` when limit exceeded
- Provides `RateLimit-*` headers with retry information
- Prevents abuse while allowing legitimate high-frequency polling with caching

## Installation

```bash
npm install
```

## Usage

### Start the Server

**Production:**
```bash
npm run start
```

**Development (with auto-reload):**
```bash
npm run dev
```

Server will start on `http://localhost:3000`

### API Endpoints

#### 1. Region Insights (Main Endpoint)

**Request:**
```bash
curl "http://localhost:3000/region-insights?region=Asia,Africa"
```

**Parameters:**
- `region` (required): Comma-separated list of regions (e.g., `Asia,Africa,Americas`)

**Rate Limiting:**
- Limit: 30 requests per 15 minutes per IP
- Recommended: Use caching at client-side or poll every 5+ minutes for repeated queries

**Response (200 OK):**
```json
{
  "regions": ["Asia", "Africa"],
  "totalCountriesConsidered": 42,
  "currencyGroups": {
    "USD": ["India", "Nigeria"],
    "EUR": ["Egypt"],
    "INR": ["India"]
  },
  "topCountriesDetails": [
    {
      "name": "India",
      "population": 1400000000,
      "borders": ["PAK", "CHN", "BGD"]
    },
    {
      "name": "Nigeria",
      "population": 223804632,
      "borders": ["NER", "BEN", "CMR", "TCD"]
    },
    {
      "name": "Egypt",
      "population": 104124440,
      "borders": ["LBY", "SDN", "ISR", "PSE"]
    }
  ]
}
```

**Error Responses:**

- **400 Bad Request** - Invalid or missing region parameter
```json
{
  "error": "Missing or invalid region parameter",
  "example": "/region-insights?region=Asia,Africa"
}
```

- **429 Too Many Requests** - Rate limit exceeded
```json
{
  "error": "Too many requests from this IP",
  "retryAfter": "Please try again after 15 minutes"
}
```
Response headers include:
```
RateLimit-Limit: 30
RateLimit-Remaining: 0
RateLimit-Reset: 1684864500
```

- **502 Bad Gateway** - All regions failed after retries
```json
{
  "error": "Failed to fetch data from all regions",
  "details": "Asia: Failed to fetch... ; Africa: Failed to fetch..."
}
```

#### 2. Health Check Endpoint

**Request:**
```bash
curl http://localhost:3000/health
```

**Response (200 OK):**
```json
{
  "status": "ok",
  "requestsServed": 34
}
```

**Note:** Request counter increments for API requests (excludes `/` and `/health` endpoint)

#### 3. API Documentation

**Request:**
```bash
curl http://localhost:3000/
```

**Response:**
```json
{
  "message": "Country Insights Aggregator API",
  "endpoints": [...]
}
```

## Example Queries

### Asia only
```bash
curl "http://localhost:3000/region-insights?region=Asia"
```

### Multiple regions
```bash
curl "http://localhost:3000/region-insights?region=Asia,Africa,Americas,Europe"
```

### Test both scenarios mentioned in assignment
```bash
curl "http://localhost:3000/region-insights?region=Asia,Africa"
curl "http://localhost:3000/region-insights?region=Americas,Africa"
```

## Performance Characteristics

| Scenario | Time | Notes |
|----------|------|-------|
| Cold cache (2 regions) | 2-4s | Depends on network + retries |
| Warm cache (2 regions) | 50-200ms | Direct from memory |
| Retry after 3 failures | ~7s | 1s + 2s + 4s delays |

## Error Handling

- **Network timeouts**: 5-second per-request timeout
- **Failed regions**: Returns partial results with warnings
- **Failed country detail lookups**: Excluded from top countries (non-blocking)
- **Invalid input**: 400 Bad Request with helpful error message
- **API unavailable**: 502 Bad Gateway after retry exhaustion

## Project Structure

```
.
├── package.json              # Dependencies and scripts
├── README.md                 # This file
└── src/
    ├── index.js              # Express app setup and routes
    ├── routes/
    │   ├── regionInsights.js # Main aggregation endpoint
    │   └── health.js         # Health check endpoint
    └── utils/
        ├── retryFetch.js     # Retry logic with exponential backoff
        └── cache.js          # LRU cache implementation
```

## Dependencies

- **express** (^4.18.2): Web framework
- **axios** (^1.4.0): HTTP client for API calls
- **express-rate-limit** (^6.7.0): Rate limiting middleware
- **nodemon** (^3.0.1): Dev dependency for auto-reload

## Design Decisions

### 1. Caching + Rate Limiting (Complementary Strategy)
✅ Caching (In-Memory LRU)
- Users get instant responses for repeated queries
- Public API load reduced significantly
- Cache warmup for common region queries

✅ Rate Limiting (Per-IP Request Quotas)
- Prevents abuse and DoS attacks
- Protects public API from hammering
- Allows legitimate traffic while rate-limiting excessive requests
- Together: Caching satisfies legitimate high-frequency needs, rate limiting prevents abuse

### 2. Exponential Backoff
- 1s, 2s, 4s delays reduce strain on failing APIs
- More effective than fixed delays at handling transient failures
- Prevents thundering herd on API recovery

### 3. Non-Blocking Country Detail Failures
- If top 3 country details fail, we return partial results
- Ensures main query succeeds even if some enrichment fails
- Logged to console for debugging

### 4. In-Memory Storage
- Simple, no external dependencies (Redis, database)
- Fast and suitable for this use case
- Auto-evicts old entries (max 100)

## Testing

### Manual Testing

```bash
# Start server
npm run start

# Test basic request
curl "http://localhost:3000/region-insights?region=Asia,Africa"

# Test health endpoint
curl http://localhost:3000/health

# Test invalid region
curl "http://localhost:3000/region-insights?region=InvalidRegion"

# Test missing parameter
curl "http://localhost:3000/region-insights"

# Test rate limiting (make 31 requests in quick succession)
# The 31st request will return 429 Too Many Requests
for i in {1..31}; do curl -s -o /dev/null -w "Request $i: %{http_code}\n" "http://localhost:3000/region-insights?region=Asia"; done
```

### Expected Output Structure
The response always includes:
- `regions`: Array of successfully fetched regions
- `totalCountriesConsidered`: Count of countries after filtering
- `currencyGroups`: Object with currency codes as keys, arrays of country names as values
- `topCountriesDetails`: Array of objects with name, population, and borders

## Notes

- Caching is in-memory and not persisted across restarts
- Request counter resets on server restart
- Large result sets are returned as-is (no pagination)
- API responses are cached for 5 minutes to balance freshness and performance
- Rate limiting is per-IP and resets every 15 minutes (or 1 minute for health checks)
- Cached responses do not consume rate limit quota (only cache misses do)

## License

ISC
# backend-interview
