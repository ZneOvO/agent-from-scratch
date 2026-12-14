// 阶段 0 技术验证专用：顶替引擎里用到的两个 `Buffer` 方法。
// Node 的 Buffer 和 TextEncoder 都按 UTF-8 编码，孤立代理项都写成 EF BF BD，所以字节一致。
const encoder = new TextEncoder();

export const Buffer = {
  from(value: string): Uint8Array { return encoder.encode(value); },
  byteLength(value: string, _encoding?: string): number { return encoder.encode(value).length; }
};
