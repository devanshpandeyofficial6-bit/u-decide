const dns = require('dns');
const sharp = require('sharp');
const { pool } = require('./db');
const { CircuitBreaker } = require('./platform/circuitBreaker');
const { logger } = require('./platform/logger');

// Prevent Node 20+ Alpine Docker IPv6 stalls when contacting Google APIs
try {
  if (typeof dns.setDefaultResultOrder === 'function') {
    dns.setDefaultResultOrder('ipv4first');
  }
} catch {
  // ignore
}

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
  failureThreshold: 4,
  cooldownMs: 20000,
  timeoutMs: 28000,
});

// Track safe, non-secret runtime diagnostics for /health/ready
const aiDiagnostics = {
  activeModel: null,
  activeProvider: null,
  lastSource: null,
  lastError: null,
  lastStatus: null,
  lastAttempts: [],
  lastCheckedAt: null,
};

let cachedWorkingTarget = null; // { provider: 'aistudio' | 'vertex', model: string }
let cachedDiscoveredModels = null;
let cachedDiscoveredAt = 0;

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

function titleCase(str) {
  return String(str || '')
    .split(/\s+/)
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

/**
 * Rule-based fallback: NEVER dumps raw filenames into the title!
 * Uses only the seller's typed title hint or recognized item keywords.
 */
async function analyzeRuleBased({ buffer, fileName, hint }) {
  const hintText = stripDashes(hint || '').trim();
  const baseName = String(fileName || '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');

  // Only match actual product keywords from hint (preferred) or filename — never copy raw filename!
  const matched =
    (hintText && KEYWORD_RULES.find((r) => r.match.test(hintText))) ||
    KEYWORD_RULES.find((r) => r.match.test(baseName)) ||
    null;

  let width = 0;
  let height = 0;
  let avgBrightness = 128;
  try {
    const img = sharp(buffer);
    const [meta, stats] = await Promise.all([img.metadata(), img.stats()]);
    width = meta.width || 0;
    height = meta.height || 0;
    const means = (stats.channels || []).slice(0, 3).map((c) => c.mean);
    if (means.length > 0) avgBrightness = means.reduce((a, b) => a + b, 0) / means.length;
  } catch {
    // Non-fatal
  }

  const category = matched?.category || (hintText ? 'other' : '');
  const dbMedian = category ? await getCategoryPriceHint(category) : null;

  // Never fill junk filenames as the title! Only fill when user typed a hint or we matched a real object keyword.
  const title = hintText.length >= 3
    ? titleCase(hintText).slice(0, 80)
    : matched
    ? matched.title
    : '';

  let priceLow = matched?.low || 0;
  let priceHigh = matched?.high || 0;
  if (dbMedian) {
    priceLow = roundNiceInr(dbMedian * 0.65);
    priceHigh = roundNiceInr(dbMedian * 1.35);
  }
  const suggestedPrice = priceLow && priceHigh ? roundNiceInr((priceLow + priceHigh) / 2) : '';

  const photoQualityTip =
    avgBrightness < 55
      ? ' Tip: a brighter photo can help attract more offers.'
      : width > 0 && height > 0 && Math.max(width, height) < 480
      ? ' Tip: a higher-resolution photo can help build buyer trust.'
      : '';

  const description = matched
    ? stripDashes(matched.desc + photoQualityTip).slice(0, 500)
    : photoQualityTip.trim();

  return {
    title,
    category,
    description,
    suggestedPrice,
    priceLow: priceLow ? roundNiceInr(priceLow) : 0,
    priceHigh: priceHigh ? roundNiceInr(priceHigh) : 0,
    source: 'smart',
    message: matched
      ? 'Suggested starting details filled in. Edit anything before publishing.'
      : 'Photo ready. Visual recognition is temporarily busy, so enter a short title or tap Auto-fill again.',
  };
}

function extractJsonObject(rawText) {
  const cleaned = String(rawText || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Could not parse JSON from vision model');
  }
}

function normalizeAiPayload(parsed) {
  const rawCat = String(parsed?.category || '').trim().toLowerCase();
  const category = VALID_CATEGORY_SET.has(rawCat) ? rawCat : 'other';
  const title = stripDashes(parsed?.title || '').slice(0, 110);
  const description = stripDashes(parsed?.description || '').slice(0, 700);

  const parsedLow = Number(parsed?.priceLow);
  const parsedHigh = Number(parsed?.priceHigh);
  const parsedMid = Number(parsed?.suggestedPrice);

  let suggestedPrice = Number.isFinite(parsedMid) && parsedMid > 0 ? roundNiceInr(parsedMid) : 0;
  let priceLow = Number.isFinite(parsedLow) && parsedLow > 0
    ? roundNiceInr(parsedLow)
    : suggestedPrice ? roundNiceInr(suggestedPrice * 0.8) : 0;
  let priceHigh = Number.isFinite(parsedHigh) && parsedHigh >= priceLow
    ? roundNiceInr(parsedHigh)
    : suggestedPrice ? roundNiceInr(suggestedPrice * 1.25) : 0;

  if (!suggestedPrice && priceLow && priceHigh) {
    suggestedPrice = roundNiceInr((priceLow + priceHigh) / 2);
  } else if (suggestedPrice && (suggestedPrice < priceLow || suggestedPrice > priceHigh) && priceHigh > priceLow) {
    suggestedPrice = roundNiceInr((priceLow + priceHigh) / 2);
  }

  return {
    title,
    category,
    description,
    suggestedPrice,
    priceLow,
    priceHigh,
    source: 'ai',
    message: 'Identified from your photo. Review and tweak anything before publishing.',
  };
}

/**
 * Dynamically discover active Flash models on this Google API key
 * so retired model names (like gemini-2.0-flash) never permanently break photo detection.
 */
async function discoverGeminiFlashModels(apiKey) {
  if (cachedDiscoveredModels && Date.now() - cachedDiscoveredAt < 1000 * 60 * 30) {
    return cachedDiscoveredModels;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      method: 'GET',
      headers: { 'x-goog-api-key': apiKey },
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      const err = new Error(`Gemini listModels HTTP ${res.status}: ${body.slice(0, 180)}`);
      err.status = res.status;
      throw err;
    }
    const data = await res.json();
    const models = Array.isArray(data?.models) ? data.models : [];
    const names = models
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((n) => n && /gemini/i.test(n) && !/embedding|imagen|veo|tts|audio|live|aqa|robotics/i.test(n));

    const score = (n) => {
      let s = 0;
      if (/gemini-flash-latest/i.test(n)) s += 120;
      if (/flash-lite/i.test(n)) s += 40;
      if (/flash/i.test(n)) s += 60;
      if (/exp|preview/i.test(n)) s -= 5;
      const ver = n.match(/gemini-(\d+(?:\.\d+)?)/i);
      if (ver) s += parseFloat(ver[1]) * 10;
      return s;
    };
    names.sort((a, b) => score(b) - score(a));
    cachedDiscoveredModels = names.slice(0, 4);
    cachedDiscoveredAt = Date.now();
    logger.info('gemini_models_discovered', { models: cachedDiscoveredModels });
    return cachedDiscoveredModels;
  } finally {
    clearTimeout(timer);
  }
}

