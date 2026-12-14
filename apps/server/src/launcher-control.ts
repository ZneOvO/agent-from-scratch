import { createInterface, type Interface } from 'node:readline';
import { isAbsolute } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ConnectionTargetSchema, CredentialBindingStatusSchema, type ConnectionTarget, type CredentialBindingStatus } from '@agent-learning/contracts';

export const DesktopConnectionSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  provider: z.string().min(1).max(80), endpoint: z.url().max(2048),
  model: z.string().min(1).max(256), options: z.record(z.string(), z.json()).default({}),
}).strict();
export type DesktopConnection = z.infer<typeof DesktopConnectionSchema>;
export interface DesktopContext {
  readonly workspaceId: string;
  readonly dataRoot: string;
  /** Private in-memory key; never return it from HTTP or renderer bridge. */
  readonly receiptKey: string;
  readonly test: boolean;
}
export interface DesktopBackend {
  active(): Promise<{ active: boolean }>;
  cancel(): Promise<void>;
  /** Resolve only after every owned request and durable write has drained. */
  drain(): Promise<void>;
  /** Validate live session and workspace, exact endpoint/provider/model before binding. Never probe. */
  restore(input: { target: ConnectionTarget; connection: DesktopConnection; secret: string }): Promise<{ restored: true; binding: CredentialBindingStatus }>;
}
const backends = new WeakMap<FastifyInstance, DesktopBackend>();
export function registerDesktopBackend(app: FastifyInstance, backend: DesktopBackend): void { backends.set(app, backend); }
let desktopContext: DesktopContext | undefined;
export function getDesktopContext(): DesktopContext | undefined { return desktopContext; }
const Bootstrap = z.object({ v: z.literal(1), type: z.literal('bootstrap'), token: z.string().min(32).max(128), workspaceId: z.uuid(), dataRoot: z.string().refine(isAbsolute), receiptKey: z.string().min(32).max(128), test: z.boolean() }).strict();
const Request = z.object({ v: z.literal(1), token: z.string(), type: z.literal('request'), id: z.string().regex(/^[a-f0-9]{32}$/), method: z.enum(['active', 'cancel', 'drain', 'restore']), payload: z.unknown() }).strict();
export interface DesktopChannel { input: Interface; token: string; context: DesktopContext }
/** Only the inherited parent pipe supplies identity/secrets. No env or HTTP bootstrap. */
export async function readDesktopBootstrap(): Promise<DesktopChannel> {
  const input = createInterface({ input: process.stdin, terminal: false });
  const value = await new Promise<z.infer<typeof Bootstrap>>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Desktop bootstrap timeout')), 10_000);
    input.once('line', line => {
      clearTimeout(timer);
      try { resolve(Bootstrap.parse(JSON.parse(line))); } catch { reject(new Error('Invalid desktop bootstrap')); }
    });
    input.once('close', () => { clearTimeout(timer); reject(new Error('Desktop owner disconnected')); });
  });
  desktopContext = Object.freeze({ workspaceId: value.workspaceId, dataRoot: value.dataRoot, receiptKey: value.receiptKey, test: value.test });
  return { input, token: value.token, context: desktopContext };
}
/** The host owns this stdin/stdout pipe and Windows Job. There is no HTTP control route. */
export function createLauncherControl(app: FastifyInstance, channel: DesktopChannel) {
  app.addHook('preClose', async () => { app.server.closeAllConnections(); });
  let stopping = false;
  let ready = false;
  const publish = (event: object) => console.log(`AGENT_LEARNING_LAUNCHER ${JSON.stringify({ v: 1, token: channel.token, ...event })}`);
  const stop = () => {
    if (stopping) return;
    stopping = true;
    const deadline = setTimeout(() => process.exit(1), 10_000);
    void app.close().then(() => { publish({ type: 'stopped' }); clearTimeout(deadline); process.exit(0); }, () => process.exit(1));
  };
  let queue = Promise.resolve();
  channel.input.on('line', line => {
    if (line.length > 65536) return;
    let raw: unknown;
    try { raw = JSON.parse(line); } catch { return; }
    const shutdown = z.object({ v: z.literal(1), type: z.literal('shutdown'), token: z.literal(channel.token) }).strict().safeParse(raw);
    if (shutdown.success) { stop(); return; }
    const parsed = Request.safeParse(raw);
    if (!parsed.success || parsed.data.token !== channel.token || stopping) return;
    const request = parsed.data;
    queue = queue.then(async () => {
      try {
        const backend = backends.get(app);
        if (!backend) throw new Error('DESKTOP_BACKEND_NOT_REGISTERED');
        let value: unknown = null;
        if (request.method === 'restore') {
          const payload = z.object({ target: ConnectionTargetSchema.extend({ workspaceId: z.literal(channel.context.workspaceId) }), connection: DesktopConnectionSchema, secret: z.string().min(1).max(16384) }).strict().parse(request.payload);
          // No secret may be returned through a handler's result.
          const result = await backend.restore(payload); value = { restored: true, binding: CredentialBindingStatusSchema.parse(result.binding) };
        } else {
          z.object({}).strict().parse(request.payload);
          if (request.method === 'active') value = await backend.active();
          if (request.method === 'cancel') await backend.cancel();
          if (request.method === 'drain') await backend.drain();
        }
        publish({ type: 'result', id: request.id, ok: true, value });
      } catch (error) {
        // Deliberately exclude error messages and payloads, which can contain credentials.
        publish({ type: 'result', id: request.id, ok: false, error: error instanceof Error && error.message === 'DESKTOP_BACKEND_NOT_REGISTERED' ? error.message : 'DESKTOP_OPERATION_FAILED' });
      }
    });
  });
  channel.input.on('close', stop); process.stdin.on('error', stop);
  return {
    stop, get stopping() { return stopping; },
    ready(url: string, instance: string) {
      if (stopping || ready) return;
      ready = true; publish({ type: 'ready', url, instance, pid: process.pid });
    },
  };
}
