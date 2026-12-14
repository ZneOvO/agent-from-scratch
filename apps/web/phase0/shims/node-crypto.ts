// 阶段 0 技术验证专用：在浏览器构建里顶替 `node:crypto`。
// 只实现引擎实际用到的两样：SHA-256 的 createHash，以及 randomUUID。
import { sha256Bytes, sha256Hex } from '../../../../packages/contracts/src/sha256';

const encoder = new TextEncoder();

export function createHash(algorithm: string) {
  if (algorithm !== 'sha256') throw new Error(`阶段 0 的替身只支持 sha256，收到 ${algorithm}`);
  const parts: Uint8Array[] = [];
  const hash = {
    update(data: string | Uint8Array) { parts.push(typeof data === 'string' ? encoder.encode(data) : data); return hash; },
    digest(encoding?: 'hex'): string | Uint8Array {
      const joined = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
      let offset = 0;
      for (const part of parts) { joined.set(part, offset); offset += part.length; }
      return encoding === 'hex' ? sha256Hex(joined) : sha256Bytes(joined);
    }
  };
  return hash;
}

export function randomUUID(): string { return crypto.randomUUID(); }
