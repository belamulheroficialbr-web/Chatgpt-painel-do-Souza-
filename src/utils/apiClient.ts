// In-memory bearer token fallback for environments where third-party iframe cookies are blocked.
// Never persisted to localStorage or sessionStorage.
let memoryBearerToken: string | null = null;

export function setMemoryToken(token: string | null): void {
  memoryBearerToken = token;
}

export function getMemoryToken(): string | null {
  return memoryBearerToken;
}

export async function apiRequest<T>(
  url: string,
  options: RequestInit = {}
): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (memoryBearerToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryBearerToken}`);
  }

  try {
    const res = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
    });

    let payload: unknown = null;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      payload = await res.json();
    }

    if (!res.ok) {
      const errObj = payload as { error?: string } | null;
      return {
        ok: false,
        status: res.status,
        data: (payload ?? undefined) as T | undefined,
        error: errObj?.error || `Erro na solicitação (${res.status})`,
      };
    }

    return {
      ok: true,
      status: res.status,
      data: payload as T,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'Não foi possível conectar ao servidor.',
    };
  }
}
