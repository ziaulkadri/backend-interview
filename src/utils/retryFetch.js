const axios = require('axios');

/**
 * Fetches data with exponential backoff retry logic
 * @param {string} url - The URL to fetch
 * @param {number} maxRetries - Maximum number of retry attempts (default: 3)
 * @param {number} initialDelay - Initial delay in ms (default: 1000)
 * @returns {Promise<Object>} The response data
 * @throws {Error} If all retries are exhausted
 */
async function retryFetch(url, maxRetries = 3, initialDelay = 1000) {
  let lastError;
  
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await axios.get(url, {
        timeout: 5000, // 5 second timeout per request
      });
      
      // Success on 2xx status
      if (response.status >= 200 && response.status < 300) {
        return response.data;
      }
    } catch (error) {
      lastError = error;
      
      // If this is not the last attempt, wait before retrying
      if (attempt < maxRetries) {
        // Exponential backoff: 1s, 2s, 4s
        const delay = initialDelay * Math.pow(2, attempt);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  
  // All retries exhausted
  const errorMsg = lastError?.message || 'Unknown error';
  const error = new Error(`Failed to fetch ${url} after ${maxRetries} retries: ${errorMsg}`);
  error.statusCode = 502; // Bad Gateway
  throw error;
}

module.exports = { retryFetch };