function buildEndpoint(provider, model) {
  const safeModel = encodeURIComponent(model);
  if (provider === 'vertex') {
    return `https://aiplatform.googleapis.com/v1/publishers/google/models/${safeModel}:generateContent`;
  }
  return `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:generateContent`;
}

async function callSingleGeminiTarget({ provider, model, apiKey, optimizedBase64, prompt, includeThinkingConfig = true, timeoutMs = 9000 }) {
  const endpoint = buildEndpoint(provider, model);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const generationConfig = {
    temperature: 0.2,
    maxOutputTokens: 420,
    responseMimeType: 'application/json',
    ...(includeThinkingConfig ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
  };

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: 'image/jpeg',
                  data: optimizedBase64,
                },
              },
            ],
          },
        ],
        generationConfig,
      }),
    });

    if (!res.ok) {
      const bodyText = await res.text().catch(() => '');
      // If this model rejects thinkingConfig, retry once immediately without it
      if (res.status === 400 && includeThinkingConfig && /thinking/i.test(bodyText)) {
        clearTimeout(timer);
        return callSingleGeminiTarget({
          provider,
          model,
          apiKey,
          optimizedBase64,
          prompt,
          includeThinkingConfig: false,
          timeoutMs,
        });
      }
      const err = new Error(`${provider}:${model} HTTP ${res.status}: ${bodyText.slice(0, 180)}`);
      err.status = res.status;
      throw err;
    }

    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const textPart = parts.find((p) => p?.text && !p.thought) || parts.find((p) => p?.text);
    const rawText = textPart?.text || '';
    if (!rawText) {
      throw new Error(`Empty response from ${provider}:${model}`);
    }
    return extractJsonObject(rawText);
  } catch (err) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error(`${provider}:${model} timed out after ${timeoutMs}ms`);
      timeoutErr.status = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiVision({ buffer, hint }) {
  const apiKey = cleanEnv(process.env.GEMINI_API_KEY);
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY not configured');
    err.code = 'AI_UNCONFIGURED';
    throw err;
  }

  // Resize photo to crisp 640px JPEG for ultra-fast upload and low-latency vision inference
  const optimized = await sharp(buffer)
    .rotate()
    .resize(640, 640, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 78 })
    .toBuffer();
  const optimizedBase64 = optimized.toString('base64');

  const prompt = [
    'You are an expert resale assistant on an Indian local marketplace called U-decide.',
    'Carefully inspect the uploaded photo (do NOT mention filenames). Identify the exact main item being sold, visible brand/model if readable, color, material, visible condition, and notable features.',
    'Return ONLY valid JSON with these exact keys:',
    '{"title": string, "category": string, "description": string, "suggestedPrice": number, "priceLow": number, "priceHigh": number}',
    `Rules:
- category must be exactly one of: ${VALID_CATEGORIES.join(', ')}
- title: clear, accurate, concise item name (3 to 8 words, include visible brand/model/color when clearly visible; never write generic words like "Item" or "Photo")
- description: 2 to 3 genuinely helpful natural sentences describing what you actually see (item type, color, finish, visible features/condition, ideal use) and politely noting what a buyer should check or ask about (size, specs, accessories, battery health, etc.). No markdown, no hashtags, no em-dashes.
- suggestedPrice, priceLow, priceHigh: realistic second-hand resale values in INR (whole integers) for India.
- priceLow < suggestedPrice < priceHigh`,
    hint ? `Optional seller note: "${stripDashes(hint).slice(0, 120)}"` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const envModel = cleanEnv(process.env.GEMINI_MODEL);
  const preferVertexFirst = /^AQ\./.test(apiKey);
  const targets = [];
  const pushTarget = (provider, model) => {
    if (!provider || !model) return;
    if (!targets.some((t) => t.provider === provider && t.model === model)) {
      targets.push({ provider, model });
    }
  };

  if (cachedWorkingTarget) {
    pushTarget(cachedWorkingTarget.provider, cachedWorkingTarget.model);
  }

  const aiStudioModels = [];
  if (envModel && !/^gemini-2\.0-flash$/i.test(envModel)) aiStudioModels.push(envModel);
  aiStudioModels.push('gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3-flash-preview');

  const vertexModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash-001'];

  // AQ. keys work on Vertex Express Mode and/or newer AI Studio — try the most likely endpoint first
  if (preferVertexFirst) {
    pushTarget('vertex', 'gemini-2.5-flash');
    pushTarget('aistudio', 'gemini-flash-latest');
    pushTarget('aistudio', 'gemini-2.5-flash');
    pushTarget('vertex', 'gemini-2.5-flash-lite');
  } else {
    for (const m of aiStudioModels) pushTarget('aistudio', m);
    for (const m of vertexModels) pushTarget('vertex', m);
  }

  aiDiagnostics.lastAttempts = [];
  let lastErr = null;

  for (const target of targets.slice(0, 4)) {
    const t0 = Date.now();
    try {
      const parsed = await callSingleGeminiTarget({
        provider: target.provider,
        model: target.model,
        apiKey,
        optimizedBase64,
        prompt,
        timeoutMs: 9000,
      });
      const ms = Date.now() - t0;
      cachedWorkingTarget = target;
      aiDiagnostics.activeModel = target.model;
      aiDiagnostics.activeProvider = target.provider;
      aiDiagnostics.lastAttempts.push({ target: `${target.provider}:${target.model}`, status: 200, ms });
      return parsed;
    } catch (err) {
      const ms = Date.now() - t0;
      lastErr = err;
      aiDiagnostics.lastAttempts.push({
        target: `${target.provider}:${target.model}`,
        status: err.status || null,
        ms,
        err: String(err.message || '').slice(0, 110),
      });
      logger.warn('gemini_target_failed', { provider: target.provider, model: target.model, status: err.status || null, ms, error: err.message });
    }
  }

  // Fallback discovery on AI Studio if hardcoded targets didn't match
  try {
    const discovered = await discoverGeminiFlashModels(apiKey);
    for (const model of discovered.slice(0, 2)) {
      if (targets.slice(0, 4).some((t) => t.provider === 'aistudio' && t.model === model)) continue;
      const t0 = Date.now();
      try {
        const parsed = await callSingleGeminiTarget({
          provider: 'aistudio',
          model,
          apiKey,
          optimizedBase64,
          prompt,
          timeoutMs: 9000,
        });
        const ms = Date.now() - t0;
        cachedWorkingTarget = { provider: 'aistudio', model };
        aiDiagnostics.activeModel = model;
        aiDiagnostics.activeProvider = 'aistudio';
        aiDiagnostics.lastAttempts.push({ target: `aistudio:${model}`, status: 200, ms });
        return parsed;
      } catch (err) {
        const ms = Date.now() - t0;
        lastErr = err;
        aiDiagnostics.lastAttempts.push({
          target: `aistudio:${model}`,
          status: err.status || null,
          ms,
          err: String(err.message || '').slice(0, 110),
        });
      }
    }
  } catch (discErr) {
    aiDiagnostics.lastAttempts.push({
      target: 'aistudio:listModels',
      status: discErr.status || null,
      ms: 0,
      err: String(discErr.message || '').slice(0, 110),
    });
  }

  throw lastErr || new Error('No working Gemini vision model found');
}

