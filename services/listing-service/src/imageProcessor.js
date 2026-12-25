const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const sharp = require('sharp');
const { putObject, hasS3Config } = require('./s3');
const { uploadWebP, hasCloudinaryConfig } = require('./cloudinary');
const { logger } = require('./platform/logger');

const LOCAL_UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads');
const PUBLIC_UPLOAD_PREFIX = process.env.PUBLIC_UPLOAD_PREFIX || '/api/listings/media';

async function convertToWebP(inputBuffer, { maxWidth = 1400, quality = 82 } = {}) {
  return sharp(inputBuffer)
    .rotate() // honors EXIF orientation, strips metadata by default
    .resize({ width: maxWidth, withoutEnlargement: true })
    .webp({ quality, effort: 4 })
    .toBuffer();
}

async function saveLocal(filename, buffer) {
  await fs.mkdir(LOCAL_UPLOAD_DIR, { recursive: true });
  const target = path.join(LOCAL_UPLOAD_DIR, filename);
  await fs.writeFile(target, buffer);
  return `${PUBLIC_UPLOAD_PREFIX}/${filename}`;
}

async function processAndStoreImage(fileBuffer, originalName = 'photo') {
  const id = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  const mainKey = `listings/${id}.webp`;
  const thumbKey = `listings/${id}-thumb.webp`;
  const mainName = `${id}.webp`;
  const thumbName = `${id}-thumb.webp`;

  const [mainBuf, thumbBuf] = await Promise.all([
    convertToWebP(fileBuffer, { maxWidth: 1400, quality: 82 }),
    convertToWebP(fileBuffer, { maxWidth: 480, quality: 76 }),
  ]);

  let imageUrl = null;
  let thumbUrl = null;

  if (hasCloudinaryConfig) {
    try {
      [imageUrl, thumbUrl] = await Promise.all([
        uploadWebP(id, mainBuf, mainName),
        uploadWebP(`${id}-thumb`, thumbBuf, thumbName),
      ]);
      logger.info('image_stored_cloudinary_webp', {
        originalName,
        mainBytes: mainBuf.length,
        thumbBytes: thumbBuf.length,
      });
      return { imageUrl, thumbUrl };
    } catch (err) {
      logger.warn('cloudinary_upload_fallback', { error: err.message });
    }
  }

  if (hasS3Config) {
    try {
      [imageUrl, thumbUrl] = await Promise.all([
        putObject(mainKey, mainBuf, 'image/webp'),
        putObject(thumbKey, thumbBuf, 'image/webp'),
      ]);
      logger.info('image_stored_s3_webp', {
        originalName,
        mainBytes: mainBuf.length,
        thumbBytes: thumbBuf.length,
      });
      return { imageUrl, thumbUrl };
    } catch (err) {
      logger.warn('s3_upload_fallback_local', { error: err.message });
    }
  }

  [imageUrl, thumbUrl] = await Promise.all([
    saveLocal(mainName, mainBuf),
    saveLocal(thumbName, thumbBuf),
  ]);

  logger.info('image_stored_local_webp', {
    originalName,
    mainBytes: mainBuf.length,
    thumbBytes: thumbBuf.length,
  });

  return { imageUrl, thumbUrl };
}

module.exports = { convertToWebP, processAndStoreImage, LOCAL_UPLOAD_DIR };
