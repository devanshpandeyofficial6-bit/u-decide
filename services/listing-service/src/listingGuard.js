const sharp = require('sharp');
const { pool } = require('./db');
const { logger } = require('./platform/logger');

const cleanEnv = (v) => {
  const s = (v || '').trim();
  return !s || /^(none|unused|disabled|null)$/i.test(s) ? '' : s;
};

// Map common Cyrillic / Greek / full-width lookalike characters used to evade text filters
const HOMOGLYPHS = {
  '\u0430': 'a', '\u0435': 'e', '\u043e': 'o', '\u0440': 'p', '\u0441': 'c',
  '\u0443': 'y', '\u0445': 'x', '\u0456': 'i', '\u0455': 's', '\u043d': 'h',
  '\u0410': 'a', '\u0415': 'e', '\u041e': 'o', '\u0420': 'p', '\u0421': 'c',
  '\u03b1': 'a', '\u03b5': 'e', '\u03bf': 'o', '\u03c1': 'p', '\u03b9': 'i',
};

const WORD_DIGITS = {
  zero: '0', oh: '0', one: '1', two: '2', three: '3', four: '4',
  five: '5', six: '6', seven: '7', eight: '8', nine: '9',
};

/**
 * Normalize obfuscated scammer text while preserving readable context for negation checks.
 */
function normalizeText(input) {
  let s = String(input || '');
  // Remove zero-width & invisible formatting characters
  s = s.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '');
  // Fold Unicode NFKC (turns fullwidth/styled letters like "ＷｈａｔｓＡｐｐ" into ASCII)
  if (typeof s.normalize === 'function') s = s.normalize('NFKC');
  // Replace lookalike homoglyphs
  s = s.replace(/[\u0390-\u04FF]/g, (ch) => HOMOGLYPHS[ch] || ch);
  return s;
}

/**
 * Produce a de-obfuscated lowercase copy for pattern checks (collapses "o t p" -> "otp", "9 8 7 6 5..." -> "98765...").
 */
function buildScanForms(raw) {
  const clean = normalizeText(raw).toLowerCase();

  // Collapse single-letter spaced tricks like "w h a t s a p p" or "o.t.p" or "u-p-i"
  const deSpaced = clean
    .replace(/\b(?:[a-z][\s._\-]+){2,}[a-z]\b/g, (m) => m.replace(/[\s._\-]+/g, ''))
    .replace(/(?<=\d)[\s.\-_()]+(?=\d)/g, '');

  // Convert number-word phone sequences ("nine eight seven six...") into digits
  const wordDigitRun = deSpaced.replace(
    /\b(?:(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)\s+){6,}(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)\b/g,
    (m) => m.split(/\s+/).map((w) => WORD_DIGITS[w] || '').join('')
  );

  // Mild leetspeak normalization ONLY for known scam keywords (keeps URLs/emails/prices accurate)
  const deLeet = wordDigitRun
    .replace(/\bwh[a@4]ts[a@4]pp\b/g, 'whatsapp')
    .replace(/\bt[e3]l[e3]gr[a@4]m\b/g, 'telegram')
    .replace(/\b[a@4]dv[a@4]nc[e3]\b/g, 'advance')
    .replace(/\bt[o0]k[e3]n\b/g, 'token')
    .replace(/\b[o0]tp\b/g, 'otp')
    .replace(/\bup[i1!]\b/g, 'upi');

  return { clean, scan: deLeet };
}

