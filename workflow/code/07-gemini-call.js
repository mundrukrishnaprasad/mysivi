// Calls Gemini with automatic model fallback (latest first).
// Shared by the extract and score stages; input is one item: { prompt }.
// Uses this.helpers.httpRequest, which is the supported way to call HTTP APIs
// from a Code node.

const prompt = $input.first().json.prompt;
if (!prompt) throw new Error('Gemini call: prompt is missing');

const primary = $env.GEMINI_MODEL || 'gemini-3.8-flash';
const extra = ($env.GEMINI_FALLBACK_MODELS || 'gemini-3-flash-preview,gemini-2.5-flash')
  .split(',')
  .map((model) => model.trim())
  .filter(Boolean);
const models = [primary, ...extra].filter((model, index, list) => list.indexOf(model) === index);

const apiKey = $env.GEMINI_API_KEY;
if (!apiKey) throw new Error('GEMINI_API_KEY is not set');

let lastError;
for (const model of models) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await this.helpers.httpRequest({
        method: 'POST',
        url:
          'https://generativelanguage.googleapis.com/v1beta/models/' +
          encodeURIComponent(model) +
          ':generateContent?key=' +
          encodeURIComponent(apiKey),
        headers: { 'Content-Type': 'application/json' },
        body: {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
        },
        json: true,
        timeout: 120000,
      });

      return [{ json: response }];
    } catch (error) {
      lastError = error;
      const status = Number(error.httpCode || (error.response && error.response.status) || 0);
      // 429 is a quota wall; 4xx won't improve on retry. Timeouts and 5xx are worth one more try.
      const retryable = !status || status >= 500 || error.code === 'ECONNABORTED';
      if (!retryable || attempt === 2) break;
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
}

throw new Error(
  'Gemini call failed on all models (' + models.join(', ') + '): ' + (lastError && lastError.message),
);
