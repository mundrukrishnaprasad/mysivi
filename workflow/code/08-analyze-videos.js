// Analyze video creatives using Gemini multimodal generateContent (inline MP4).
// Downloads SD videos concurrently (deduplicated), batches up to 2 videos (~6MB max)
// per Gemini call with concurrency 2, and gracefully degrades if a video fails.

const ads = $input.all().map((item) => item.json);
const skipVideo = String($env.MYSIVI_SKIP_VIDEO || '') === '1';
const apiKey = $env.GEMINI_API_KEY || '';

const isMockOrInvalidUrl = (url) =>
  !url || !/^https?:\/\//i.test(url) || /^https?:\/\/(example\.com|localhost|127\.0\.0\.1)\b/i.test(url);

if (skipVideo || !apiKey) {
  return ads.map((ad) => ({
    json: {
      ...ad,
      video_analyzed: false,
      video_hook: '',
      video_body: '',
      video_cta: '',
      visual_summary: '',
      video_language: '',
      video_model: '',
    },
  }));
}

const primary = $env.GEMINI_VIDEO_MODEL || 'gemini-3-flash-preview';
const extra = (
  $env.GEMINI_VIDEO_FALLBACK_MODELS ||
  'gemini-2.5-flash,gemini-3.1-flash-lite-preview,gemini-flash-lite-latest'
)
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean);
const models = [primary, ...extra].filter((m, i, list) => list.indexOf(m) === i);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const mapPool = async (items, concurrency, fn) => {
  const results = new Array(items.length);
  let cursor = 0;
  const worker = async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) return;
      results[idx] = await fn(items[idx], idx);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
};

const downloadBuffer = async (url) => {
  if (this && this.helpers && typeof this.helpers.httpRequest === 'function') {
    const res = await this.helpers.httpRequest({
      method: 'GET',
      url,
      encoding: 'arraybuffer',
      returnFullResponse: true,
      timeout: 25000,
    });
    const status = Number(res.statusCode || 200);
    if (status < 200 || status >= 300) throw new Error('Video HTTP ' + status);
    const headers = res.headers || {};
    const ct = String(headers['content-type'] || headers['Content-Type'] || '').toLowerCase();
    if (ct && !ct.includes('video') && !ct.includes('octet-stream')) {
      throw new Error('Unexpected content-type: ' + ct);
    }
    const raw = res.body;
    return Buffer.isBuffer(raw)
      ? raw
      : raw instanceof ArrayBuffer
        ? Buffer.from(raw)
        : ArrayBuffer.isView(raw)
          ? Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength)
          : Buffer.from(raw || '');
  }

  const response = await fetch(url, { signal: AbortSignal.timeout(25000) });
  if (!response.ok) throw new Error('Video HTTP ' + response.status);
  const ct = String(response.headers.get('content-type') || '').toLowerCase();
  if (ct && !ct.includes('video') && !ct.includes('octet-stream')) {
    throw new Error('Unexpected content-type: ' + ct);
  }
  return Buffer.from(await response.arrayBuffer());
};

const postJson = async (url, body) => {
  if (this && this.helpers && typeof this.helpers.httpRequest === 'function') {
    return this.helpers.httpRequest({
      method: 'POST',
      url,
      headers: { 'Content-Type': 'application/json' },
      body,
      json: true,
      timeout: 50000,
    });
  }
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(50000),
  });
  if (!response.ok) {
    const err = new Error('Gemini HTTP ' + response.status + ': ' + (await response.text()).slice(0, 300));
    err.httpCode = response.status;
    throw err;
  }
  return response.json();
};

const parseArrayJson = (text) => {
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && Array.isArray(parsed.ads)) return parsed.ads;
    if (parsed && typeof parsed === 'object') return [parsed];
  } catch (err) {
    // fall through
  }
  const match = String(text || '').match(/\[[\s\S]*\]/);
  if (match) return JSON.parse(match[0]);
  const objMatch = String(text || '').match(/\{[\s\S]*\}/);
  if (objMatch) return [JSON.parse(objMatch[0])];
  throw new Error('Gemini video call did not return JSON');
};