// Negation phrases that show a seller is actually giving honest safety reassurance
const ADVANCE_NEGATION_RE = /\b(no|not|never|without|zero|avoid|don'?t|do\s*not)\s+(?:need\s+(?:any\s+)?|pay\s+(?:any\s+)?|send\s+(?:any\s+)?|ask\s+(?:for\s+)?|take\s+(?:any\s+)?|accept\s+(?:any\s+)?|any\s+)?(advance|token|booking|deposit|prepay\w*|transfer\s*first)\b/i;

// Words that indicate an accessory, part, cover, or box — exempt from high-value device price floors
const ACCESSORY_RE = /\b(case|cover|back\s*cover|glass|tempered|screen\s*guard|protector|charger|adapter|cable|wire|cord|strap|band|bag|sleeve|pouch|skin|sticker|stand|holder|mount|dock|controller|remote|keyboard|mouse|headset|earbuds?|stylus|pen|battery|spare|part|parts|replacement|board|panel|hinge|display\s*only|screen\s*only|box\s*only|empty\s*box|manual|lens\s*cap|hood|filter|tripod|helmet|gloves|jacket|keychain|toy|miniature|model|scale|diecast|replica|poster|sticker)\b/i;

// Model-specific realistic resale floors (INR) for India — ordered most specific first
const PRICE_FLOORS = [
  { match: /\b(iphone\s*(?:15|16|17)(?:\s*pro|\s*max|\s*plus)?)\b/i, min: 18000 },
  { match: /\b(iphone\s*(?:13|14)(?:\s*pro|\s*max|\s*plus)?)\b/i, min: 12000 },
  { match: /\b(iphone\s*(?:11|12)(?:\s*pro|\s*max|\s*mini)?)\b/i, min: 7000 },
  { match: /\b(macbook\s*(?:pro|air)?\s*m[1-4])\b/i, min: 22000 },
  { match: /\b(macbook)\b/i, min: 10000 },
  { match: /\b(playstation\s*5|ps5)\b/i, min: 14000 },
  { match: /\b(playstation\s*4|ps4|xbox\s*series)\b/i, min: 7000 },
  { match: /\b(airpods\s*pro)\b/i, min: 2500 },
  { match: /\b(ipad\s*(?:pro|air))\b/i, min: 10000 },
  { match: /\b(ipad)\b/i, min: 4500 },
  { match: /\b(laptop|thinkpad|ideapad|pavilion|inspiron|rog|legion|dslr|mirrorless|sony\s*a\d|canon\s*eos|fujifilm)\b/i, min: 3500 },
  { match: /\b(royal\s*enfield|ktm|duke|pulsar|apache|activa|vespa|jupiter|scooter|motorcycle)\b/i, min: 6000 },
  { match: /\b(car|hatchback|sedan|suv|maruti|hyundai|honda\s*city|tata\s*nexon)\b/i, min: 45000 },
];

// High-precision multi-category rules (grouped so distinct signal families compound accurately)
const TEXT_RULES = [
  {
    id: 'phishing',
    category: 'phishing',
    points: 45,
    reason: 'Watch out for listings asking for OTPs, PINs, QR scans, or external payment links.',
    pattern: /\b(otp|cvv|atm\s*pin|upi\s*pin|mpin|verification\s*code|scan\s*(?:this|the)?\s*qr|qr\s*(?:code\s*)?(?:to\s*)?receive|payment\s*link|refund\s*link|courier\s*link|fake\s*escrow)\b/i,
  },
  {
    id: 'advance_payment',
    category: 'payment',
    points: 42,
    negatable: true,
    reason: 'Never send an advance deposit, token amount, or courier fee before inspecting the item in person.',
    pattern: /\b(pay\s*(?:an?\s*)?(?:advance|token|booking)|send\s*(?:an?\s*)?(?:advance|token|booking|deposit)|advance\s*(?:payment|amount|deposit|only|required|needed|must)|token\s*(?:money|amount|first|required)|booking\s*(?:amount|charge|fee)|transfer\s*first|pay\s*(?:half\s*)?first|courier\s*(?:charge|fee)\s*first|delivery\s*(?:charge|fee)\s*first|shipping\s*fee\s*first|prepaid\s*only\s*before)\b/i,
  },
  {
    id: 'urgency_lure',
    category: 'urgency',
    points: 30,
    reason: 'Be cautious with urgent transfer stories asking for quick payment before a normal meetup.',
    pattern: /\b((?:army|cisf|crpf|navy|air\s*force|defence|defense|military)\s*(?:officer|transfer|posted|cantonment|personnel|quota)|airport\s*customs|customs\s*seized|leaving\s*(?:country|india|city)\s*(?:today|tomorrow|tonight)|urgent\s*(?:relocation|need\s*money|transfer)|relocating\s*(?:today|tomorrow|urgently)|first\s*pay\s*first\s*get)\b/i,
  },
  {
    id: 'off_platform_contact',
    category: 'contact',
    points: 20,
    reason: 'Keep all messages and agreed offers inside U-decide chat so your negotiation stays recorded.',
    pattern: /\b(whatsapp|watsapp|wa\.me|telegram|t\.me|signal\s*app|contact\s*outside|text\s*only\s*on|message\s*me\s*on|dm\s*me\s*on|no\s*chat\s*only\s*call|direct\s*call\s*only)\b|(?:\+?91[\s-]?)?[6-9]\d{9}\b/i,
  },
  {
    id: 'direct_upi',
    category: 'payment',
    points: 22,
    reason: 'Avoid sending direct UPI transfers ahead of meeting and inspecting the item.',
    pattern: /[a-z0-9._-]{2,}@(ybl|okaxis|oksbi|okicici|okhdfcbank|paytm|ibl|axl|upi|apl|fbl|indus)\b/i,
  },
  {
    id: 'short_link',
    category: 'link',
    points: 24,
    reason: 'Avoid opening shortened or unfamiliar external links included in a listing.',
    pattern: /\b(?:bit\.ly|tinyurl\.com|shorturl\.at|rb\.gy|cutt\.ly|is\.gd|t\.co|goo\.gl|wa\.me|t\.me)\/\S+/i,
  },
  {
    id: 'counterfeit',
    category: 'authenticity',
    points: 28,
    reason: 'This listing mentions copy or replica goods. Confirm authenticity before paying.',
    pattern: /\b(1st\s*copy|first\s*copy|master\s*copy|aaa\+?\s*replica|super\s*clone|high\s*copy|7a\s*quality|fake\s*(?:bill|box|invoice))\b/i,
  },
];

/**
 * Compute a 64-bit horizontal gradient difference hash (dHash, 16 hex chars).
 * Far more accurate than average hash under brightness changes, resizing, and JPEG re-compression.
 */
async function computeImageHash(buffer) {
  if (!buffer || buffer.length === 0) return null;
  try {
    const raw = await sharp(buffer)
      .rotate()
      .resize(9, 8, { fit: 'fill' })
      .grayscale()
      .raw()
      .toBuffer();
    if (raw.length < 72) return null;

    let bits = '';
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const left = raw[y * 9 + x];
        const right = raw[y * 9 + x + 1];
        bits += left > right ? '1' : '0';
      }
    }

    let hex = '';
    for (let i = 0; i < 64; i += 4) {
      hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
    }
    return hex;
  } catch {
    return null;
  }
}

