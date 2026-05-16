const express = require('express');
const { retryFetch } = require('../utils/retryFetch');
const Cache = require('../utils/cache');

const router = express.Router();
const cache = new Cache(); // 5 min TTL by default

const REST_COUNTRIES_API = 'https://restcountries.com/v3.1';

/**
 * Step 1: Fetch countries from regions with retry logic
 */
async function fetchRegionsData(regions) {
  const results = {};
  const errors = {};

  for (const region of regions) {
    const cacheKey = `region:${region}`;
    
    // Check cache first
    const cachedData = cache.get(cacheKey);
    if (cachedData) {
      results[region] = cachedData;
      continue;
    }

    try {
      const url = `${REST_COUNTRIES_API}/region/${region}`;
      const data = await retryFetch(url, 3, 1000);
      
      // Cache the result
      cache.set(cacheKey, data);
      results[region] = data;
    } catch (error) {
      errors[region] = error.message;
    }
  }

  return { results, errors };
}

/**
 * Step 2: Filter and group countries by currency
 */
function filterAndGroupCountries(countriesData) {
  const currencyGroups = {};
  let totalCountriesConsidered = 0;

  // Flatten all countries from all regions
  const allCountries = Object.values(countriesData).flat();

  for (const country of allCountries) {
    // Filter: population >= 5 million
    if (!country.population || country.population < 5_000_000) {
      continue;
    }

    totalCountriesConsidered++;

    // Extract currencies
    const currencies = country.currencies || {};
    const currencyCodes = Object.keys(currencies);

    if (currencyCodes.length > 0) {
      for (const currencyCode of currencyCodes) {
        if (!currencyGroups[currencyCode]) {
          currencyGroups[currencyCode] = [];
        }
        currencyGroups[currencyCode].push(country.name.common);
      }
    }
  }

  return { currencyGroups, totalCountriesConsidered };
}

/**
 * Step 3: Get top 3 countries by population and fetch their details
 */
async function getTopCountriesDetails(countriesData) {
  // Flatten and sort by population
  const allCountries = Object.values(countriesData)
    .flat()
    .filter(c => c.population && c.population >= 5_000_000)
    .sort((a, b) => b.population - a.population)
    .slice(0, 3);

  const topCountriesDetails = [];

  for (const country of allCountries) {
    try {
      // Get country code (usually 3-letter alpha code)
      const code = country.cca3; // ISO 3166-1 alpha-3
      const cacheKey = `country:${code}`;

      // Check cache first
      let countryDetails = cache.get(cacheKey);
      
      if (!countryDetails) {
        const url = `${REST_COUNTRIES_API}/alpha/${code}`;
        const data = await retryFetch(url, 3, 1000);
        countryDetails = Array.isArray(data) ? data[0] : data;
        cache.set(cacheKey, countryDetails);
      }

      // Extract required fields
      topCountriesDetails.push({
        name: countryDetails.name.common,
        population: countryDetails.population,
        borders: countryDetails.borders || [],
      });
    } catch (error) {
      // Log error but don't fail the entire request
      console.error(`Failed to fetch details for country ${country.cca3}:`, error.message);
    }
  }

  return topCountriesDetails;
}

/**
 * GET /region-insights?region=Asia,Africa
 */
router.get('/', async (req, res) => {
  try {
    const regionParam = req.query.region;

    // Validate region parameter
    if (!regionParam || typeof regionParam !== 'string') {
      return res.status(400).json({
        error: 'Missing or invalid region parameter',
        example: '/region-insights?region=Asia,Africa',
      });
    }

    // Parse regions (comma-separated)
    const regions = regionParam
      .split(',')
      .map(r => r.trim())
      .filter(r => r.length > 0);

    if (regions.length === 0) {
      return res.status(400).json({
        error: 'No valid regions provided',
      });
    }

    // Step 1: Fetch regions with retry
    const { results: countriesData, errors: fetchErrors } = await fetchRegionsData(regions);

    // Check if all regions failed
    const successfulRegions = regions.filter(r => countriesData[r]);
    if (successfulRegions.length === 0) {
      const errorMessages = Object.entries(fetchErrors)
        .map(([region, error]) => `${region}: ${error}`)
        .join('; ');
      return res.status(502).json({
        error: 'Failed to fetch data from all regions',
        details: errorMessages,
      });
    }

    // Filter only successful regions for further processing
    const successfulCountriesData = {};
    successfulRegions.forEach(r => {
      successfulCountriesData[r] = countriesData[r];
    });

    // Step 2: Filter and group
    const { currencyGroups, totalCountriesConsidered } = filterAndGroupCountries(successfulCountriesData);

    // Step 3: Get top countries details
    const topCountriesDetails = await getTopCountriesDetails(successfulCountriesData);

    // Build response
    const response = {
      regions: successfulRegions,
      totalCountriesConsidered,
      currencyGroups,
      topCountriesDetails,
    };

    // Include warnings if some regions failed
    if (Object.keys(fetchErrors).length > 0) {
      response.warnings = fetchErrors;
    }

    res.json(response);
  } catch (error) {
    console.error('Error in region-insights endpoint:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error.message,
    });
  }
});

module.exports = router;
