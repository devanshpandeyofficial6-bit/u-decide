const crypto = require('crypto');
const { CircuitBreaker } = require('./platform/circuitBreaker');

const cloudinaryBreaker = new CircuitBreaker('cloudinary', {
  failureThreshold: 3,
  cooldownMs: 30000,
  timeoutMs: Number(process.env.CLOUDINARY_TIMEOUT_MS || 12000),
});

const clean = (v) => {
  const s = (v || '').trim();
  return !s || /^(none|unused|disabled|null)$/i.test(s) ? '' : s;
};

function parseCloudinaryUrl(rawUrl) {
  const val = clean(rawUrl);
  if (!val) return {};
  try {
    const u = new URL(val);
    if (u.protocol !== 'cloudinary:') return {};
    return {
      cloudName: decodeURIComponent(u.hostname || ''),
      apiKey: decodeURIComponent(u.username || ''),
      apiSecret: decodeURIComponent(u.password || ''),
    };
  } catch {
    return {};
  }
}

function getConfig() {
  const fromUrl = parseCloudinaryUrl(process.env.CLOUDINARY_URL);
  const cloudName = clean(process.env.CLOUDINARY_CLOUD_NAME) || fromUrl.cloudName || '';
  const apiKey = clean(process.env.CLOUDINARY_API_KEY) || fromUrl.apiKey || '';
  const apiSecret = clean(process.env.CLOUDINARY_API_SECRET) || fromUrl.apiSecret || '';
  const folder = clean(process.env.CLOUDINARY_FOLDER) || 'udecide/listings';
  return { cloudName, apiKey, apiSecret, folder };
}

const initialCfg = getConfig();
const hasCloudinaryConfig = Boolean(
  initialCfg.cloudName && initialCfg.apiKey && initialCfg.apiSecret
);

function signParams(params, apiSecret) {
  const toSign = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '')
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return crypto.createHash('sha1').update(`${toSign}${apiSecret}`).digest('hex');
}

async function uploadWebP(publicId, buffer, filename = `${publicId}.webp`) {
  const { cloudName, apiKey, apiSecret, folder } = getConfig();
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary is not configured');
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const paramsToSign = { folder, public_id: publicId, timestamp };
  const signature = signParams(paramsToSign, apiSecret);

  const form = new FormData();
  form.append('file', new Blob([buffer], { type: 'image/webp' }), filename);
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('public_id', publicId);
  form.append('signature', signature);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;

  const result = await cloudinaryBreaker.exec(async () => {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      Number(process.env.CLOUDINARY_TIMEOUT_MS || 12000)
    );
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        body: form,
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error?.message || `Cloudinary upload failed (${res.status})`;
        throw new Error(msg);
      }
      if (!data.secure_url) {
        throw new Error('Cloudinary response missing secure_url');
      }
      return data.secure_url;
    } finally {
      clearTimeout(timer);
    }
  });

  return result;
}

module.exports = { uploadWebP, hasCloudinaryConfig, cloudinaryBreaker };