/**
 * Hamming distance between two 16-char hex hashes (0 = identical, <= 8 = near-duplicate photo).
 */
function hashDistance(hexA, hexB) {
  if (!hexA || !hexB || hexA.length !== 16 || hexB.length !== 16) return 64;
  let dist = 0;
  for (let i = 0; i < 16; i++) {
    let x = parseInt(hexA[i], 16) ^ parseInt(hexB[i], 16);
    while (x > 0) {
      dist += x & 1;
      x >>= 1;
    }
  }
  return dist;
}

function classifyLevel(points) {
  if (points >= 55) return 'high';
  if (points >= 22) return 'medium';
  return 'low';
}

function mergeReasons(base, extra = []) {
  const out = [];
  for (const r of [...base, ...extra]) {
    const clean = String(r || '').replace(/\s*[—–]\s*/g, ', ').trim();
    if (clean && !out.includes(clean)) out.push(clean);
  }
  return out.slice(0, 3);
}

/**
 * Pure, precision-first content & price analysis (zero DB or API calls).
 */
function checkListingContent({ title = '', description = '', price = 0, categoryMedian = null, categoryQ1 = null }) {
  const rawCombined = `${title}\n${description}`.trim();
  const { clean, scan } = buildScanForms(rawCombined);
  const titleNorm = normalizeText(title).trim();
  const numPrice = Number(price);

  let points = 0;
  const reasons = [];
  const triggeredCategories = new Set();

  // Check whether seller explicitly disavows advance payment ("no advance required", "cash on pickup")
  const hasAdvanceNegation = ADVANCE_NEGATION_RE.test(clean);

  for (const rule of TEXT_RULES) {
    if (rule.negatable && hasAdvanceNegation && !/\b(send|pay|transfer)\s+(?:rs|₹|\d)/i.test(scan)) {
      continue;
    }
    if (rule.pattern.test(scan)) {
      points += rule.points;
      reasons.push(rule.reason);
      triggeredCategories.add(rule.category);
    }
  }

  // Price outlier checks with accessory exemption for high precision
  const isAccessory = ACCESSORY_RE.test(titleNorm);

  if (Number.isFinite(numPrice) && numPrice >= 0) {
    if (numPrice === 0) {
      points += 20;
      reasons.push('Double-check the actual price directly with the seller before making plans.');
      triggeredCategories.add('price');
    } else if (!isAccessory) {
      // 1) Robust category IQR / median check
      if (categoryMedian && categoryMedian > 0) {
        const lowerFence = categoryQ1 && categoryQ1 > 0 ? Math.min(categoryQ1 * 0.4, categoryMedian * 0.25) : categoryMedian * 0.22;
        if (numPrice < lowerFence) {
          points += 34;
          reasons.push('This price is much lower than similar items. Inspect carefully before paying.');
          triggeredCategories.add('price');
        } else if (numPrice > categoryMedian * 4.5 && numPrice >= 15000) {
          points += 14;
          reasons.push('This price is noticeably higher than similar items in this category.');
          triggeredCategories.add('price');
        }
      }

      // 2) Model-aware Indian resale floor sanity check
      if (!triggeredCategories.has('price')) {
        for (const floor of PRICE_FLOORS) {
          if (floor.match.test(titleNorm) && numPrice > 0 && numPrice < floor.min) {
            points += 34;
            reasons.push('The asking price looks unusually low for this model. Verify condition and ownership in person.');
            triggeredCategories.add('price');
            break;
          }
        }
      }
    }
  }

  // Spam / low-effort check (only when combined with zero description)
  if (titleNorm.length > 0 && titleNorm.length <= 2 && !String(description || '').trim()) {
    points += 12;
    reasons.push('This listing has very few details. Ask the seller for clear photos and specs.');
  }

  // Multi-signal correlation boost: distinct risk families together strongly confirm a scam
  if (triggeredCategories.size >= 2 && (triggeredCategories.has('payment') || triggeredCategories.has('phishing') || triggeredCategories.has('urgency'))) {
    points += 18;
  }

  return {
    points,
    triggeredCategories: [...triggeredCategories],
    safetyLevel: classifyLevel(points),
    safetyReasons: mergeReasons(reasons),
  };
}

