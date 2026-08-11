import { ApiError } from '../utils/ApiError.js';

const USER_PREFERENCES_SELECT = `
  id,
  name,
  phone,
  location_label,
  latitude,
  longitude,
  notification_radius_km,
  notification_enabled,
  contact_sharing_consent,
  user_sports (
    sports (
      slug,
      name
    )
  )
`;

function throwDatabaseError(message) {
  throw new ApiError(500, 'DATABASE_ERROR', message);
}

function throwSubscriptionRpcError(error, operation) {
  if (operation === 'create' && error?.code === '23505') {
    throw new ApiError(
      409,
      'PHONE_ALREADY_EXISTS',
      'A subscription already exists for this phone number.',
    );
  }

  if (error?.message === 'USER_NOT_FOUND') {
    throw new ApiError(404, 'USER_NOT_FOUND', 'User was not found.');
  }

  if (error?.message === 'SPORT_NOT_FOUND_OR_INACTIVE') {
    throw new ApiError(
      422,
      'SPORT_NOT_FOUND',
      'One or more selected sports are unavailable.',
    );
  }

  if (error?.message === 'SPORT_SELECTION_REQUIRED') {
    throw new ApiError(
      422,
      'VALIDATION_ERROR',
      'At least one sport must be selected.',
      { fields: [{ field: 'sports', message: 'Select at least one sport.' }] },
    );
  }

  throwDatabaseError(
    operation === 'create'
      ? 'Unable to create the subscription.'
      : 'Unable to update user preferences.',
  );
}

export function createUserService(supabaseClient) {
  async function getUserPreferences(userId) {
    const { data, error } = await supabaseClient
      .from('users')
      .select(USER_PREFERENCES_SELECT)
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      throwDatabaseError('Unable to load user preferences.');
    }

    if (!data) {
      throw new ApiError(404, 'USER_NOT_FOUND', 'User was not found.');
    }

    return data;
  }

  return {
    async listDemoUsers() {
      const { data, error } = await supabaseClient
        .from('users')
        .select('id, name, location_label, notification_enabled')
        .order('name', { ascending: true });

      if (error) {
        throwDatabaseError('Unable to load demo users.');
      }

      return data ?? [];
    },

    async createSubscription(input) {
      const { data, error } = await supabaseClient.rpc('create_user_subscription', {
        p_name: input.name,
        p_phone: input.phone,
        p_location_label: input.locationLabel,
        p_latitude: input.latitude,
        p_longitude: input.longitude,
        p_notification_radius_km: input.notificationRadiusKm,
        p_notification_enabled: input.notificationEnabled,
        p_contact_sharing_consent: input.contactSharingConsent,
        p_sport_slugs: input.sports,
      });

      if (error) {
        throwSubscriptionRpcError(error, 'create');
      }

      const userId = data?.[0]?.user_id;
      if (!userId) {
        throwDatabaseError('Unable to create the subscription.');
      }

      return { userId };
    },

    getUserPreferences,

    async updateUserPreferences(userId, input) {
      const { error } = await supabaseClient.rpc('update_user_preferences', {
        p_user_id: userId,
        p_name: input.name ?? null,
        p_location_label: input.locationLabel ?? null,
        p_latitude: input.latitude ?? null,
        p_longitude: input.longitude ?? null,
        p_notification_radius_km: input.notificationRadiusKm ?? null,
        p_notification_enabled: input.notificationEnabled ?? null,
        p_contact_sharing_consent: input.contactSharingConsent ?? null,
        p_sport_slugs: input.sports ?? null,
      });

      if (error) {
        throwSubscriptionRpcError(error, 'update');
      }

      return getUserPreferences(userId);
    },

    async unsubscribe(userId) {
      const { data, error } = await supabaseClient
        .from('users')
        .update({ notification_enabled: false })
        .eq('id', userId)
        .select('id, notification_enabled')
        .maybeSingle();

      if (error) {
        throwDatabaseError('Unable to unsubscribe the user.');
      }

      if (!data) {
        throw new ApiError(404, 'USER_NOT_FOUND', 'User was not found.');
      }

      return data;
    },
  };
}
