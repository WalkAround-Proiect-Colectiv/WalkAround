import { environment } from '../../config/environment';

export class ApiError extends Error {
  constructor(public readonly status: number, message: string, public readonly detail?: string) { super(message); }
}

export async function request<T>(path: string, options: RequestInit = {},
                                 responseType: 'json' | 'blob' = 'json', timeoutMs = 15000): Promise<T> {
  if (!environment.apiBaseUrl) throw new Error('WalkAround is currently unavailable.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(environment.apiBaseUrl + path, { ...options, signal: controller.signal });
    if (!response.ok) {
      const messages: Record<number, string> = {
        400: 'The request could not be processed. Please check your input and try again.',
        401: 'Your session has expired. Please sign in again.',
        403: 'You do not have permission to perform this action.',
        404: 'The requested resource was not found.',
        503: 'WalkAround is temporarily unavailable. Please try again later.',
      };
      const problem = await response.json().catch(() => null);
      throw new ApiError(response.status, messages[response.status] ?? 'The request failed. Please try again.',
        typeof problem?.detail === 'string' ? problem.detail : undefined);
    }
    return response.status === 204 ? undefined as T : responseType === 'blob' ? await response.blob() as T : await response.json();
  } catch (error) {
    if (controller.signal.aborted) throw new Error('The request timed out. Please try again.');
    if (error instanceof TypeError) throw new Error('Could not reach WalkAround. Check your connection.');
    throw error;
  } finally { clearTimeout(timeout); }
}

export function jsonPost(body: unknown): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}
