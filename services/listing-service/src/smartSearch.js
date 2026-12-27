const { escapeLike, sanitizeText } = require('./platform/security');

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'for', 'of', 'to', 'in', 'on', 'at', 'with',
  'by', 'from', 'my', 'me', 'i', 'is', 'are', 'want', 'need', 'looking',
  'find', 'buy', 'sell', 'best', 'good', 'nice', 'small', 'big', 'used',
  'second', 'hand', 'pre', 'owned', 'preowned', 'item', 'items', 'stuff',
  'thing', 'things', 'near', 'around', 'under', 'below', 'less', 'than',
  'above', 'over', 'more', 'rs', 'inr', 'rupees', 'price', 'cheap', 'budget',
]);

// Bidirectional marketplace synonym groups for smarter intent matching ($0, <1ms)
const SYNONYM_GROUPS = [
  { cat: 'electronics', terms: ['laptop', 'notebook', 'macbook', 'thinkpad', 'ideapad', 'ultrabook', 'chromebook', 'computer', 'pc'] },
  { cat: 'electronics', terms: ['phone', 'mobile', 'smartphone', 'iphone', 'android', 'pixel', 'galaxy', 'oneplus', 'redmi', 'realme', 'samsung', 'xiaomi'] },
  { cat: 'electronics', terms: ['tablet', 'ipad', 'tab', 'kindle', 'ereader'] },
  { cat: 'electronics', terms: ['camera', 'dslr', 'mirrorless', 'canon', 'nikon', 'sony', 'fujifilm', 'gopro', 'lens'] },
  { cat: 'electronics', terms: ['headphone', 'headphones', 'earphone', 'earphones', 'earbud', 'earbuds', 'airpods', 'headset', 'audio'] },
  { cat: 'electronics', terms: ['speaker', 'soundbar', 'bluetooth', 'jbl', 'bose', 'woofer'] },
  { cat: 'electronics', terms: ['monitor', 'screen', 'display', 'tv', 'television', 'projector'] },
  { cat: 'electronics', terms: ['console', 'ps4', 'ps5', 'playstation', 'xbox', 'nintendo', 'switch', 'gaming', 'controller'] },
  { cat: 'electronics', terms: ['watch', 'smartwatch', 'fitbit', 'timepiece'] },
  { cat: 'electronics', terms: ['keyboard', 'mouse', 'webcam', 'router', 'ssd', 'charger', 'powerbank'] },

  { cat: 'furniture', terms: ['desk', 'table', 'workstation', 'study'] },
  { cat: 'furniture', terms: ['chair', 'seat', 'stool', 'bench', 'ergonomic', 'recliner'] },
  { cat: 'furniture', terms: ['sofa', 'couch', 'loveseat', 'settee', 'futon'] },
  { cat: 'furniture', terms: ['bed', 'cot', 'mattress', 'bedframe'] },
  { cat: 'furniture', terms: ['wardrobe', 'almirah', 'almira', 'cupboard', 'closet', 'cabinet', 'dresser'] },
  { cat: 'furniture', terms: ['shelf', 'bookshelf', 'rack', 'drawer', 'stand'] },
  { cat: 'furniture', terms: ['lamp', 'light', 'lighting', 'mirror', 'vase', 'decor', 'rug', 'carpet', 'curtain', 'cushion', 'pillow'] },

  { cat: 'fashion', terms: ['shoe', 'shoes', 'sneaker', 'sneakers', 'boot', 'boots', 'footwear', 'sandal', 'sandals', 'loafer', 'loafers', 'heels', 'nike', 'adidas', 'puma'] },
  { cat: 'fashion', terms: ['jacket', 'coat', 'blazer', 'hoodie', 'sweater', 'cardigan', 'pullover', 'sweatshirt', 'outerwear'] },
  { cat: 'fashion', terms: ['bag', 'backpack', 'handbag', 'tote', 'purse', 'wallet', 'luggage', 'suitcase'] },
  { cat: 'fashion', terms: ['dress', 'saree', 'kurta', 'lehenga', 'top', 'shirt', 'tshirt', 'tee', 'jeans', 'trouser', 'trousers', 'pants', 'skirt', 'denim', 'clothes', 'apparel'] },
  { cat: 'fashion', terms: ['sunglass', 'sunglasses', 'glasses', 'shades', 'scarf', 'belt', 'jewellery', 'jewelry'] },

  { cat: 'vehicles', terms: ['scooter', 'scooty', 'activa', 'vespa', 'jupiter', 'moped'] },
  { cat: 'vehicles', terms: ['bike', 'motorcycle', 'enfield', 'ktm', 'pulsar', 'apache', 'duke', 'yamaha', 'honda', 'motorbike'] },
  { cat: 'vehicles', terms: ['cycle', 'bicycle', 'mtb', 'btwin', 'firefox'] },
  { cat: 'vehicles', terms: ['helmet', 'riding', 'visor'] },
  { cat: 'vehicles', terms: ['car', 'hatchback', 'sedan', 'suv', 'auto', 'maruti', 'hyundai', 'tata'] },

  { cat: 'books', terms: ['book', 'books', 'novel', 'novels', 'textbook', 'textbooks', 'edition', 'ncert', 'jee', 'neet', 'gate', 'cat', 'upsc', 'comic', 'comics', 'manga', 'notes', 'journal'] },

  { cat: 'sports', terms: ['racket', 'racquet', 'badminton', 'tennis', 'squash'] },
  { cat: 'sports', terms: ['cricket', 'bat', 'football', 'soccer', 'basketball', 'ball'] },
  { cat: 'sports', terms: ['gym', 'dumbbell', 'dumbbells', 'kettlebell', 'weights', 'yoga', 'mat', 'fitness', 'workout', 'treadmill'] },
  { cat: 'sports', terms: ['guitar', 'piano', 'ukulele', 'violin', 'drum', 'drums', 'flute', 'instrument', 'music'] },

  { cat: 'home', terms: ['fridge', 'refrigerator', 'washing', 'microwave', 'oven', 'ac', 'cooler', 'fan', 'heater', 'geyser'] },
  { cat: 'home', terms: ['kettle', 'blender', 'mixer', 'grinder', 'toaster', 'airfryer', 'cooker', 'iron', 'vacuum', 'appliance'] },
];

