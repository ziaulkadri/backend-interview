/**
 * Simple in-memory LRU cache with TTL support
 * Reduces load on public API and improves response times
 */
class Cache {
  constructor(ttlMs = 5 * 60 * 1000) { // 5 minutes default TTL
    this.store = new Map();
    this.ttlMs = ttlMs;
  }

  /**
   * Get value from cache
   * @param {string} key - Cache key
   * @returns {any|null} Cached value or null if expired/not found
   */
  get(key) {
    if (!this.store.has(key)) {
      return null;
    }

    const { value, expiresAt } = this.store.get(key);

    // Check if expired
    if (Date.now() > expiresAt) {
      this.store.delete(key);
      return null;
    }

    // Update LRU by re-inserting
    this.store.delete(key);
    this.store.set(key, { value, expiresAt });

    return value;
  }

  /**
   * Set value in cache
   * @param {string} key - Cache key
   * @param {any} value - Value to cache
   */
  set(key, value) {
    // Remove old entry if exists (for LRU)
    if (this.store.has(key)) {
      this.store.delete(key);
    }

    const expiresAt = Date.now() + this.ttlMs;
    this.store.set(key, { value, expiresAt });

    // Simple size limit: keep only 100 most recent entries
    if (this.store.size > 100) {
      const firstKey = this.store.keys().next().value;
      this.store.delete(firstKey);
    }
  }

  /**
   * Clear all cache entries
   */
  clear() {
    this.store.clear();
  }

  /**
   * Get cache size
   */
  size() {
    return this.store.size;
  }
}

module.exports = Cache;
