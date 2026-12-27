const sharp = require('sharp');
const { pool } = require('./db');
const { CircuitBreaker } = require('./platform/circuitBreaker');
const { logger } = require('./platform/logger');

const VALID_CATEGORIES = [
  'electronics',
  'vehicles',
  'furniture',
  'fashion',
  'books',
  'home',
  'sports',
  'other',
];
const VALID_CATEGORY_SET = new Set(VALID_CATEGORIES);

const aiBreaker = new CircuitBreaker('gemini-vision', {
  failureThreshold: 3,
  cooldownMs: 30000,
  timeoutMs: 12000,
});

const cleanEnv = (v) => {
  const s = (v || '').trim();
  return !s || /^(none|unused|disabled|null)$/i.test(s) ? '' : s;
};

const stripDashes = (text) =>
  String(text || '')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();

const roundNiceInr = (n) => {
  const val = Number(n);
  if (!Number.isFinite(val) || val <= 0) return 1000;
  if (val < 500) return Math.max(50, Math.round(val / 50) * 50);
  if (val < 5000) return Math.round(val / 100) * 100;
  if (val < 50000) return Math.round(val / 500) * 500;
  return Math.round(val / 1000) * 1000;
};

// Rich rule-based keyword dictionary for instant fallback when Gemini is unavailable or unconfigured
const KEYWORD_RULES = [
  { match: /\b(macbook|thinkpad|ideapad|pavilion|inspiron|latitude|laptop|notebook|chromebook)\b/i, category: 'electronics', title: 'Laptop', low: 15000, high: 48000, desc: 'Pre-owned laptop in working condition. Message for specs, battery health, and charger details.' },
  { match: /\b(iphone)\b/i, category: 'electronics', title: 'iPhone', low: 18000, high: 55000, desc: 'Pre-owned iPhone in good condition. Message for storage capacity, battery health, and box status.' },
  { match: /\b(pixel|galaxy|oneplus|redmi|realme|samsung|xiaomi|vivo|oppo|phone|mobile|smartphone)\b/i, category: 'electronics', title: 'Smartphone', low: 6000, high: 28000, desc: 'Well-kept smartphone in working condition. Message for RAM, storage, and accessories included.' },
  { match: /\b(ipad|tablet|tab|kindle)\b/i, category: 'electronics', title: 'Tablet', low: 8000, high: 32000, desc: 'Lightly used tablet with clear screen and smooth performance. Message for storage and case details.' },
  { match: /\b(camera|fujifilm|canon|nikon|sony|dslr|mirrorless|gopro|lens)\b/i, category: 'electronics', title: 'Camera', low: 14000, high: 45000, desc: 'Well-maintained camera ready to shoot. Message for shutter count, lens, and strap details.' },
  { match: /\b(headphones?|airpods?|earbuds?|earphones?|bose|jbl|speaker|soundbar|mic|microphone|audio)\b/i, category: 'electronics', title: 'Audio Gear', low: 1200, high: 9500, desc: 'Clean audio gear with crisp sound quality. Message for battery life and cable/box details.' },
  { match: /\b(monitor|screen|tv|television|projector)\b/i, category: 'electronics', title: 'Display Monitor', low: 4500, high: 18000, desc: 'Clear display with no dead pixels. Message for screen size, resolution, and stand details.' },
  { match: /\b(keyboard|mouse|router|webcam|hard\s?drive|ssd|charger|powerbank)\b/i, category: 'electronics', title: 'Tech Accessory', low: 600, high: 3500, desc: 'Working tech accessory in neat condition. Message to check compatibility and pickup time.' },
  { match: /\b(ps4|ps5|playstation|xbox|nintendo|switch|console|controller|gaming)\b/i, category: 'electronics', title: 'Gaming Console & Gear', low: 4500, high: 36000, desc: 'Gaming gear tested and working smoothly. Message for included controllers or titles.' },
  { match: /\b(watch|smartwatch|fitbit|apple\s?watch)\b/i, category: 'electronics', title: 'Watch', low: 1800, high: 14000, desc: 'Neat timepiece in good condition. Message for strap details, battery, and original box.' },

  { match: /\b(scooter|activa|vespa|jupiter|scooty)\b/i, category: 'vehicles', title: 'Scooter', low: 22000, high: 65000, desc: 'Well-maintained scooter with smooth ride. Message for model year, mileage, and documents.' },
  { match: /\b(bike|motorcycle|enfield|ktm|pulsar|apache|duke|yamaha|honda)\b/i, category: 'vehicles', title: 'Motorcycle', low: 35000, high: 140000, desc: 'Carefully ridden motorcycle with clean upkeep. Message for km run, service history, and RC details.' },
  { match: /\b(bicycle|cycle|mtb|hero|btwin|firefox)\b/i, category: 'vehicles', title: 'Bicycle', low: 2500, high: 12000, desc: 'Sturdy bicycle ready to ride. Message for frame size, gear count, and tire condition.' },
  { match: /\b(helmet|riding|gloves)\b/i, category: 'vehicles', title: 'Riding Helmet', low: 700, high: 3000, desc: 'Clean riding gear in safe condition. Message for size and visor details.' },
  { match: /\b(car|hatchback|sedan|suv|maruti|hyundai|tata)\b/i, category: 'vehicles', title: 'Pre-owned Car', low: 180000, high: 650000, desc: 'Well-kept car available for local inspection. Message for year, odometer, and service papers.' },

  { match: /\b(sofa|couch|loveseat|recliner)\b/i, category: 'furniture', title: 'Sofa', low: 5000, high: 22000, desc: 'Comfortable sofa in clean condition. Message for dimensions, fabric details, and pickup help.' },
  { match: /\b(desk|study\s?table|table|workstation)\b/i, category: 'furniture', title: 'Wooden Table', low: 1800, high: 8500, desc: 'Sturdy table with clean finish. Message for measurements and pickup location.' },
  { match: /\b(chair|stool|bench|ergonomic|bean\s?bag)\b/i, category: 'furniture', title: 'Chair', low: 1200, high: 7500, desc: 'Comfortable seating in solid condition. Message for height/dimension details.' },
  { match: /\b(bed|mattress|cot|frame)\b/i, category: 'furniture', title: 'Bed Frame', low: 4000, high: 18000, desc: 'Strong bed frame kept neatly indoors. Message for size (single/queen/king) and disassembly info.' },
  { match: /\b(wardrobe|almirah?|cabinet|shelf|bookshelf|rack|drawer|dresser)\b/i, category: 'furniture', title: 'Storage Cabinet', low: 2000, high: 11000, desc: 'Roomy storage piece in tidy condition. Message for exact dimensions and material.' },
  { match: /\b(lamp|lighting|mirror|vase|decor|rug|carpet|curtain|cushion)\b/i, category: 'furniture', title: 'Home Decor Piece', low: 450, high: 2800, desc: 'Stylish home piece kept in clean condition. Message for size and close-up photos.' },

  { match: /\b(jacket|coat|blazer|hoodie|sweater|cardigan|pullover)\b/i, category: 'fashion', title: 'Jacket', low: 700, high: 3200, desc: 'Clean outerwear with minimal wear. Message for size, fit, and fabric details.' },
  { match: /\b(shoes?|sneakers?|boots?|heels|sandals?|loafers?|nike|adidas|puma|vans|converse)\b/i, category: 'fashion', title: 'Footwear', low: 800, high: 4500, desc: 'Lightly worn pair kept clean. Message for UK/EU size and sole condition.' },
  { match: /\b(bag|backpack|handbag|tote|purse|wallet|luggage|suitcase)\b/i, category: 'fashion', title: 'Bag', low: 600, high: 3800, desc: 'Practical bag in good shape with clean straps and zips. Message for dimensions.' },
  { match: /\b(dress|saree|kurta|lehenga|top|shirt|tshirt|jeans|trousers?|skirt|denim)\b/i, category: 'fashion', title: 'Apparel', low: 450, high: 2500, desc: 'Well-kept clothing item, freshly cleaned. Message for exact size and measurements.' },
  { match: /\b(sunglasses|glasses|jewellery|jewelry|ring|necklace|bracelet|scarf|belt)\b/i, category: 'fashion', title: 'Accessory', low: 350, high: 2200, desc: 'Neat fashion accessory with gentle use. Message for close-up photos and pickup options.' },

  { match: /\b(books?|novels?|textbooks?|edition|ncert|jee|neet|gate|cat|upsc|comics?|manga|journal)\b/i, category: 'books', title: 'Book', low: 150, high: 900, desc: 'Clean copy with intact binding and readable pages. Message if you want to check for notes or highlights.' },

  { match: /\b(racket|racquet|badminton|tennis|cricket|bat|football|basketball|ball)\b/i, category: 'sports', title: 'Sports Equipment', low: 500, high: 3500, desc: 'Sports gear in playable condition. Message for grip, weight, and usage history.' },
  { match: /\b(yoga|mat|dumbbells?|kettlebell|gym|weights?|treadmill|roller|fitness)\b/i, category: 'sports', title: 'Fitness Gear', low: 450, high: 4000, desc: 'Clean fitness equipment ready for home workouts. Message for weight or size details.' },
  { match: /\b(guitar|piano|ukulele|violin|drums?|flute|music)\b/i, category: 'sports', title: 'Musical Instrument', low: 2000, high: 12000, desc: 'Well-kept instrument with clean sound. Message for brand details and included case.' },

  { match: /\b(kettle|blender|mixer|grinder|toaster|microwave|air\s?fryer|oven|fridge|washing|ac|fan|heater|iron|vacuum|cooker|pan|pot|mug|cup)\b/i, category: 'home', title: 'Home Appliance', low: 800, high: 7500, desc: 'Working home essential kept clean and tidy. Message for age, wattage, and pickup details.' },
];

