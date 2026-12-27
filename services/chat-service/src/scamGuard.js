/**
 * Lightweight, zero-latency Chat Scam Guard for U-decide messages.
 * Never blocks or censors normal negotiation — attaches a calm safety reminder
 * only when clear off-platform, advance-payment, OTP, or suspicious link patterns appear.
 */
const RULES = [
  {
    level: 'high',
    reason: 'Avoid sharing OTPs, PINs, passwords, or card details in chat.',
    pattern: /\b(otp|cvv|atm\s*pin|upi\s*pin|mpin|card\s*number|verification\s*code|share\s*code)\b/i,
  },
  {
    level: 'high',
    reason: 'Watch out for QR codes or links asking you to scan or enter details to receive money.',
    pattern: /\b(scan\s*(?:this|the)?\s*qr|qr\s*code\s*to\s*receive|refund\s*link|courier\s*link|payment\s*link|enter\s*pin\s*to\s*receive|receive\s*money\s*link)\b/i,
  },
  {
    level: 'high',
    reason: 'Never send an advance deposit or token amount before inspecting the item.',
    pattern: /\b(pay\s*(?:an?\s*)?(?:advance|token|booking)|send\s*(?:an?\s*)?(?:advance|token|booking|deposit)|advance\s*(?:payment|amount|deposit)|booking\s*(?:amount|charge|fee)|transfer\s*first|pay\s*half\s*first|courier\s*(?:charge|fee)\s*first|army\s*(?:officer|posted|transfer))\b/i,
  },
  {
    level: 'caution',
    reason: 'For your safety, keep payments and offer confirmations inside U-decide.',
    pattern: /\b(gpay|google\s*pay|phone\s*pe|paytm|bhim|upi\s*id|pay\s*direct(?:ly)?\s*to)\b|[a-z0-9._-]{2,}@(ybl|okaxis|oksbi|okicici|okhdfcbank|paytm|ibl|axl)\b/i,
  },
  {
    level: 'caution',
    reason: 'Consider keeping your conversation in this chat so your agreed price stays recorded.',
    pattern: /\b(whats\s*app|watsapp|wa\.me|telegram|t\.me|signal\s*app|call\s*me\s*(?:on|at)|text\s*me\s*(?:on|at)|message\s*me\s*(?:on|at)|dm\s*me\s*on)\b|(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/i,
  },
  {
    level: 'caution',
    reason: 'Be careful before opening external or shortened links sent in chat.',
    pattern: /\b(?:https?:\/\/|bit\.ly\/|tinyurl\.com\/|shorturl\.at\/|rb\.gy\/|cutt\.ly\/|wa\.me\/|t\.me\/)\S+/i,
  },
];

function inspectMessageSafety(text) {
  const input = String(text || '');
  if (!input.trim()) {
    return { safetyLevel: 'none', safetyReasons: [] };
  }

  let level = 'none';
  const reasons = [];

  for (const rule of RULES) {
    if (rule.pattern.test(input)) {
      if (rule.level === 'high') {
        level = 'high';
      } else if (level === 'none') {
        level = 'caution';
      }
      if (!reasons.includes(rule.reason)) {
        reasons.push(rule.reason);
      }
    }
  }

  return {
    safetyLevel: level,
    safetyReasons: reasons.slice(0, 2),
  };
}

module.exports = { inspectMessageSafety };
