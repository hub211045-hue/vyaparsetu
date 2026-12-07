export class ApiClientError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
}

/**
 * Standardized browser fetch wrapper that serializes JSON bodies and unwraps API error messages.
 */
export async function apiRequest<T>(
  url: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { body, headers, ...rest } = options;
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;

  const res = await fetch(url, {
    credentials: "same-origin",
    ...rest,
    headers: {
      ...(body !== undefined && !isFormData
        ? { "Content-Type": "application/json" }
        : {}),
      ...headers,
    },
    body:
      body === undefined
        ? undefined
        : isFormData
          ? body
          : JSON.stringify(body),
  });

  const payload = (await res.json().catch(() => null)) as
    | ({ error?: string } & T)
    | null;

  if (!res.ok) {
    throw new ApiClientError(
      payload?.error || `Request failed (${res.status})`,
      res.status
    );
  }

  return (payload ?? {}) as T;
}
