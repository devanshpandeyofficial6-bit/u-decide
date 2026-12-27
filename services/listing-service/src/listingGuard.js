const sharp = require('sharp');
const { pool } = require('./db');
const { logger } = require('./platform/logger');

const cleanEnv = (v) => {
  const s = (v || '').trim();
  return !s || /^(none|unused|disabled|null)$/i.test(s) ? '' : s;
};

// High-value item sanity floor checks (INR) to spot bait/too-good-to-be-true prices even on a fresh DB
const PRICE_FLOORS = [
  { match: /\b(iphone\s*(1[1-9]|pro|max)|macbook|playstation\s*5|ps5)\b/i, min: 4500, label: 'high-value electronics' },
  { match: /\b(laptop|thinkpad|ideapad|dslr|mirrorless|ipad|iphone|xbox\s*series)\b/i, min: 2500, label: 'electronics' },
  { match: /\b(car|hatchback|sedan|suv|maruti|hyundai|tata)\b/i, min: 25000, label: 'vehicles' },
  { match: /\b(scooter|activa|vespa|motorcycle|enfield|ktm|pulsar|bike)\b/i, min: 3500, label: 'two-wheelers' },
];

// Calm, natural, jargon-free safety rules for title & description
const TEXT_RULES = [
  {
    points: 40,
    reason: 'Never send an advance deposit or token payment before inspecting the item in person.',
    pattern: /\b(pay\s*(?:an?\s*)?(?:advance|token|booking)|send\s*(?:an?\s*)?(?:advance|token|booking|deposit)|advance\s*(?:payment|amount|deposit|only)|token\s*(?:money|amount)|booking\s*(?:amount|charge|fee)|transfer\s*first|pay\s*first|courier\s*(?:charge|fee)\s*first|delivery\s*fee\s*first)\b/i,
  },
  {
    points: 35,
    reason: 'Watch out for listings requesting OTPs, PINs, QR scans, or external payment links.',
    pattern: /\b(otp|cvv|upi\s*pin|mpin|scan\s*(?:this|the)?\s*qr|payment\s*link|refund\s*link|courier\s*link)\b/i,
  },
  {
    points: 30,
    reason: 'Be cautious with urgent stories asking for quick payment before a normal meetup.',
    pattern: /\b(army\s*(?:officer|transfer|posted|cantonment)|leaving\s*(?:country|india|city)\s*(?:today|tomorrow|tonight)|urgent\s*(?:sale|need\s*money|transfer)|relocating\s*urgently|first\s*pay\s*first\s*get)\b/i,
  },
  {
    points: 20,
    reason: 'For your safety, keep all communication and price offers inside U-decide chat.',
    pattern: /\b(whats\s*app|watsapp|wa\.me|telegram|t\.me|signal\s*app|dm\s*on|call\s*(?:me|only)|contact\s*outside|no\s*chat\s*only\s*call)\b|(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/i,
  },
  {
    points: 20,
    reason: 'Avoid opening shortened or unfamiliar external links included in a listing.',
    pattern: /\b(?:bit\.ly|tinyurl\.com|shorturl\.at|rb\.gy|cutt\.ly|wa\.me|t\.me)\/\S+/i,
  },
  {
    points: 18,
    reason: 'Keep payments inside U-decide rather than sending direct UPI transfers ahead of pickup.',
    pattern: /[a-z0-9._-]{2,}@(ybl|okaxis|oksbi|okicici|okhdfcbank|paytm|ibl|axl)\b/i,
  },
];

/**
 * Compute a compact 64-bit average perceptual hash (16 hex chars) using sharp.
 * Catches identical or resized/re-saved photos reused across different seller accounts ($0, ~10ms).
 */
async function computeImageHash(buffer) {
  if (!buffer || buffer.length === 0) return null;
  try {
    const raw = await sharp(buffer)
      .rotate()
      .resize(8, 8, { fit: 'fill' })
      .grayscale()
      .raw()
      .toBuffer();
    if (raw.length < 64) return null;

    let sum = 0;
    for (let i = 0; i < 64; i++) sum += raw[i];
    const avg = sum / 64;

    let bits = '';
    for (let i = 0; i < 64; i++) bits += raw[i] >= avg ? '1' : '0';

    let hex = '';
    for (let i = 0; i < 64; i += 4) {
      hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
    }
    return hex;
  } catch {
    return null;
  }
}

function classifyLevel(points) {
  if (points >= 55) return 'high';
  if (points >= 20) return 'medium';
  return 'low';
}

function mergeReasons(base, extra = []) {
  const out = [];
  for (const r of [...base, ...extra]) {
    const clean = String(r || '').trim();
    if (clean && !out.includes(clean)) out.push(clean);
  }
  return out.slice(0, 3);
}

/**
 * Pure, synchronous text & price-floor check (unit-testable with zero DB or API calls).
 */
function checkListingContent({ title = '', description = '', price = 0, categoryMedian = null }) {
  const combined = `${title}\n${description}`.trim();
  const numPrice = Number(price);
  let points = 0;
  const reasons = [];

  for (const rule of TEXT_RULES) {
    if (rule.pattern.test(combined)) {
      points += rule.points;
      reasons.push(rule.reason);
    }
  }

  // Price outlier checks
  if (Number.isFinite(numPrice) && numPrice >= 0) {
    if (numPrice === 0) {
      points += 20;
      reasons.push('Double-check the actual price directly with the seller before making plans.');
    } else if (categoryMedian && categoryMedian > 0) {
      if (numPrice < categoryMedian * 0.22) {
        points += 35;
        reasons.push('This price is much lower than similar items. Inspect carefully before paying.');
      } else if (numPrice > categoryMedian * 4.5 && numPrice >= 10000) {
        points += 15;
        reasons.push('This price is noticeably higher than similar items in this category.');
      }
    }

    // Known high-value keyword floor check (works even with few DB listings)
    for (const floor of PRICE_FLOORS) {
      if (floor.match.test(title) && numPrice > 0 && numPrice < floor.min) {
        points += 35;
        reasons.push('The asking price looks unusually low for this type of item. Verify condition and ownership in person.');
        break;
      }
    }
  }

  // Very spammy or vague title combined with missing description
  if (title.trim().length > 0 && title.trim().length <= 2 && !String(description || '').trim()) {
    points += 10;
    reasons.push('This listing has very few details. Ask the seller for clear photos and specs.');
  }

  return {
    points,
    safetyLevel: classifyLevel(points),
    safetyReasons: mergeReasons(reasons),
  };
}

/**
 * Full Layer 1 safety evaluation: content rules + Postgres category median + duplicate photo check.
 * Fast (~15-30ms), free ($0), never blocks or rejects legitimate sellers.
 */
async function evaluateListingSafety({ userId, title, description, price, category, imageBuffer }) {
  let categoryMedian = null;
  if (category) {
    try {
      const mRes = await pool.query(
        `SELECT COUNT(*)::int AS cnt,
                percentile_cont(0.5) WITHIN GROUP (ORDER BY price) AS median_price
         FROM listings
         WHERE is_sold = FALSE AND category = $1 AND price > 0`,
        [category]
      );
      if (mRes.rows[0]?.cnt >= 3 && Number(mRes.rows[0]?.median_price) > 0) {
        categoryMedian = Number(mRes.rows[0].median_price);
      }
    } catch (err) {
      logger.warn('listing_guard_median_failed', { error: err.message });
    }
  }

  const base = checkListingContent({ title, description, price, categoryMedian });
  let points = base.points;
  const extraReasons = [];

  const imageHash = await computeImageHash(imageBuffer);
  if (imageHash) {
    try {
      const dupRes = await pool.query(
        `SELECT id FROM listings WHERE image_hash = $1 AND user_id != $2 LIMIT 1`,
        [imageHash, Number(userId)]
      );
      if (dupRes.rows.length > 0) {
        points += 45;
        extraReasons.push('This photo appears very similar to another listing from a different account. Ask for a fresh live photo.');
      }
    } catch (err) {
      logger.warn('listing_guard_dup_check_failed', { error: err.message });
    }
  }

  return {
    imageHash,
    points,
    safetyLevel: classifyLevel(points),
    safetyReasons: mergeReasons(base.safetyReasons, extraReasons),
  };
}

/**
 * Optional Layer 2 check: asks Gemini Flash vision if the photo matches the listing title.
 * Runs asynchronously after publishing so posting stays instant; fails silently if unconfigured or busy.
 */
async function verifyPhotoMatchesListing({ listingId, imageBuffer, title, category, currentPoints = 0, currentReasons = [], onUpdated }) {
  const apiKey = cleanEnv(process.env.GEMINI_API_KEY);
  if (!apiKey || !imageBuffer || !title) return;

  try {
    const optimized = await sharp(imageBuffer)
      .rotate()
      .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 75 })
      .toBuffer();

    const prompt = [
      `Listing title: "${String(title).slice(0, 120)}"`,
      category ? `Category: "${String(category).slice(0, 60)}"` : '',
      'Check if this photo reasonably shows the item described above on a second-hand marketplace.',
      'Return ONLY JSON: {"matches": boolean, "isScreenshotOrStock": boolean, "note": string}',
      'Rules: set matches=false ONLY if the photo is clearly unrelated to the title (e.g., a laptop titled as a bicycle or random meme). Keep note short, polite, and free of technical jargon or em-dashes.',
    ].filter(Boolean).join('\n');

    const model = cleanEnv(process.env.GEMINI_MODEL) || 'gemini-flash-latest';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    let res;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [
              { text: prompt },
              { inline_data: { mime_type: 'image/jpeg', data: optimized.toString('base64') } },
            ],
          }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 160,
            responseMimeType: 'application/json',
          },
        }),
      });
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) return;
    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const textPart = parts.find((p) => p?.text && !p.thought) || parts.find((p) => p?.text);
    const raw = String(textPart?.text || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    if (!raw) return;

    const parsed = JSON.parse(raw);
    let nextPoints = currentPoints;
    const extra = [];

    if (parsed.matches === false) {
      nextPoints += 40;
      extra.push('The photo may not match the listing title. Ask the seller for a clear photo of the actual item.');
    } else if (parsed.isScreenshotOrStock === true) {
      nextPoints += 20;
      extra.push('This looks like a catalog or screenshot image. Ask the seller for a live photo before meeting.');
    }

    if (extra.length > 0) {
      const safetyLevel = classifyLevel(nextPoints);
      const safetyReasons = mergeReasons(currentReasons, extra);
      await pool.query(
        `UPDATE listings
         SET safety_level = $1, safety_reasons = $2::jsonb, safety_checked_at = NOW()
         WHERE id = $3`,
        [safetyLevel, JSON.stringify(safetyReasons), listingId]
      );
      if (typeof onUpdated === 'function') await onUpdated(listingId);
      logger.info('listing_guard_vision_flagged', { listingId, safetyLevel });
    }
  } catch (err) {
    logger.warn('listing_guard_vision_skipped', { listingId, error: err.message });
  }
}

module.exports = {
  computeImageHash,
  checkListingContent,
  evaluateListingSafety,
  verifyPhotoMatchesListing,
};
