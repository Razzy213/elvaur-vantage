import type { EncryptedPayload, VaultMeta } from '../types';

const PBKDF2_ITERATIONS = 150_000;
const VERIFIER_PLAINTEXT = 'ELVAUR_VANTAGE_VAULT_OK_V4';

function getCrypto(): Crypto {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    return globalThis.crypto;
  }
  throw new Error('Web Crypto API is unavailable in this environment.');
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(b64, 'base64');
    const out = new Uint8Array(new ArrayBuffer(buf.length));
    out.set(buf);
    return out;
  }
  const binary = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function deriveVaultKey(passphrase: string, saltBase64: string): Promise<CryptoKey> {
  const webCrypto = getCrypto();
  const encoder = new TextEncoder();
  const keyMaterial = await webCrypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return webCrypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: base64ToBytes(saltBase64),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptString(plaintext: string, key: CryptoKey): Promise<EncryptedPayload> {
  const webCrypto = getCrypto();
  const iv = webCrypto.getRandomValues(new Uint8Array(new ArrayBuffer(12)));
  const encoded = new TextEncoder().encode(plaintext);
  const cipherBuffer = await webCrypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return {
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
  };
}

export async function decryptString(payload: EncryptedPayload, key: CryptoKey): Promise<string> {
  const webCrypto = getCrypto();
  const iv = base64ToBytes(payload.iv);
  const ciphertext = base64ToBytes(payload.ciphertext);
  const plainBuffer = await webCrypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  return new TextDecoder().decode(plainBuffer);
}

export async function encryptJSON<T>(value: T, key: CryptoKey): Promise<EncryptedPayload> {
  return encryptString(JSON.stringify(value), key);
}

export async function decryptJSON<T>(payload: EncryptedPayload, key: CryptoKey): Promise<T> {
  const text = await decryptString(payload, key);
  return JSON.parse(text) as T;
}

export async function createVaultMeta(passphrase: string): Promise<{ meta: VaultMeta; key: CryptoKey }> {
  const webCrypto = getCrypto();
  const saltBytes = webCrypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const salt = bytesToBase64(saltBytes);
  const key = await deriveVaultKey(passphrase, salt);
  const verifier = await encryptString(VERIFIER_PLAINTEXT, key);
  return {
    meta: { enabled: true, salt, verifier },
    key,
  };
}

export async function verifyVaultPassphrase(
  passphrase: string,
  meta: VaultMeta
): Promise<CryptoKey | null> {
  try {
    const key = await deriveVaultKey(passphrase, meta.salt);
    const check = await decryptString(meta.verifier, key);
    return check === VERIFIER_PLAINTEXT ? key : null;
  } catch {
    return null;
  }
}
