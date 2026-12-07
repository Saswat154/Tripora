/**
 * Recursively formats API payloads:
 * - Strips sensitive `passwordHash` fields
 * - Exposes `_id` alias alongside SQL `id` for seamless frontend compatibility
 */
export function sanitizeAndAlias<T>(input: T): T {
  if (input === null || input === undefined) return input;
  if (input instanceof Date) return input;
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeAndAlias(item)) as unknown as T;
  }
  if (typeof input === 'object') {
    const obj = input as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      if (key === 'passwordHash') continue;
      out[key] = sanitizeAndAlias(value);
    }
    if (typeof obj.id === 'string' && out._id === undefined) {
      out._id = obj.id;
    }
    return out as T;
  }
  return input;
}
