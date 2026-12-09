// Deterministic stand-in for Gemini, used by scripts/mock-run.mjs.
// It produces the same JSON shape the real prompts ask for, so every parser,
// score renderer and report template can be validated without an API key.
// NOT a model - just a heuristic simulator.

const ACTION_VERBS = ['start', 'try', 'join', 'get', 'claim', 'book', 'download', 'practice', 'take', 'see'];
const PAIN_WORDS = ['freeze', 'afraid', 'blank', 'silent', 'struggle', 'nervous', 'closed', 'avoid'];

function firstSentence(text) {
  const match = String(text || '').match(/^[^.!?]+[.!?]?/);
  return (match ? match[0] : '').trim();
}

function detectOffer(text) {
  const match = String(text || '').match(
    /\b(\d{1,2}[- ]day[^.,;]{0,24}|\d{1,2}%\s*off|free trial|free test|first month[^.,;]{0,16})\b/i,
  );
  return match ? match[0].trim() : null;
}

function scoreAd(ad) {
  const hook = ad.hook || '';
  const body = ad.body || '';
  const cta = ad.cta || '';

  let hookScore = 5;
  if (hook.includes('?')) hookScore += 2;
  if (/\b(you|your)\b/i.test(hook)) hookScore += 1;
  if (hook.length >= 18 && hook.length <= 95) hookScore += 1;
  if (/\b(still|now|this|tomorrow|last)\b/i.test(hook)) hookScore += 1;
  hookScore = Math.min(10, hookScore);

  const offerScore = ad.offer ? (/\d/.test(ad.offer) ? 9 : 7) : 4;

  let ctaScore = 3;
  if (ACTION_VERBS.some((verb) => cta.toLowerCase().includes(verb))) ctaScore = 8;
  if (cta.length <= 18 && cta.length > 0) ctaScore += 1;
  ctaScore = Math.min(10, ctaScore);

  const sentences = body.split(/[.!?]+/).filter((part) => part.trim().length > 0).length;
  const clarityScore = sentences === 0 ? 3 : sentences <= 3 ? 8 : sentences <= 5 ? 6 : 4;

  const painHits = PAIN_WORDS.filter((word) => body.toLowerCase().includes(word)).length;
  let emotionScore = 6 + Math.min(3, painHits);
  if (ad.format === 'video') emotionScore += 1;
  emotionScore = Math.min(10, emotionScore);

  const total =
    Math.round(
      (hookScore * 0.3 + offerScore * 0.2 + ctaScore * 0.2 + clarityScore * 0.15 + emotionScore * 0.15) * 10,
    ) / 10;

  return {
    scores: { hook: hookScore, offer: offerScore, cta: ctaScore, clarity: clarityScore, emotion_format: emotionScore },
    total,
    why:
      (hook.includes('?')
        ? 'Opens with a direct question that mirrors the reader\'s inner monologue. '
        : 'Opens with a concrete statement instead of a generic benefit. ') +
      (ad.offer ? 'Offer is specific (' + ad.offer + '). ' : 'No offer - the hook and proof carry the ad. ') +
      (ACTION_VERBS.some((verb) => cta.toLowerCase().includes(verb))
        ? 'CTA is a single action verb.'
        : 'CTA is weak or missing.'),
  };
}

export function mockExtract(ads) {
  return ads.map((ad) => {
    const bodyText = ad.body || '';
    const hook = (ad.title || firstSentence(bodyText) || '').slice(0, 140);
    const cta = ad.cta || (bodyText.match(/\b(?:start|try|join|download)\b[^.!?]{0,24}/i) || [''])[0];

    return {
      id: ad.ad_id,
      hook,
      body: bodyText.slice(0, 300),
      cta,
      offer: detectOffer(bodyText),
      format: ad.video_url ? 'video' : 'image',
    };
  });
}

export function mockScore(ads) {
  const ranking = ads
    .map((ad) => {
      const result = scoreAd(ad);
      return {
        id: ad.ad_id,
        page: ad.page_name,
        hook: ad.hook,
        cta: ad.cta,
        ...result,
      };
    })
    .sort((a, b) => b.total - a.total);

  const winner = ranking[0] || {};

  return {
    ranking,
    best_ad: {
      id: winner.id || '',
      page: winner.page || '',
      total: winner.total || 0,
      evidence: [
        'Hook: "' + (winner.hook || '') + '" - speaks to a specific moment, not a vague benefit.',
        'CTA "' + (winner.cta || '') + '" is one clear, low-friction action.',
        winner.hook && /\?/.test(winner.hook)
          ? 'The question format forces the reader to answer it in their head.'
          : 'The line reads like a sentence from the audience\'s own day.',
      ],
    },
  };
}
