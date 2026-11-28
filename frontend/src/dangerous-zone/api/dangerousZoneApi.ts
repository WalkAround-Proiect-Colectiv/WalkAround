import { authenticatedFetch } from '../../login/api/session';
import { environment } from '../../config/environment';
import type { DangerousZoneRequestPayload } from '../dangerousZone.types';
import type { DangerousZoneHeatmapResponse } from '../dangerousZone.types';
import { requestDangerousZonesHeatmap } from './dangerousZoneHeatmap';

function requireApiBaseUrl(): string {
    if (!environment.apiBaseUrl) {
        throw new Error('Application API is not configured. Set EXPO_PUBLIC_API_BASE_URL in frontend/.env.local.');
    }
    return environment.apiBaseUrl;
}

export async function reportDangerousZone(payload: DangerousZoneRequestPayload): Promise<void> {
    const apiBaseUrl = requireApiBaseUrl();
    const response = await authenticatedFetch(`${apiBaseUrl}/api/v1/dangerous-zones`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload)
    });
    if (!response.ok)
    {
        throw new Error('Error when reporting dangerous zone!');
    }
}

export async function fetchDangerousZonesHeatmap(): Promise<DangerousZoneHeatmapResponse[]> {
    return requestDangerousZonesHeatmap(environment.apiBaseUrl, authenticatedFetch);
}