function cleanFilenameToWords(fileName) {
  if (!fileName) return '';
  const base = String(fileName)
    .replace(/\.[^.]+$/, '') // strip extension
    .replace(/\b(IMG|DSC|DCIM|PXL|PIC|PHOTO|IMAGE|SCREENSHOT|WHATSAPP|SNAP|WA)\b/gi, ' ')
    .replace(/\b\d{4,}[-_]?\d*\b/g, ' ') // strip dates/timestamps/long numbers
    .replace(/[_-]+/g, ' ')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Discard empty or tiny junk tokens
  const words = base.split(' ').filter((w) => w.length >= 2 && !/^(copy|final|new|edit|tmp|temp|jpeg|jpg|png|webp)$/i.test(w));
  return words.slice(0, 6).join(' ');
}

function titleCase(str) {
  return str
    .split(' ')
    .filter(Boolean)
    .map((w) => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ');
}

async function getCategoryPriceHint(category) {
  if (!category || !VALID_CATEGORY_SET.has(category)) return null;
  try {
    const res = await Promise.race([
      pool.query(
        `SELECT COUNT(*)::int AS cnt,
                percentile_cont(0.5) WITHIN GROUP (ORDER BY price) AS median_price
         FROM listings
         WHERE is_sold = FALSE AND category = $1 AND price > 0`,
        [category]
      ),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 1500)),
    ]);
    const row = res.rows[0];
    if (row && row.cnt >= 3 && Number(row.median_price) > 0) {
      return Number(row.median_price);
    }
    return null;
  } catch {
    return null;
  }
}

