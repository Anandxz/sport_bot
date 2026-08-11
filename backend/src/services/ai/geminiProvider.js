import { GoogleGenAI } from '@google/genai';
import { ApiError } from '../../utils/ApiError.js';

export function createGeminiProvider({
  apiKey,
  model,
  timeoutMs,
  client = new GoogleGenAI({ apiKey }),
}) {
  return {
    async extract({ systemInstruction, userPrompt, jsonSchema }) {
      try {
        const response = await client.models.generateContent({
          model,
          contents: userPrompt,
          config: {
            systemInstruction,
            temperature: 0,
            responseMimeType: 'application/json',
            responseJsonSchema: jsonSchema,
            httpOptions: { timeout: timeoutMs },
          },
        });

        if (typeof response.text !== 'string' || !response.text.trim()) {
          throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The extraction provider returned an invalid response.');
        }
        return response.text;
      } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError(503, 'AI_PROVIDER_UNAVAILABLE', 'Automatic extraction is temporarily unavailable.');
      }
    },
  };
}
