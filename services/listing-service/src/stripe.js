const Stripe = require('stripe');
const { CircuitBreaker } = require('./platform/circuitBreaker');
const { logger } = require('./platform/logger');

if (!process.env.STRIPE_SECRET_KEY) {
  logger.warn('stripe_unconfigured', {
    note: 'STRIPE_SECRET_KEY is not set — checkout endpoints will fail until configured on the server.',
  });
}

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '', {
  apiVersion: '2024-06-20',
  timeout: Number(process.env.STRIPE_TIMEOUT_MS || 10000),
  maxNetworkRetries: 2,
});

const stripeBreaker = new CircuitBreaker('stripe', {
  failureThreshold: 3,
  cooldownMs: 30000,
  timeoutMs: Number(process.env.STRIPE_TIMEOUT_MS || 10000),
});

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:8080';

module.exports = { stripe, stripeBreaker, FRONTEND_URL };
