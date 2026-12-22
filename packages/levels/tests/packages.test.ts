import { describe, expect, it } from 'vitest';
import { createLevelCatalog, connectModelInput, publishedPackages } from '../src';
import { createConnectModelPackage, createCourseRegistration, validatePackage } from '../server';
import { createCapabilityRegistry } from '../../capabilities/src';
import type { CapabilityRegistry } from '@agent-learning/contracts';

describe('versioned course packages', () => {
  it('returns immutable copies, exact versions and only actual published levels', () => {
    const catalog = createLevelCatalog(); const course = catalog.getCourse('1.3.0')!;
    expect(course.levels.map(item => item.id)).toEqual(['connect-model', 'compose-messages', 'call-tools', 'build-loop', 'session-control', 'context-management', 'skills-resources', 'long-term-memory', 'coding-permissions', 'subagents', 'integrated']); course.levels.length = 0;
    expect(catalog.getCourse('1.3.0')!.levels).toHaveLength(11);
    expect(catalog.getCourse('9.0.0')).toBeUndefined(); expect(catalog.getLevel('loop-agent', '1.0.0')).toBeUndefined();
    const level = catalog.getLevel('connect-model', '1.0.0')!; level.starter.template.bindings.length = 0;
    expect(catalog.getLevel('connect-model', '1.0.0')!.starter.template.bindings).toHaveLength(1);
    expect(JSON.stringify(catalog)).not.toContain('judge');
  });
  it.each([
    ['TEACHING_MISSING', (entry: ReturnType<typeof createConnectModelPackage>) => { entry.public.teaching = []; }],
    ['HINT_MISSING', (entry: ReturnType<typeof createConnectModelPackage>) => { entry.public.hints.pop(); }],
    ['PREREQUISITE_CYCLE', (entry: ReturnType<typeof createConnectModelPackage>) => { entry.public.level.prerequisites.push('connect-model'); }],
    ['PREREQUISITE_MISSING', (entry: ReturnType<typeof createConnectModelPackage>) => { entry.public.level.prerequisites.push('unpublished'); }],
    ['VIEW_UNREGISTERED', (entry: ReturnType<typeof createConnectModelPackage>) => { entry.public.level.authoring.view.version = '2.0.0'; }],
    ['CAPABILITY_UNREGISTERED', (entry: ReturnType<typeof createConnectModelPackage>) => { entry.public.level.authoring.rules.availableCapabilities[0]!.version = '9.0.0'; }],
    ['SCENARIO_UNREGISTERED', (entry: ReturnType<typeof createConnectModelPackage>) => { entry.profile.scenario = { id: 'missing', version: '1.0.0' }; }],
    ['JUDGE_UNREGISTERED', (entry: ReturnType<typeof createConnectModelPackage>) => { entry.profile.evaluator = { id: 'missing', version: '1.0.0' }; }],
    ['IMPORT_SOURCE', (entry: ReturnType<typeof createConnectModelPackage>) => { entry.public.level.starter.imports.push({ fromLevelId: 'absent', select: 'modelBindings', capabilityRefs: [] }); }],
    ['TOOL_UNREGISTERED', (entry: ReturnType<typeof createConnectModelPackage>) => { entry.public.level.authoring.rules.allowedTools.push({ id: 'missing', version: '1.0.0' }); }],
    ['PACKAGE_VERSION', (entry: ReturnType<typeof createConnectModelPackage>) => { entry.public.level.version = '2.0.0'; }]
  ])('blocks invalid package %s before publication', (code, mutate) => {
    const entry = createConnectModelPackage(); mutate(entry);
    expect(() => createCourseRegistration({ packages: [entry] })).toThrow(code);
  });
  it('requires projection and does not replace the real validator for injected packages', () => {
    const registry = createCapabilityRegistry();
    const broken: CapabilityRegistry = { ...registry, listDefinitions: () => registry.listDefinitions(), getDefinition: (id, version) => registry.getDefinition(id, version), getRegistration: (id, version) => { const item = registry.getRegistration(id, version); if (!item) return undefined; const copy = { ...item }; Reflect.deleteProperty(copy, 'projectNode'); return copy; } };
    const registration = createCourseRegistration(); const entry = createConnectModelPackage();
    const result = validatePackage(entry.public.level, entry.profile, { ...registration, levels: publishedPackages.map(item => item.level), capabilities: broken, views: [{ id: 'connect-model', version: '1.0.0' }] });
    expect(result.ok).toBe(false); if (!result.ok) expect(result.diagnostics.some(item => item.code === 'MISSING_PROJECTION')).toBe(true);
  });
  it('keeps server profiles and resolves only the single current input with Unicode limits', () => {
    const registration = createCourseRegistration(); const level = publishedPackages[0]!.level;
    expect(registration.getExecutionProfile(level.id, '2.0.0')).toBeUndefined();
    expect(registration.resolveProfile(level, connectModelInput('🙂'.repeat(2000)), 'evaluation').ok).toBe(true);
    expect(registration.resolveProfile(level, connectModelInput('🙂'.repeat(2001)), 'evaluation').ok).toBe(false);
    for (const purpose of ['teaching', 'diagnostic', 'free'] as const) expect(registration.resolveProfile(level, connectModelInput(), purpose).ok).toBe(false);
    const history = connectModelInput(); history.messages.unshift({ role: 'system', content: 'sneak history' });
    expect(registration.resolveProfile(level, history, 'evaluation').ok).toBe(false);
    const original = connectModelInput('changed topic, any length'); const result = registration.resolveProfile(level, original, 'evaluation');
    original.task.prompt = 'later edit'; expect(result.ok).toBe(true);
    if (result.ok) { expect(result.value.cases[0]!.input.task.prompt).toBe('changed topic, any length'); expect(result.value.dependencies.every(item => item.digest.length === 64)).toBe(true); }
  });
});
