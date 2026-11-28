import { describe, expect, it } from 'vitest';
import {
  createVaultMeta,
  decryptJSON,
  decryptString,
  encryptJSON,
  encryptString,
  verifyVaultPassphrase,
} from '../src/core/crypto';

describe('Web Crypto API AES-256-GCM Vault Engine', () => {
  it('derives key, verifies correct passphrase, and rejects wrong passphrase', async () => {
    const { meta } = await createVaultMeta('correct-horse-battery-staple');
    expect(meta.enabled).toBe(true);
    expect(meta.salt.length).toBeGreaterThan(10);

    const unlocked = await verifyVaultPassphrase('correct-horse-battery-staple', meta);
    expect(unlocked).not.toBeNull();

    const rejected = await verifyVaultPassphrase('wrong-passphrase', meta);
    expect(rejected).toBeNull();
  });

  it('encrypts and decrypts UTF-8 strings with unique random IVs per encryption', async () => {
    const { key } = await createVaultMeta('vantage-test-key');
    const secret = 'IBAN DE89 3704 0044 · Passwort-Notiz 🔐';

    const encA = await encryptString(secret, key);
    const encB = await encryptString(secret, key);

    expect(encA.iv).not.toBe(encB.iv);
    expect(encA.ciphertext).not.toBe(encB.ciphertext);
    expect(encA.ciphertext).not.toContain('DE89');

    expect(await decryptString(encA, key)).toBe(secret);
    expect(await decryptString(encB, key)).toBe(secret);
  });

  it('round-trips structured JSON records and rejects decryption with another key', async () => {
    const vault1 = await createVaultMeta('alpha-passphrase');
    const vault2 = await createVaultMeta('beta-passphrase');

    const record = { Title: 'Tax Filing 2026', Type: 'Tax', Notes: 'Confidential amount 12,400 EUR' };
    const encrypted = await encryptJSON(record, vault1.key);

    const decrypted = await decryptJSON<typeof record>(encrypted, vault1.key);
    expect(decrypted).toEqual(record);

    await expect(decryptJSON(encrypted, vault2.key)).rejects.toThrow();
  });
});
