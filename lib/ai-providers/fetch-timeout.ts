/**
 * Executes fetch() with a bounded AbortController timeout so slow or stalled
 * upstream AI provider endpoints fail cleanly instead of hanging route handlers.
 */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  providerLabel: string
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(
        `Request to ${providerLabel} timed out after ${Math.round(
          timeoutMs / 1000
        )}s.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
