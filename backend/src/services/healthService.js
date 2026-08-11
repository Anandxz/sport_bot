import { ApiError } from '../utils/ApiError.js';

export function createHealthService(supabaseClient) {
  return {
    async checkConnection() {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      let error;

      try {
        ({ error } = await supabaseClient
          .from('sports')
          .select('id')
          .limit(1)
          .abortSignal(controller.signal));
      } catch {
        error = true;
      } finally {
        clearTimeout(timeout);
      }

      if (error) {
        throw new ApiError(
          503,
          'DATABASE_UNAVAILABLE',
          'The database is currently unavailable.',
        );
      }
    },
  };
}
