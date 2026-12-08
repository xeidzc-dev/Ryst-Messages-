export async function readApiResponse<T>(response: Response): Promise<T> {
  const raw = await response.text();
  let data: unknown;

  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    throw new Error(
      `The server returned an unexpected response (HTTP ${response.status}). Please retry in a moment.`
    );
  }

  if (!response.ok) {
    const apiError =
      data && typeof data === 'object' && 'error' in data
        ? (data as { error?: unknown }).error
        : null;
    throw new Error(
      typeof apiError === 'string' && apiError.trim()
        ? apiError
        : `The request failed (HTTP ${response.status}). Please try again.`
    );
  }

  return data as T;
}
