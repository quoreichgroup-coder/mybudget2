import { AppDataSnapshot, BudgetSettings } from '../types';
import { toISODate } from '../i18n';
import { ImportedBackupPayload, parseImportedBackupJSON } from './storage';

const ENCRYPTED_FORMAT = 'mybudget-encrypted-v1';
const PBKDF2_ITERATIONS = 150000;

interface EncryptedEnvelope {
  app: 'MyBudget';
  format: typeof ENCRYPTED_FORMAT;
  alg: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
  exportedAt: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto API unavailable');
  }
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt.buffer as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptBackupWithPassword(
  snapshot: AppDataSnapshot,
  password: string
): Promise<string> {
  const trimmed = password.trim();
  if (trimmed.length < 4) {
    throw new Error('Password too short');
  }

  const safeSettings: BudgetSettings = { ...snapshot.settings, pinHash: null };
  const plainPayload = JSON.stringify({
    app: 'MyBudget',
    version: 3,
    exportedAt: new Date().toISOString(),
    ...snapshot,
    settings: safeSettings,
  });

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(trimmed, salt, PBKDF2_ITERATIONS);

  const encoded = new TextEncoder().encode(plainPayload);
  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    key,
    encoded
  );

  const envelope: EncryptedEnvelope = {
    app: 'MyBudget',
    format: ENCRYPTED_FORMAT,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
    exportedAt: new Date().toISOString(),
  };

  return JSON.stringify(envelope, null, 2);
}

export function isEncryptedBackupPayload(text: string): boolean {
  try {
    const parsed = JSON.parse(text);
    return (
      Boolean(parsed) &&
      parsed.format === ENCRYPTED_FORMAT &&
      typeof parsed.salt === 'string' &&
      typeof parsed.iv === 'string' &&
      typeof parsed.ciphertext === 'string'
    );
  } catch {
    return false;
  }
}

export async function decryptBackupWithPassword(
  encryptedText: string,
  password: string
): Promise<ImportedBackupPayload> {
  const parsed = JSON.parse(encryptedText) as Partial<EncryptedEnvelope>;
  if (
    parsed.format !== ENCRYPTED_FORMAT ||
    !parsed.salt ||
    !parsed.iv ||
    !parsed.ciphertext
  ) {
    throw new Error('INVALID_FORMAT');
  }

  const salt = base64ToBytes(parsed.salt);
  const iv = base64ToBytes(parsed.iv);
  const ciphertext = base64ToBytes(parsed.ciphertext);
  const iterations =
    typeof parsed.iterations === 'number' && parsed.iterations >= 10000
      ? parsed.iterations
      : PBKDF2_ITERATIONS;

  const key = await deriveAesKey(password.trim(), salt, iterations);

  let decryptedBuffer: ArrayBuffer;
  try {
    decryptedBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
      key,
      ciphertext.buffer as ArrayBuffer
    );
  } catch {
    throw new Error('WRONG_PASSWORD');
  }

  const plainText = new TextDecoder().decode(decryptedBuffer);
  const imported = parseImportedBackupJSON(plainText);
  if (!imported) {
    throw new Error('INVALID_PAYLOAD');
  }
  return imported;
}

export function downloadEncryptedBackupFile(encryptedJson: string): void {
  const blob = new Blob([encryptedJson], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `mybudget-vault-${toISODate(new Date())}.mybudget.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
