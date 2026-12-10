// Calls Gemini with automatic model fallback (free-tier Flash models first).
// Shared by the extract and score stages; input is one item: { prompt }.
// Uses this.helpers.httpRequest inside n8n, with fetch fallback for local scripts.

const prompt = $input.first().json.prompt;
if (!prompt) throw new Error('Gemini call: prompt is missing');

const primary = $env.GEMINI_MODEL || 'gemini-3-flash-preview';
const extra = (
  $env.GEMINI_FALLBACK_MODELS ||
  'gemini-2.5-flash,gemini-3.1-flash-lite-preview,gemini-flash-lite-latest'
)
  .split(',')
  .map((model) => model.trim())
  .filter(Boolean);
const models = [primary, ...extra].filter(
  (model, index, list) => list.indexOf(model) === index,
);

const apiKey = $env.GEMINI_API_KEY;
if (!apiKey) throw new Error('GEMINI_API_KEY is not set');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const postJson = async (url, body) => {
  if (this && this.helpers && typeof this.helpers.httpRequest === 'function') {
    return this.helpers.httpRequest({
      method: 'POST',
      url,
      headers: { 'Content-Type': 'application/json' },
      body,
      json: true,
      timeout: 120000,
    });
  }
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) {
    const err = new Error('HTTP ' + response.status + ': ' + (await response.text()).slice(0, 300));
    err.httpCode = response.status;
    throw err;
  }
  return response.json();
};

let lastError;
for (let round = 1; round <= 2; round++) {
  if (round > 1) await sleep(6000);
  for (const model of models) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const response = await postJson(
          'https://generativelanguage.googleapis.com/v1beta/models/' +
            encodeURIComponent(model) +
            ':generateContent?key=' +
            encodeURIComponent(apiKey),
          {
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
          },
        );

        return [{ json: { ...response, _model: model } }];
      } catch (error) {
        lastError = error;
        const status = Number(
          error.httpCode || error.statusCode || (error.response && error.response.status) || 0,
        );
        // 429 is a quota wall on the current model; 5xx and timeouts are transient.
        const retryable = !status || status >= 500 || error.code === 'ECONNABORTED';
        if (!retryable || attempt === 2) break;
        await sleep(attempt * 3000);
      }
    }
  }
}

throw new Error(
  'Gemini call failed on all models (' + models.join(', ') + '): ' + (lastError && lastError.message),
);