/**
 * Full Layer 1 safety evaluation:
 *  - Anti-obfuscated text & negation-aware rules
 *  - Category IQR/median + model-aware accessory-exempt price floors
 *  - Near-duplicate perceptual dHash comparison (Hamming distance <= 8 across other sellers)
 *  - Seller posting velocity & exact repost checks
 */
async function evaluateListingSafety({ userId, title, description, price, category, imageBuffer }) {
  let categoryMedian = null;
  let categoryQ1 = null;

  if (category) {
    try {
      const mRes = await pool.query(
        `SELECT COUNT(*)::int AS cnt,
                percentile_cont(0.25) WITHIN GROUP (ORDER BY price) AS q1_price,
                percentile_cont(0.50) WITHIN GROUP (ORDER BY price) AS median_price
         FROM listings
         WHERE is_sold = FALSE AND category = $1 AND price > 0`,
        [category]
      );
      const row = mRes.rows[0];
      if (row?.cnt >= 4 && Number(row?.median_price) > 0) {
        categoryMedian = Number(row.median_price);
        categoryQ1 = Number(row.q1_price) || null;
      }
    } catch (err) {
      logger.warn('listing_guard_median_failed', { error: err.message });
    }
  }

  const base = checkListingContent({ title, description, price, categoryMedian, categoryQ1 });
  let points = base.points;
  const families = new Set(base.triggeredCategories);
  const extraReasons = [];

  // Perceptual near-duplicate check against other seller accounts
  const imageHash = await computeImageHash(imageBuffer);
  if (imageHash) {
    try {
      const hashRes = await pool.query(
        `SELECT id, image_hash FROM listings
         WHERE image_hash IS NOT NULL AND user_id != $1
         ORDER BY created_at DESC
         LIMIT 300`,
        [Number(userId)]
      );
      let bestDist = 64;
      for (const row of hashRes.rows) {
        const d = hashDistance(imageHash, row.image_hash);
        if (d < bestDist) bestDist = d;
        if (bestDist === 0) break;
      }
      if (bestDist <= 4) {
        points += 45;
        families.add('duplicate_photo');
        extraReasons.push('This exact photo has been used on another account. Ask the seller for a fresh live photo.');
      } else if (bestDist <= 8) {
        points += 30;
        families.add('duplicate_photo');
        extraReasons.push('A very similar photo appears on another listing. Ask for a fresh live photo before meeting.');
      }
    } catch (err) {
      logger.warn('listing_guard_dup_check_failed', { error: err.message });
    }
  }

  // Seller posting velocity & duplicate repost checks
  if (userId) {
    try {
      const velRes = await pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '10 minutes')::int AS recent_10m,
           COUNT(*) FILTER (WHERE LOWER(title) = LOWER($2) AND price = $3 AND created_at >= NOW() - INTERVAL '24 hours')::int AS exact_repost
         FROM listings
         WHERE user_id = $1`,
        [Number(userId), String(title || '').trim(), Number(price) || 0]
      );
      const v = velRes.rows[0];
      if (v?.recent_10m >= 4) {
        points += 24;
        families.add('velocity');
        extraReasons.push('This account posted several listings very quickly. Take a moment to verify details in chat.');
      } else if (v?.exact_repost >= 1) {
        points += 18;
        families.add('velocity');
        extraReasons.push('A very similar listing was posted recently by the same account.');
      }
    } catch (err) {
      logger.warn('listing_guard_velocity_failed', { error: err.message });
    }
  }

  // Final multi-signal correlation boost across all Layer 1 families
  if (families.size >= 2 && (families.has('duplicate_photo') || families.has('payment') || families.has('phishing'))) {
    points += 12;
  }

  return {
    imageHash,
    points,
    safetyLevel: classifyLevel(points),
    safetyReasons: mergeReasons(base.safetyReasons, extraReasons),
  };
}

/**
 * Optional Layer 2 vision check:
 *  - Discovers active AI Studio Gemini 3.x / latest Flash model (never stuck on retired 2.0)
 *  - Checks photo vs title consistency, stock/screenshot usage, AND text/QR/phone numbers hidden inside the photo
 *  - Confidence-gated so uncertain guesses never falsely flag honest sellers
 */
async function callVisionVerifyModel({ apiKey, model, optimizedBase64, prompt }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(endpoint, {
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
            { inline_data: { mime_type: 'image/jpeg', data: optimizedBase64 } },
          ],
        }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 220,
          responseMimeType: 'application/json',
        },
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const textPart = parts.find((p) => p?.text && !p.thought) || parts.find((p) => p?.text);
    const raw = String(textPart?.text || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    if (!raw) return null;
    return JSON.parse(raw);
  } finally {
    clearTimeout(timer);
  }
}

async function verifyPhotoMatchesListing({
  listingId,
  imageBuffer,
  title,
  category,
  currentPoints = 0,
  currentReasons = [],
  onUpdated,
}) {
  const apiKey = cleanEnv(process.env.GEMINI_API_KEY);
  if (!apiKey || !imageBuffer || !title) return;

  try {
    const optimized = await sharp(imageBuffer)
      .rotate()
      .resize(640, 640, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 78 })
      .toBuffer();
    const optimizedBase64 = optimized.toString('base64');

    const prompt = [
      `Listing title: "${String(title).slice(0, 120)}"`,
      category ? `Category: "${String(category).slice(0, 60)}"` : '',
      'Inspect this photo for buyer safety on a second-hand local marketplace.',
      'Return ONLY valid JSON with exact keys:',
      '{"matchesTitle": boolean, "confidence": number, "isStockOrScreenshot": boolean, "hasEmbeddedScamText": boolean, "embeddedContact": boolean}',
      'Rules:',
      '- confidence is 0 to 1 for how sure you are about matchesTitle.',
      '- matchesTitle=false ONLY when the photo clearly shows a completely different item than the title.',
      '- isStockOrScreenshot=true only for obvious e-commerce white-background catalog shots, phone UI screenshots, or memes.',
      '- hasEmbeddedScamText=true if the image itself shows payment QR codes, advance-pay demands, OTP requests, or urgent money text.',
      '- embeddedContact=true if a phone number, WhatsApp, Telegram, or UPI ID is written/overlaid on the photo.',
    ].filter(Boolean).join('\n');

    const envModel = cleanEnv(process.env.GEMINI_MODEL);
    const models = [];
    for (const m of [
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash',
      envModel && !/^gemini-2\.(0|5)-flash$/i.test(envModel) ? envModel : null,
      'gemini-flash-latest',
    ]) {
      if (m && !models.includes(m)) models.push(m);
    }

    let parsed = null;
    for (const model of models) {
      parsed = await callVisionVerifyModel({ apiKey, model, optimizedBase64, prompt });
      if (parsed) break;
    }
    if (!parsed) return;

    let nextPoints = currentPoints;
    const extra = [];
    const conf = Number(parsed.confidence);
    const highConf = !Number.isFinite(conf) || conf >= 0.72;

    if (parsed.matchesTitle === false && highConf) {
      nextPoints += 42;
      extra.push('The photo may not match the listing title. Ask the seller for a clear photo of the actual item.');
    } else if (parsed.isStockOrScreenshot === true && highConf) {
      nextPoints += 22;
      extra.push('This looks like a catalog or screenshot image. Ask the seller for a live photo before meeting.');
    }

    if (parsed.hasEmbeddedScamText === true) {
      nextPoints += 45;
      extra.push('This photo appears to contain payment or QR text. Avoid scanning codes or paying before inspecting the item.');
    } else if (parsed.embeddedContact === true) {
      nextPoints += 22;
      extra.push('Contact details appear inside the photo. Keep your conversation and offers inside U-decide chat.');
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
  normalizeText,
  buildScanForms,
  computeImageHash,
  hashDistance,
  checkListingContent,
  evaluateListingSafety,
  verifyPhotoMatchesListing,
};
