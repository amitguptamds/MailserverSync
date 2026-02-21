/**
 * API client for MailserverSync backend.
 * Used by admin panel pages to communicate with the server.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export async function apiClient<T = any>(
    path: string,
    options: RequestInit = {}
): Promise<T> {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : '';

    const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...options.headers,
        },
    });

    if (!res.ok) {
        const error = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(error.error || `API Error: ${res.status}`);
    }

    if (res.status === 204) return null as T;
    return res.json();
}

// Convenience methods
export const api = {
    get: <T = any>(path: string) => apiClient<T>(path),
    post: <T = any>(path: string, body: any) =>
        apiClient<T>(path, { method: 'POST', body: JSON.stringify(body) }),
    put: <T = any>(path: string, body: any) =>
        apiClient<T>(path, { method: 'PUT', body: JSON.stringify(body) }),
    delete: (path: string) =>
        apiClient(path, { method: 'DELETE' }),
};