const callVideoBatch = async (batch) => {
  const parts = [
    {
      text: [
        'You are a senior performance marketing analyst.',
        'Watch and listen carefully to each Meta video ad below from 0:00 to the end (dialogue, voiceover, on-screen captions, visuals).',
        'For EACH ad, extract:',
        '- id: exact ad_id string provided',
        '- spoken_hook: the VERY FIRST opening words spoken (at 0:00-0:03) or opening on-screen hook, NOT the closing CTA (max 160 chars)',
        '- video_body: concise summary of the dialogue/story/pitch in the middle of the video (max 300 chars)',
        '- video_cta: spoken or on-screen closing call to action at the end (max 140 chars)',
        '- visual_summary: 1-2 sentences on visual format, characters/presenter, setting, and creative style',
        '- language: primary spoken language (e.g. Hindi, Telugu, Kannada, Bengali, Tamil, English)',
        '',
        'Return ONLY a JSON array of objects in the same order: [{"id":"","spoken_hook":"","video_body":"","video_cta":"","visual_summary":"","language":""}]',
      ].join('\n'),
    },
  ];

  for (const item of batch) {
    parts.push({
      text:
        'AD id="' +
        item.ad.ad_id +
        '" | Page="' +
        item.ad.page_name +
        '" | Title="' +
        item.ad.title +
        '" | ButtonCTA="' +
        item.ad.cta +
        '"',
    });
    parts.push({
      inlineData: {
        mimeType: 'video/mp4',
        data: item.buffer.toString('base64'),
      },
    });
  }

  let lastError;
  for (const model of models) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await postJson(
          'https://generativelanguage.googleapis.com/v1beta/models/' +
            encodeURIComponent(model) +
            ':generateContent?key=' +
            encodeURIComponent(apiKey),
          {
            contents: [{ parts }],
            generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
          },
        );
        const text = ((((res.candidates || [])[0] || {}).content || {}).parts || [])
          .map((p) => p.text || '')
          .join('');
        const parsed = parseArrayJson(text);
        return { parsed, model };
      } catch (error) {
        lastError = error;
        const status = Number(error.httpCode || (error.response && error.response.status) || 0);
        const retryable = !status || status >= 500 || error.code === 'ECONNABORTED';
        if (!retryable || attempt === 2) break;
        await sleep(1500);
      }
    }
  }
  throw lastError || new Error('Video analysis failed');
};

// Download unique video URLs concurrently (max 10 MB inline limit)
const MAX_SINGLE_BYTES = 10 * 1024 * 1024;
const MAX_BATCH_BYTES = 5 * 1024 * 1024;
const MAX_BATCH_ITEMS = 2;

const uniqueCandidates = [];
const seenCandidateUrls = new Set();
for (const ad of ads) {
  const url = ad.video_url;
  if (isMockOrInvalidUrl(url) || seenCandidateUrls.has(url)) continue;
  seenCandidateUrls.add(url);
  uniqueCandidates.push({ ad, url });
}

const cacheByUrl = new Map();
const downloadErrors = new Map();

await mapPool(uniqueCandidates, 5, async ({ url }) => {
  try {
    const buf = await downloadBuffer(url);
    if (buf.length > 0 && buf.length <= MAX_SINGLE_BYTES) {
      cacheByUrl.set(url, buf);
    } else {
      downloadErrors.set(url, 'Video size out of inline bounds (' + buf.length + ' bytes)');
    }
  } catch (err) {
    downloadErrors.set(url, err.message);
  }
});

// Group unique downloaded videos into size-capped batches of up to 2
const uniqueEntries = uniqueCandidates
  .filter(({ url }) => cacheByUrl.has(url))
  .map(({ ad, url }) => ({ ad, url, buffer: cacheByUrl.get(url) }));

const batches = [];
let current = [];
let currentBytes = 0;
for (const entry of uniqueEntries) {
  if (
    current.length >= MAX_BATCH_ITEMS ||
    (current.length > 0 && currentBytes + entry.buffer.length > MAX_BATCH_BYTES)
  ) {
    batches.push(current);
    current = [];
    currentBytes = 0;
  }
  current.push(entry);
  currentBytes += entry.buffer.length;
}
if (current.length > 0) batches.push(current);

const resultsByUrl = new Map();

await mapPool(batches, 2, async (batch) => {
  try {
    const { parsed, model } = await callVideoBatch(batch);
    const byId = new Map(parsed.map((p) => [String(p.id), p]));
    batch.forEach((entry, idx) => {
      const hit = byId.get(String(entry.ad.ad_id)) || parsed[idx];
      if (hit) resultsByUrl.set(entry.url, { ...hit, _model: model });
    });
  } catch (batchErr) {
    if (batch.length > 1) {
      for (const entry of batch) {
        try {
          const { parsed, model } = await callVideoBatch([entry]);
          const hit = parsed[0];
          if (hit) resultsByUrl.set(entry.url, { ...hit, _model: model });
        } catch (singleErr) {
          downloadErrors.set(entry.url, singleErr.message);
        }
      }
    } else {
      downloadErrors.set(batch[0].url, batchErr.message);
    }
  }
});

return ads.map((ad) => {
  const v = ad.video_url ? resultsByUrl.get(ad.video_url) : null;
  return {
    json: {
      ...ad,
      video_analyzed: Boolean(v),
      video_hook: v ? String(v.spoken_hook || '').slice(0, 180) : '',
      video_body: v ? String(v.video_body || '').slice(0, 350) : '',
      video_cta: v ? String(v.video_cta || '').slice(0, 160) : '',
      visual_summary: v ? String(v.visual_summary || '').slice(0, 300) : '',
      video_language: v ? String(v.language || '') : '',
      video_model: v ? String(v._model || '') : '',
    },
  };
});