function getAiStatus() {
  return {
    configured: Boolean(cleanEnv(process.env.GEMINI_API_KEY)),
    activeProvider: aiDiagnostics.activeProvider,
    activeModel: aiDiagnostics.activeModel,
    lastSource: aiDiagnostics.lastSource,
    lastStatus: aiDiagnostics.lastStatus,
    lastError: aiDiagnostics.lastError,
    lastAttempts: aiDiagnostics.lastAttempts,
    lastCheckedAt: aiDiagnostics.lastCheckedAt,
  };
}

/**
 * Analyze a listing photo:
 *  1) Tries Gemini Flash vision (auto-discovering the live model if needed).
 *  2) If unconfigured, rejected, rate-limited, or timed out, shifts cleanly to smart rules
 *     WITHOUT ever stuffing the raw filename into the title.
 */
async function analyzeListingPhoto({ buffer, fileName = '', hint = '' }) {
  const apiKey = cleanEnv(process.env.GEMINI_API_KEY);
  aiDiagnostics.lastCheckedAt = new Date().toISOString();

  if (!apiKey) {
    aiDiagnostics.lastSource = 'smart';
    aiDiagnostics.lastError = 'unconfigured';
    aiDiagnostics.lastStatus = null;
    logger.info('listing_ai_fallback', { reason: 'unconfigured' });
    return analyzeRuleBased({ buffer, fileName, hint });
  }

  return aiBreaker.exec(
    async () => {
      const parsed = await callGeminiVision({ buffer, hint });
      const normalized = normalizeAiPayload(parsed);
      aiDiagnostics.lastSource = 'ai';
      aiDiagnostics.lastError = null;
      aiDiagnostics.lastStatus = 200;
      logger.info('listing_ai_success', {
        model: aiDiagnostics.activeModel,
        category: normalized.category,
        suggestedPrice: normalized.suggestedPrice,
      });
      return normalized;
    },
    async (err) => {
      aiDiagnostics.lastSource = 'smart';
      aiDiagnostics.lastStatus = err?.status || null;
      aiDiagnostics.lastError = String(err?.message || 'fallback').slice(0, 180);
      logger.warn('listing_ai_fallback', { reason: aiDiagnostics.lastError, status: aiDiagnostics.lastStatus });
      return analyzeRuleBased({ buffer, fileName, hint });
    }
  );
}

module.exports = { analyzeListingPhoto, aiBreaker, analyzeRuleBased, getAiStatus };
