// 浏览器和 Node 都有的标准接口上的三个小工具。引擎包用它们代替 Node 专有的 Buffer 和计时器方法。

const encoder = new TextEncoder();

/** 字符串的 UTF-8 字节，和 `Buffer.from(text)` 逐字节一致（孤立代理项都写成 EF BF BD）。 */
export function utf8Bytes(text: string): Uint8Array { return encoder.encode(text); }

/** 字符串按 UTF-8 编码后的字节数，和 `Buffer.byteLength(text)` 一致。 */
export function utf8ByteLength(text: string): number { return encoder.encode(text).length; }

/** Node 的计时器会拖住进程不退出，要调用 unref 放开。浏览器的计时器只是一个数字，没有这个方法。 */
export function unrefTimer(timer: unknown): void {
  if (typeof timer === 'object' && timer !== null && 'unref' in timer && typeof timer.unref === 'function') timer.unref();
}
