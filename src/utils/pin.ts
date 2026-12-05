/**
 * Local PIN hashing utility using SubtleCrypto SHA-256 with deterministic fallback
 * for non-secure contexts. Keeps PIN hashes strictly on-device.
 */
export async function hashPin(pin: string): Promise<string> {
  const salted = `mybudget_pin_v1:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(salted);
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Simple FNV-1a fallback when SubtleCrypto is unavailable
  let hash = 2166136261;
  for (let i = 0; i < salted.length; i++) {
    hash ^= salted.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv_${(hash >>> 0).toString(16)}`;
}

export async function verifyPin(pin: string, expectedHash: string): Promise<boolean> {
  const candidate = await hashPin(pin);
  return candidate === expectedHash;
}
