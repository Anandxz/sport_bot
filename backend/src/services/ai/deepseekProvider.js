import { ApiError } from '../../utils/ApiError.js';

const DEEPSEEK_CHAT_URL = 'https://api.deepseek.com/chat/completions';

export function createDeepseekProvider({
  apiKey,
  model,
  timeoutMs,
  fetchImpl = fetch,
}) {
  return {
    async extract({ systemInstruction, userPrompt }) {
      let response;
      try {
        response = await fetchImpl(DEEPSEEK_CHAT_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: systemInstruction },
              { role: 'user', content: userPrompt },
            ],
            response_format: { type: 'json_object' },
            temperature: 0,
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        throw new ApiError(503, 'AI_PROVIDER_UNAVAILABLE', 'Automatic extraction is temporarily unavailable.');
      }

      if (!response.ok) {
        throw new ApiError(503, 'AI_PROVIDER_UNAVAILABLE', 'Automatic extraction is temporarily unavailable.');
      }

      let payload;
      try {
        payload = await response.json();
      } catch {
        throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The extraction provider returned an invalid response.');
      }

      const content = payload?.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || !content.trim()) {
        throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The extraction provider returned an invalid response.');
      }
      return content;
    },
  };
}