// Build fast lookup index
const TERM_TO_GROUPS = new Map();
for (const group of SYNONYM_GROUPS) {
  for (const t of group.terms) {
    if (!TERM_TO_GROUPS.has(t)) TERM_TO_GROUPS.set(t, []);
    TERM_TO_GROUPS.get(t).push(group);
  }
}

function parseAmountToken(raw) {
  const s = String(raw || '').toLowerCase().replace(/,/g, '').trim();
  const m = s.match(/^(\d+(?:\.\d+)?)(k)?$/);
  if (!m) return null;
  const num = Number(m[1]) * (m[2] ? 1000 : 1);
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : null;
}

/**
 * Parses a natural-language marketplace query into structured search filters & synonym groups.
 * Example: "study table under 3k" ->
 *   coreTerms: ['study', 'table']
 *   expandedTerms: ['study', 'table', 'desk', 'workstation']
 *   inferredMaxPrice: 3000
 *   inferredCategory: 'furniture'
 */
function parseSmartQuery(rawQuery) {
  const raw = sanitizeText(rawQuery, 120);
  if (!raw) {
    return {
      raw: '',
      coreTerms: [],
      expandedTerms: [],
      inferredMinPrice: null,
      inferredMaxPrice: null,
      inferredCategory: null,
      isExpanded: false,
    };
  }

  let text = raw.toLowerCase();
  let inferredMaxPrice = null;
  let inferredMinPrice = null;

  // Extract "under 3000", "below ₹5k", "less than 2000", "upto 10000"
  const maxMatch = text.match(/\b(?:under|below|upto|up to|max|less than)\s*(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?k?)\b/i);
  if (maxMatch) {
    inferredMaxPrice = parseAmountToken(maxMatch[1]);
    text = text.replace(maxMatch[0], ' ');
  }

  // Extract "above 1000", "over ₹500", "min 2000"
  const minMatch = text.match(/\b(?:above|over|min|more than)\s*(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?k?)\b/i);
  if (minMatch) {
    inferredMinPrice = parseAmountToken(minMatch[1]);
    text = text.replace(minMatch[0], ' ');
  }

  // Clean remaining words
  const tokens = text
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

  // Deduplicate core terms (limit to 5 for fast SQL)
  const coreTerms = [...new Set(tokens)].slice(0, 5);

  const expandedSet = new Set(coreTerms);
  const categoryCounts = new Map();

  for (const term of coreTerms) {
    const singular = term.length > 3 && term.endsWith('s') ? term.slice(0, -1) : term;
    const matches = TERM_TO_GROUPS.get(term) || TERM_TO_GROUPS.get(singular) || [];
    for (const grp of matches) {
      if (grp.cat) categoryCounts.set(grp.cat, (categoryCounts.get(grp.cat) || 0) + 1);
      for (const syn of grp.terms) {
        if (expandedSet.size < 14) expandedSet.add(syn);
      }
    }
    // Include singularized stem for plural tolerance ("laptops" -> "laptop")
    if (singular !== term && singular.length >= 3) {
      expandedSet.add(singular);
    }
  }

  let inferredCategory = null;
  let bestCount = 0;
  for (const [cat, cnt] of categoryCounts.entries()) {
    if (cnt > bestCount) {
      bestCount = cnt;
      inferredCategory = cat;
    }
  }

  const expandedTerms = [...expandedSet].map((t) => escapeLike(t)).filter(Boolean);
  const isExpanded =
    expandedTerms.length > coreTerms.length ||
    inferredMaxPrice !== null ||
    inferredMinPrice !== null;

  return {
    raw,
    coreTerms: coreTerms.map((t) => escapeLike(t)).filter(Boolean),
    expandedTerms,
    inferredMinPrice,
    inferredMaxPrice,
    inferredCategory,
    isExpanded,
  };
}