async function analyzeRuleBased({ buffer, fileName, hint }) {
  const cleanedName = cleanFilenameToWords(fileName);
  const combinedText = [hint, cleanedName].filter(Boolean).join(' ').trim();

  let matched = null;
  for (const rule of KEYWORD_RULES) {
    if (rule.match.test(combinedText)) {
      matched = rule;
      break;
    }
  }

  // Light image metadata inspection (pure local Sharp — $0, ~15ms)
  let width = 0;
  let height = 0;
  let avgBrightness = 128;
  try {
    const img = sharp(buffer);
    const [meta, stats] = await Promise.all([img.metadata(), img.stats()]);
    width = meta.width || 0;
    height = meta.height || 0;
    const means = (stats.channels || []).slice(0, 3).map((c) => c.mean);
    if (means.length > 0) {
      avgBrightness = means.reduce((a, b) => a + b, 0) / means.length;
    }
  } catch {
    // Non-fatal
  }

  const category = matched?.category || 'other';
  const dbMedian = await getCategoryPriceHint(category);

  let title = '';
  if (hint && hint.trim().length >= 3) {
    title = titleCase(stripDashes(hint.trim())).slice(0, 80);
  } else if (cleanedName && cleanedName.length >= 3) {
    title = titleCase(cleanedName).slice(0, 80);
  } else if (matched) {
    title = matched.title;
  } else {
    title = 'Pre-owned Item';
  }

  let priceLow = matched?.low || 500;
  let priceHigh = matched?.high || 3500;
  if (dbMedian) {
    priceLow = roundNiceInr(dbMedian * 0.65);
    priceHigh = roundNiceInr(dbMedian * 1.35);
  }
  const suggestedPrice = roundNiceInr((priceLow + priceHigh) / 2);

  const photoQualityTip =
    avgBrightness < 55
      ? ' Tip: a brighter photo can help attract more offers.'
      : width > 0 && height > 0 && Math.max(width, height) < 480
      ? ' Tip: a higher-resolution photo can help build buyer trust.'
      : '';

  const description = stripDashes(
    (matched?.desc ||
      'Pre-owned item in good working condition. Share age, wear, and any included accessories so buyers can make fair offers.') +
      photoQualityTip
  ).slice(0, 500);

  return {
    title,
    category,
    description,
    suggestedPrice,
    priceLow: roundNiceInr(priceLow),
    priceHigh: roundNiceInr(priceHigh),
    source: 'smart',
    message: matched
      ? 'Starting details filled in. Adjust anything to match your item.'
      : 'Quick starting template added. Add a few words in the title to get sharper suggestions.',
  };
}

