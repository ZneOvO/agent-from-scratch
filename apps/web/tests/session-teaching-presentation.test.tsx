// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Message } from '@agent-learning/contracts';
import { BlockList } from '../src/levels/session/page/RequestBlocks';
import { LazyDetails } from '../src/levels/session/parts';
import { SessionArtifact } from '../src/levels/session/level-05/Artifact';
import { capturedRequestMessages } from '../src/levels/session/presentation';
import { artifact } from '../../../tests/fixtures/level05/session-artifact';
import { fixtureRunReport } from '../../../packages/contracts/fixtures';
import { makeSession } from './session-material';
afterEach(cleanup);

it('reads captured roles/order and exact original text, not a current template or draft', () => {
  const request = { bindingId: 'model', maxOutputTokens: 4096, tools: [], requiredCapabilities: [], messages: [
    { role: 'system', content: '旧用户系统提示\r\n  保留' },
    { role: 'user', content: '原任务' },
    { role: 'assistant', content: '**原助手**', tool_calls: [{ id: 'tool-old', type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://yizhan.example"}' } }] },
    { role: 'tool', tool_call_id: 'tool-old', content: '原工具文本\n    code()' },
    { role: 'user', content: '稍后才投递的补充' }
  ] };
  const content = { request }, original = JSON.stringify(content);
  expect(capturedRequestMessages(content)).toEqual(request.messages);
  const { container } = render(<BlockList messages={request.messages as Message[]} rules={{}} label="递过去的一段一段" />);
  // 工具的话和结果合成一行：她请求了什么、读回来什么；编号只在开发信息里。
  expect([...container.querySelectorAll('.request-blocks > li')].map(node => node.getAttribute('data-kind'))).toEqual(['system', 'user', 'said', 'tool', 'user']);
  expect(container.querySelector('li')!.textContent).toContain('旧用户系统提示'); expect(container.querySelector('li')!.textContent).toContain('  保留'); expect(container.querySelector('.chat-text')!.textContent).toBe(request.messages[0]!.content);
  expect(container.querySelector('[data-kind=said] strong')).toBeTruthy(); expect(container.textContent).toContain('原助手'); expect(container.textContent).toContain('稍后才投递的补充');
  expect(container.textContent).not.toContain('tool-old'); expect(container.textContent).not.toContain('{"'); expect(JSON.stringify(content)).toBe(original);
  expect(capturedRequestMessages({ request: {} })).toBeNull();
});

it('unopened request details never create or parse their large messages', () => {
  const create = vi.fn(() => <p>打开了</p>);
  const { container } = render(<LazyDetails title="开发信息">{create}</LazyDetails>);
  expect(create).not.toHaveBeenCalled();
  const details = container.querySelector('details')!; details.open = true; fireEvent(details, new Event('toggle'));
  expect(create).toHaveBeenCalledOnce(); expect(screen.getByText('打开了')).toBeTruthy();
});

it.each(['mailing', 'timetable'] as const)('uses %s kind title, captured session/time and exact option keys once', topic => {
  for (const kind of ['exercise', 'self-test'] as const) {
    const source = artifact(topic, kind); source.questions[0]!.options.reverse(); const raw = JSON.stringify(source);
    const { container, unmount } = render(<SessionArtifact preferred={kind === 'self-test'} value={{ raw, role: kind, session: { ...makeSession('a'), name: '会话', topic }, runId: 'old-run', callId: 'old-call', origin: 'test', fingerprint: 'old-configuration', report: fixtureRunReport }} />);
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe(`${topic === 'mailing' ? '寄信' : '线路'}${kind === 'exercise' ? '练习' : '最终自测卷'}`);
    expect(container.textContent).toContain('会话 · '); expect(container.textContent).toContain(new Date(fixtureRunReport.createdAt).toLocaleString()); expect(container.textContent).not.toContain('old-configuration');
    expect([...container.querySelectorAll('.artifact-options')][0]?.querySelectorAll('.option-key').length).toBe(4);
    expect([...container.querySelectorAll('.artifact-options:first-of-type .option-key')].slice(0, 4).map(node => node.textContent)).toEqual(source.questions[0]!.options.map(option => option.key));
    expect(container.querySelector('ol')).toBeNull(); expect(container.querySelectorAll('.artifact-badge')).toHaveLength(kind === 'self-test' ? 1 : 0); unmount();
  }
});