/**
 * Compute a realistic, polite negotiation guide for a listing.
 */
function buildOfferHint({ askingPrice, categoryMedian = null, createdAt = null }) {
  const price = Number(askingPrice);
  if (!Number.isFinite(price) || price <= 0) return null;

  const roundNice = (n) => {
    if (n < 500) return Math.max(50, Math.round(n / 10) * 10);
    if (n < 5000) return Math.round(n / 50) * 50;
    if (n < 50000) return Math.round(n / 100) * 100;
    return Math.round(n / 500) * 500;
  };

  let ageDays = 0;
  if (createdAt) {
    ageDays = Math.max(0, (Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60 * 24));
  }

  // Older listings gently gain a bit more negotiation room
  let lowPct = ageDays > 14 ? 0.78 : ageDays > 5 ? 0.82 : 0.85;
  let midPct = ageDays > 14 ? 0.86 : ageDays > 5 ? 0.89 : 0.91;
  let highPct = 0.95;

  let tip = 'Opening 10% to 15% below asking is a polite starting point for a quick reply.';
  if (categoryMedian && categoryMedian > 0) {
    if (price > categoryMedian * 1.25) {
      lowPct = Math.max(0.7, (categoryMedian * 0.92) / price);
      midPct = Math.max(lowPct + 0.04, Math.min(0.88, categoryMedian / price));
      tip = 'This is priced above similar listings, so a fair lower offer is reasonable.';
    } else if (price <= categoryMedian * 0.9) {
      lowPct = 0.88;
      midPct = 0.93;
      highPct = 0.97;
      tip = 'Already priced well compared to similar finds, so close offers are more likely to be accepted.';
    }
  } else if (ageDays > 14) {
    tip = 'This listing has been up for a while, so sellers may be open to a fair deal.';
  }

  const low = roundNice(price * lowPct);
  const recommended = Math.min(price - 1, Math.max(low, roundNice(price * midPct)));
  const high = Math.min(price - 1, Math.max(recommended, roundNice(price * highPct)));

  const chips = [...new Set([low, recommended, high].filter((v) => v > 0 && v < price))];

  return {
    askingPrice: price,
    low,
    recommended,
    high,
    chips,
    tip,
  };
}

module.exports = { parseSmartQuery, buildOfferHint };
