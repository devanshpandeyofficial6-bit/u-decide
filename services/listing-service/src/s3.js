const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const multer = require('multer');
const { CircuitBreaker } = require('./platform/circuitBreaker');

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

const s3Breaker = new CircuitBreaker('aws-s3', {
  failureThreshold: 3,
  cooldownMs: 30000,
  timeoutMs: 8000,
});

const clean = (v) => {
  const s = (v || '').trim();
  return !s || /^(none|unused|disabled|null)$/i.test(s) ? '' : s;
};

const hasS3Config = Boolean(
  clean(process.env.S3_BUCKET_NAME) &&
  clean(process.env.AWS_ACCESS_KEY_ID) &&
  clean(process.env.AWS_SECRET_ACCESS_KEY)
);

const s3 = new S3Client({
  region: clean(process.env.AWS_REGION) || 'us-east-1',
  endpoint: clean(process.env.S3_ENDPOINT) || undefined,
  maxAttempts: 2,
});

async function putObject(key, buffer, contentType = 'image/webp') {
  if (!hasS3Config) {
    throw new Error('S3 is not configured');
  }
  const bucket = clean(process.env.S3_BUCKET_NAME);
  const region = clean(process.env.AWS_REGION) || 'us-east-1';
  const publicBase = clean(process.env.S3_PUBLIC_URL);

  await s3Breaker.exec(async () => {
    await s3.send(new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
      CacheControl: 'public, max-age=31536000, immutable',
    }));
  });

  if (publicBase) return `${publicBase.replace(/\/$/, '')}/${key}`;
  return `https://${bucket}.s3.${region}.amazonaws.com/${key}`;
}

// Memory storage so sharp can convert every uploaded photo to WebP before upload
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 6 * 1024 * 1024, // 6MB max
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
      return cb(new Error('Only JPEG, PNG, WebP, GIF, or AVIF images are allowed'));
    }
    cb(null, true);
  },
});

module.exports = { upload, putObject, hasS3Config, s3Breaker };
