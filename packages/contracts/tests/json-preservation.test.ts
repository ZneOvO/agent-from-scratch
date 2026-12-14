import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import {
  CompletionSnapshotSchema, DraftSchema, JsonObjectSchema, JsonSchemaSchema, JsonValueSchema,
  NonSensitiveJsonSchema, NonSensitiveObjectSchema, SolutionSpecSchema
} from '../src/index';
import { fixtureDraft, fixtureSnapshot, fixtureSolution, fixtureTime } from '../fixtures/index';

function rawJson(text: string): unknown { return JSON.parse(text); }

function expectReservedKey(schema: z.ZodType, input: unknown, path: (string | number)[]): void {
  const original = JSON.stringify(input);
  const parsed = schema.safeParse(input);
  expect(parsed.success).toBe(false);
  if (!parsed.success) expect(parsed.error.issues).toContainEqual(expect.objectContaining({
    code: 'custom', path, message: expect.stringContaining('JSON_RESERVED_KEY')
  }));
  expect(JSON.stringify(input)).toBe(original);
  expect(Object.getOwnPropertyDescriptor(Object.prototype, 'polluted')).toBeUndefined();
}

describe('JSON data is diagnosed before record parsing can discard reserved keys', () => {
  it.each([
    ['root object', '{"__proto__":{"polluted":"own data"}}', ['__proto__']],
    ['nested object', '{"outer":{"__proto__":{"value":"own data"}}}', ['outer', '__proto__']],
    ['nested array', '{"outer":[{"inner":{"__proto__":{"value":"own data"}}}]}', ['outer', 0, 'inner', '__proto__']]
  ] as const)('rejects the own property in a %s through every JSON entry', (_name, text, path) => {
    for (const schema of [JsonValueSchema, JsonObjectSchema, NonSensitiveJsonSchema, NonSensitiveObjectSchema]) {
      expectReservedKey(schema, rawJson(text), [...path]);
    }
  });

  it('rejects a reserved property inside a root JSON array', () => {
    expectReservedKey(JsonValueSchema, rawJson('[{"__proto__":{"value":1}}]'), [0, '__proto__']);
  });

  it('rejects Solution constants, node configuration and input-port dictionaries without changing the source', () => {
    const agent = fixtureSolution.agents[0]!;
    const node = agent.flow.nodes[0]!;
    const reserved = rawJson('{"inner":[{"__proto__":{"value":"own data"}}]}');
    for (const [changed, path] of [
      [{ ...node, inputs: { messages: { kind: 'constant', value: reserved } } }, ['inputs', 'messages', 'value', 'inner', 0, '__proto__']],
      [{ ...node, config: reserved }, ['config', 'inner', 0, '__proto__']],
      [{ ...node, inputs: rawJson('{"__proto__":{"kind":"constant","value":1}}') }, ['inputs', '__proto__']]
    ] as const) {
      const solution = { ...fixtureSolution, agents: [{ ...agent, flow: { ...agent.flow, nodes: [changed] } }] };
      expectReservedKey(SolutionSpecSchema, solution, ['agents', 0, 'flow', 'nodes', 0, ...path]);
      expectReservedKey(DraftSchema, { ...fixtureDraft, solution }, ['solution', 'agents', 0, 'flow', 'nodes', 0, ...path]);
    }
  });

  it('rejects reserved keys in draft editor dictionaries and persisted evaluation inputs', () => {
    const fieldValues = rawJson('{"items":[{"__proto__":{"value":"own data"}}]}');
    expectReservedKey(DraftSchema, { ...fixtureDraft, editorState: { ...fixtureDraft.editorState, fieldValues } }, ['editorState', 'fieldValues', 'items', 0, '__proto__']);
    expectReservedKey(DraftSchema, { ...fixtureDraft, editorState: { ...fixtureDraft.editorState, positions: rawJson('{"__proto__":{"x":1,"y":2}}') } }, ['editorState', 'positions', '__proto__']);
    const completion = {
      snapshotId: 'completion-1', evaluationId: 'evaluation-1', levelId: fixtureSnapshot.levelId, levelVersion: fixtureSnapshot.levelVersion,
      passedEvidenceSummary: 'Test fixture only', rewards: [], createdAt: fixtureTime,
      evaluationSnapshot: { ...fixtureSnapshot, fixedInput: { ...fixtureSnapshot.fixedInput, task: fieldValues } }
    };
    expectReservedKey(CompletionSnapshotSchema, completion, ['evaluationSnapshot', 'fixedInput', 'task', 'items', 0, '__proto__']);
  });

  it('rejects JSON-schema property maps before their record parser drops the key', () => {
    expectReservedKey(JsonSchemaSchema, rawJson('{"type":"object","properties":{"__proto__":{"type":"string"}}}'), ['properties', '__proto__']);
  });

  it('preserves ordinary JSON values, keys and source objects through parsing and serialization', () => {
    const input = rawJson('{"constructor":"ordinary own value","prototype":{"ok":true},"items":[null,false,0,1.25,"文字",{"x":1}]}');
    const original = JSON.stringify(input);
    for (const schema of [JsonValueSchema, JsonObjectSchema, NonSensitiveJsonSchema, NonSensitiveObjectSchema]) {
      expect(schema.parse(input)).toEqual(input);
      expect(JSON.stringify(schema.parse(input))).toBe(original);
    }
    expect(JSON.stringify(input)).toBe(original);
    expect(DraftSchema.parse(fixtureDraft)).toEqual(fixtureDraft);
    expect(SolutionSpecSchema.parse(fixtureSolution)).toEqual(fixtureSolution);
  });
});
