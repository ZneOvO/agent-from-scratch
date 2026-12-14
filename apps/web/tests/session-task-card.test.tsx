// @vitest-environment jsdom
import { afterEach,expect,it,vi } from 'vitest';
import { cleanup,render,screen } from '@testing-library/react';
import { SessionTaskCard } from '../src/levels/session/SessionTaskCard';
import type { SessionControllerState } from '../src/workspace/session-controller';
import { makeInput,makeSession,makeConnection } from './session-protocol-fixture';
import { fixtureRunReport,fixtureTime } from '../../../packages/contracts/fixtures';
import { sessionControlLevel } from '../../../packages/levels/src';
import { ROUND_COPY } from '../src/levels/session/round-copy';
afterEach(cleanup);
const a=makeSession('a'),b={...makeSession('b'),topic:'conditionals' as const};
function state():SessionControllerState {
  const connection=makeConnection(a);
  return {workspaceId:a.workspaceId,selectedSession:'b',activeSession:'a',observedRun:'run-a',sessions:[a,b],archive:{schemaVersion:'1.0.0',session:b,history:{workspaceId:b.workspaceId,agentSessionId:'b',revision:0,groups:[],messages:[],unverifiableGroupIds:[]},inputs:[
    {...makeInput(b),inputId:'b-new',text:'B 最新真实任务',state:'consumed',consumedByRunId:'b-new-run'},
    {...makeInput(b),inputId:'b-old',text:'B 旧任务不可替代',state:'consumed',consumedByRunId:'b-old-run'},
    {...makeInput(a),text:'A 的任务不能串入',state:'consumed',consumedByRunId:'run-a'},
    {...makeInput(b),inputId:'b-accepted',text:'B 已接受待办'},
    {...makeInput(b),inputId:'b-unknown',commandId:'unknown',text:'B 未知提交',sequence:0,acceptedAt:null,state:'pendingSubmit'},
  ],consumptions:[],evidence:[],reports:[{...fixtureRunReport,runId:'b-new-run',createdAt:'2026-01-02T00:00:00.000Z'},{...fixtureRunReport,runId:'b-old-run',createdAt:'2026-01-01T00:00:00.000Z'}]},commands:[{commandId:'unknown',workspaceId:b.workspaceId,agentSessionId:'b',operation:'submitInput',request:{inputId:'b-unknown'},originalText:'B 未知提交',result:null}],run:{connection,lease:{...connection,ownerId:'owner',phase:'running',expiresAt:fixtureTime},status:'running',checkpoint:null,consumption:null,queuePaused:false},phase:'running',configuration:null,submissions:[],canEdit:false,canStart:false,canDeliver:false,queuePaused:false,hasUnsavedResults:false,error:null,preservedEdits:{}};
}
it.each([1,2,3,4,5] as const)('round %s preserves lesson requirements, selected B and active A',round=>{
  const value=state(),before=JSON.stringify(value);
  const view=render(<SessionTaskCard state={value} round={round} level={sessionControlLevel} text={()=>''} onInput={vi.fn()}/>);
  expect(view.container.textContent).toContain(ROUND_COPY[round].goal);
  for(const step of ROUND_COPY[round].steps)expect(view.container.textContent).toContain(step);
  expect(view.container.textContent).toContain('B 最新真实任务');
  expect(view.container.textContent).not.toContain('B 旧任务不可替代');
  expect(view.container.textContent).not.toContain('A 的任务不能串入');
  expect(view.container.textContent).toContain('已收到，等着处理');
  expect(view.container.textContent).toContain('不确定发没发出去');
  expect(JSON.stringify(value)).toBe(before);
});
it('no session does not invent A, a task template or a consumed Run',()=>{
  const value={...state(),archive:null,selectedSession:null,activeSession:null,run:null};
  const {container}=render(<SessionTaskCard state={value} round={1} level={sessionControlLevel} text={()=>'unowned text'} onInput={vi.fn()}/>);
  expect(screen.getByText('尚未选择会话')).toBeTruthy();expect(container.textContent).not.toContain('unowned text');expect(container.querySelector('[data-input-source]')).toBeNull();
});
it('clearing the editor does not erase the current Run input',()=>{
  const value=state();value.selectedSession='a';value.archive={...value.archive!,session:a,inputs:[{...makeInput(a),text:'A 原 Run 输入',state:'consumed',consumedByRunId:'run-a'}]};
  const {container,rerender}=render(<SessionTaskCard state={value} round={3} level={sessionControlLevel} text={()=>'刚编辑的另一个输入'} onInput={vi.fn()}/>);
  expect(container.querySelector('[data-input-source=consumed]')?.textContent).toContain('A 原 Run 输入');
  rerender(<SessionTaskCard state={value} round={3} level={sessionControlLevel} text={()=>''} onInput={vi.fn()}/>);
  expect(container.querySelector('[data-input-source=consumed]')?.textContent).toContain('A 原 Run 输入');
});
