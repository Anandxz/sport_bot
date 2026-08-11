import { ApiError } from '../utils/ApiError.js';

export function createSportService(supabaseClient) {
  return {
    async listActiveSports() {
      const { data, error } = await supabaseClient
        .from('sports')
        .select('id, slug, name')
        .eq('is_active', true)
        .order('name', { ascending: true });

      if (error) {
        throw new ApiError(500, 'DATABASE_ERROR', 'Unable to load sports.');
      }

      return data ?? [];
    },
  };
}
