require('dotenv').config();
process.env.SERVICE_NAME = process.env.SERVICE_NAME || 'listing-worker';

const { Worker } = require('bullmq');
const { QUEUE_NAME } = require('./queue');
const { pool } = require('./db');
const { processAndStoreImage } = require('./imageProcessor');
const { cacheDelPattern } = require('./platform/redis');
const { logger } = require('./platform/logger');

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const url = new URL(REDIS_URL);

const worker = new Worker(
  QUEUE_NAME,
  async (job) => {
    logger.info('job_started', { job: job.name, jobId: job.id, attempt: job.attemptsMade + 1 });

    switch (job.name) {
      case 'process-listing-image': {
        const { listingId, base64Buffer, originalName } = job.data;
        const buf = Buffer.from(base64Buffer, 'base64');
        const { imageUrl, thumbUrl } = await processAndStoreImage(buf, originalName);
        await pool.query(
          'UPDATE listings SET image_url = $1, image_thumb_url = $2 WHERE id = $3',
          [imageUrl, thumbUrl, listingId]
        );
        await cacheDelPattern('listings:*');
        logger.info('job_image_processed', { listingId, imageUrl });
        return { imageUrl, thumbUrl };
      }

      case 'order-confirmation-notification': {
        const { sessionId, buyerId, orderCount, totalAmount } = job.data;
        // Placeholder hook for SES / Resend / Push notification provider
        logger.info('order_confirmation_dispatched', {
          sessionId,
          buyerId,
          orderCount,
          totalAmount,
        });
        return { dispatched: true };
      }

      case 'invalidate-listing-cache': {
        const deleted = await cacheDelPattern('listings:*');
        return { deleted };
      }

      default:
        logger.warn('unknown_job_type', { job: job.name });
        return { skipped: true };
    }
  },
  {
    connection: {
      host: url.hostname,
      port: Number(url.port || 6379),
      password: url.password || undefined,
      maxRetriesPerRequest: null,
    },
    concurrency: Number(process.env.WORKER_CONCURRENCY || 4),
  }
);

worker.on('completed', (job) => {
  logger.info('job_completed', { job: job.name, jobId: job.id });
});

worker.on('failed', (job, err) => {
  logger.error('job_failed', { job: job?.name, jobId: job?.id, error: err.message });
});

async function shutdown(signal) {
  logger.info('worker_shutting_down', { signal });
  await worker.close();
  await pool.end();
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

logger.info('worker_started', { queue: QUEUE_NAME });
