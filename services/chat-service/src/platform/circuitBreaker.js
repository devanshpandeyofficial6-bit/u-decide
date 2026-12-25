const { logger } = require('./logger');
const { recordCircuitBreaker } = require('./metrics');

class CircuitBreaker {
  constructor(name, options = {}) {
    this.name = name;
    this.failureThreshold = options.failureThreshold || 5;
    this.cooldownMs = options.cooldownMs || 30000;
    this.timeoutMs = options.timeoutMs || 10000;
    this.state = 'CLOSED';
    this.failures = 0;
    this.successes = 0;
    this.openCount = 0;
    this.nextAttemptAt = 0;
    this._syncMetric();
  }

  _syncMetric() {
    recordCircuitBreaker(this.name, {
      state: this.state,
      failures: this.failures,
      successes: this.successes,
      openCount: this.openCount,
    });
  }

  getStatus() {
    if (this.state === 'OPEN' && Date.now() >= this.nextAttemptAt) {
      this.state = 'HALF_OPEN';
      this._syncMetric();
    }
    return {
      name: this.name,
      state: this.state,
      failures: this.failures,
      successes: this.successes,
      openCount: this.openCount,
    };
  }

  async exec(fn, fallback) {
    if (this.state === 'OPEN') {
      if (Date.now() < this.nextAttemptAt) {
        if (fallback) return fallback();
        const err = new Error(`Circuit breaker "${this.name}" is OPEN`);
        err.status = 503;
        err.code = 'CIRCUIT_OPEN';
        throw err;
      }
      this.state = 'HALF_OPEN';
      this._syncMetric();
    }

    let timer;
    try {
      const result = await Promise.race([
        fn(),
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            const err = new Error(`Dependency "${this.name}" timed out after ${this.timeoutMs}ms`);
            err.code = 'ETIMEDOUT';
            err.status = 504;
            reject(err);
          }, this.timeoutMs);
        }),
      ]);
      clearTimeout(timer);
      this._onSuccess();
      return result;
    } catch (err) {
      clearTimeout(timer);
      this._onFailure(err);
      if (fallback) return fallback(err);
      throw err;
    }
  }

  _onSuccess() {
    this.successes += 1;
    if (this.state === 'HALF_OPEN' || this.failures > 0) {
      logger.info('circuit_breaker_closed', { dependency: this.name });
    }
    this.failures = 0;
    this.state = 'CLOSED';
    this._syncMetric();
  }

  _onFailure(err) {
    this.failures += 1;
    if (this.state === 'HALF_OPEN' || this.failures >= this.failureThreshold) {
      this.state = 'OPEN';
      this.openCount += 1;
      this.nextAttemptAt = Date.now() + this.cooldownMs;
      logger.warn('circuit_breaker_opened', {
        dependency: this.name,
        failures: this.failures,
        cooldownMs: this.cooldownMs,
        error: err.message,
      });
    }
    this._syncMetric();
  }
}

module.exports = { CircuitBreaker };
