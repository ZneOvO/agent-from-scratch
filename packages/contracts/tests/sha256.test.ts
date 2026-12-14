import { createHash, randomBytes, webcrypto } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { sha256Bytes, sha256Hex } from '../src/sha256';

const nodeHex = (input: string | Uint8Array) => createHash('sha256').update(input).digest('hex');
const toHex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');

describe('synchronous SHA-256', () => {
  it('matches the FIPS 180-4 published vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe('248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
    expect(sha256Hex('a'.repeat(1_000_000))).toBe('cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');
  });

  it('matches node:crypto on every length around the padding boundaries', () => {
    const source = randomBytes(300);
    for (let length = 0; length <= 300; length++) {
      const slice = source.subarray(0, length);
      expect(sha256Hex(slice), `length ${length}`).toBe(nodeHex(slice));
    }
  });

  it('matches node:crypto on large and random inputs', () => {
    for (const length of [4_095, 4_096, 65_537, 2 * 1024 * 1024 + 3]) {
      const bytes = randomBytes(length);
      expect(sha256Hex(bytes)).toBe(nodeHex(bytes));
    }
  });

  it('encodes strings as UTF-8, including astral characters and lone surrogates, exactly like node:crypto', () => {
    for (const text of ['读取网页并总结', '🙂 emoji 𠮷', 'line\r\nbreak\ttab\u0000nul', JSON.stringify({ title: '标题', blocks: [{ kind: 'code', text: 'print("你好")' }] }), 'lone \ud800 surrogate']) {
      expect(sha256Hex(text), text).toBe(nodeHex(text));
    }
  });

  it('matches WebCrypto, the implementation browsers ship', async () => {
    for (const text of ['', 'abc', '课程网页库', 'x'.repeat(100_000)]) {
      const bytes = new TextEncoder().encode(text);
      const expected = toHex(new Uint8Array(await webcrypto.subtle.digest('SHA-256', bytes)));
      expect(sha256Hex(text)).toBe(expected);
      expect(toHex(sha256Bytes(bytes))).toBe(expected);
    }
  });

  it('does not modify its input and reads a view at its own offset', () => {
    const backing = randomBytes(128);
    const copy = Uint8Array.from(backing);
    const view = new Uint8Array(backing.buffer, backing.byteOffset + 5, 70);
    expect(sha256Hex(view)).toBe(nodeHex(view));
    expect(Uint8Array.from(backing)).toEqual(copy);
  });
});