function normalizeAiPayload(parsed, fallback) {
  const rawCat = String(parsed?.category || '').trim().toLowerCase();
  const category = VALID_CATEGORY_SET.has(rawCat) ? rawCat : fallback.category;
  const title = stripDashes(parsed?.title || fallback.title).slice(0, 110);
  const description = stripDashes(parsed?.description || fallback.description).slice(0, 600);

  const parsedLow = Number(parsed?.priceLow);
  const parsedHigh = Number(parsed?.priceHigh);
  const parsedMid = Number(parsed?.suggestedPrice);

  let suggestedPrice = Number.isFinite(parsedMid) && parsedMid > 0
    ? roundNiceInr(parsedMid)
    : fallback.suggestedPrice;
  let priceLow = Number.isFinite(parsedLow) && parsedLow > 0
    ? roundNiceInr(parsedLow)
    : roundNiceInr(suggestedPrice * 0.8);
  let priceHigh = Number.isFinite(parsedHigh) && parsedHigh >= priceLow
    ? roundNiceInr(parsedHigh)
    : roundNiceInr(suggestedPrice * 1.25);

  if (suggestedPrice < priceLow || suggestedPrice > priceHigh) {
    suggestedPrice = roundNiceInr((priceLow + priceHigh) / 2);
  }

  return {
    title: title || fallback.title,
    category,
    description: description || fallback.description,
    suggestedPrice,
    priceLow,
    priceHigh,
    source: 'ai',
    message: 'Details suggested from your photo. Edit anything before publishing.',
  };
}

async function callGeminiVision({ buffer, hint }) {
  const apiKey = cleanEnv(process.env.GEMINI_API_KEY);
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY not configured');
    err.code = 'AI_UNCONFIGURED';
    throw err;
  }

  const model = cleanEnv(process.env.GEMINI_MODEL) || 'gemini-2.0-flash';

  // Resize photo to max 768px JPEG for fast, cheap multimodal inference
  const optimized = await sharp(buffer)
    .rotate()
    .resize(768, 768, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();

  const prompt = [
    'You are helping a seller list a second-hand item on an Indian local marketplace.',
    'Analyze the photo carefully and return ONLY valid JSON with these exact keys:',
    '{"title": string, "category": string, "description": string, "suggestedPrice": number, "priceLow": number, "priceHigh": number}',
    `Rules:
- category must be exactly one of: ${VALID_CATEGORIES.join(', ')}
- title: clear, concise item name (3 to 8 words, include visible brand/model only if clearly readable, no hype)
- description: 1 to 2 natural sentences describing visible item type, color/style, and inviting buyers to ask about exact condition or accessories (no markdown, no em-dashes, no hashtags)
- suggestedPrice, priceLow, priceHigh: realistic resale values in INR (whole integers) for India
- priceLow < suggestedPrice < priceHigh`,
    hint ? `Optional seller hint: "${stripDashes(hint).slice(0, 120)}"` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: 'image/jpeg',
                data: optimized.toString('base64'),
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.25,
        maxOutputTokens: 320,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const bodyText = await res.text().catch(() => '');
    const err = new Error(`Gemini HTTP ${res.status}: ${bodyText.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!rawText) {
    throw new Error('Empty response from Gemini');
  }

  // Strip optional markdown code fences just in case
  const jsonText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const parsed = JSON.parse(jsonText);
  return parsed;
}

/**
 * Analyze a listing photo:
 *  1) Tries Gemini Flash vision when GEMINI_API_KEY is configured.
 *  2) If unconfigured, rate-limited, timed out, or errored, seamlessly shifts to rule-based analysis.
 */
async function analyzeListingPhoto({ buffer, fileName = '', hint = '' }) {
  const apiKey = cleanEnv(process.env.GEMINI_API_KEY);

  if (!apiKey) {
    logger.info('listing_ai_fallback', { reason: 'unconfigured' });
    return analyzeRuleBased({ buffer, fileName, hint });
  }

  return aiBreaker.exec(
    async () => {
      const parsed = await callGeminiVision({ buffer, hint });
      const normalized = normalizeAiPayload(parsed, {
        title: cleanFilenameToWords(fileName) ? titleCase(cleanFilenameToWords(fileName)) : 'Pre-owned Item',
        category: 'other',
        description: 'Pre-owned item in good working condition. Message for exact details and pickup options.',
        suggestedPrice: 1500,
      });
      logger.info('listing_ai_success', { category: normalized.category, suggestedPrice: normalized.suggestedPrice });
      return normalized;
    },
    async (err) => {
      logger.warn('listing_ai_fallback', { reason: err?.message || 'circuit_open' });
      return analyzeRuleBased({ buffer, fileName, hint });
    }
  );
}

module.exports = { analyzeListingPhoto, aiBreaker, analyzeRuleBased };
