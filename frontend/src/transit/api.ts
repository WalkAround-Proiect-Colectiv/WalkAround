import { ApiError, jsonPost } from '../login/api/http';
import { authenticatedRequest } from '../login/api/session';
import type { TransitMode, TransitPoint, TransitRoutes } from './types';

export async function findTransitRoutes(start: TransitPoint, end: TransitPoint, modes: TransitMode[]): Promise<TransitRoutes> {
  try {
    return await authenticatedRequest<TransitRoutes>('/api/v1/transit/routes', jsonPost({
      start: { lat: start.lat, lng: start.lng },
      end: { lat: end.lat, lng: end.lng },
      modes,
    }));
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) throw new Error('Your session has expired. Please sign in again.');
      throw new Error(error.detail ?? 'Public transport is unavailable right now. Please try again later.');
    }
    throw error;
  }
}
