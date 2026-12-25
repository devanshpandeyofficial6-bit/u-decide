const { Queue } = require('bullmq');
const { logger } = require('./platform/logger');

const QUEUE_NAME = 'molbhaav-listing-jobs';
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

let queue = null;

function getQueue() {
  if (process.env.REDIS_DISABLED === 'true') return null;
  if (!queue) {
    try {
      const url = new URL(REDIS_URL);
      queue = new Queue(QUEUE_NAME, {
        connection: {
          host: url.hostname,
          port: Number(url.port || 6379),
          password: url.password || undefined,
          maxRetriesPerRequest: null,
          enableOfflineQueue: false,
        },
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
          removeOnComplete: { age: 3600, count: 500 },
          removeOnFail: { age: 86400, count: 200 },
        },
      });
      queue.on('error', (err) => logger.debug('job_queue_error', { error: err.message }));
    } catch (err) {
      logger.warn('job_queue_init_failed', { error: err.message });
      return null;
    }
  }
  return queue;
}

async function enqueueJob(name, payload, opts = {}) {
  const q = getQueue();
  if (!q) {
    logger.info('job_inline_skip_no_redis', { job: name });
    return { queued: false, id: null };
  }
  try {
    const job = await q.add(name, payload, opts);
    logger.info('job_enqueued', { job: name, jobId: job.id });
    return { queued: true, id: job.id };
  } catch (err) {
    logger.warn('job_enqueue_failed', { job: name, error: err.message });
    return { queued: false, id: null, error: err.message };
  }
}

async function closeQueue() {
  if (queue) {
    try {
      await queue.close();
    } catch {
      // ignore
    }
    queue = null;
  }
}

module.exports = { QUEUE_NAME, getQueue, enqueueJob, closeQueue };
