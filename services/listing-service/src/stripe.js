const Stripe = require('stripe');
const { CircuitBreaker } = require('./platform/circuitBreaker');
const { logger } = require('./platform/logger');

const clean = (v) => {
  const s = (v || '').trim();
  return !s || /^(none|unused|disabled|null)$/i.test(s) ? '' : s;
};

const stripeKey = clean(process.env.STRIPE_SECRET_KEY);
const hasStripeConfig = Boolean(stripeKey);

if (!hasStripeConfig) {
  logger.warn('stripe_unconfigured', {
    note: 'STRIPE_SECRET_KEY is not set; checkout endpoints will return 503 until a payment provider is configured.',
  });
}

const stripe = hasStripeConfig
  ? new Stripe(stripeKey, {
      apiVersion: '2024-06-20',
      timeout: Number(process.env.STRIPE_TIMEOUT_MS || 10000),
      maxNetworkRetries: 2,
    })
  : null;

const stripeBreaker = new CircuitBreaker('stripe', {
  failureThreshold: 3,
  cooldownMs: 30000,
  timeoutMs: Number(process.env.STRIPE_TIMEOUT_MS || 10000),
});

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:8080';

module.exports = { stripe, stripeBreaker, hasStripeConfig, FRONTEND_URL };
