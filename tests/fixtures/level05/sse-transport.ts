import { request } from 'node:http';
import { Readable } from 'node:stream';

/** Real loopback socket; preserve the explicit test application's allowed Host.
 * Node's native fetch derives Host from its random-port URL instead. */
export function fixtureEventStream(url: string, headers: Record<string, string>, signal?: AbortSignal | null): Promise<Response> {
  return new Promise((resolve, reject) => {
    const req = request(url, { headers, ...(signal ? { signal } : {}) }, response => {
      if (response.statusCode !== 200 || !response.headers['content-type']?.includes('text/event-stream')) {
        response.resume(); reject(new Error(`Real SSE refused: ${response.statusCode}`)); return;
      }
      resolve(new Response(Readable.toWeb(response) as ReadableStream<Uint8Array>, { status: response.statusCode, headers: { 'content-type': response.headers['content-type'] } }));
    });
    req.on('error', reject); req.end();
  });
}
