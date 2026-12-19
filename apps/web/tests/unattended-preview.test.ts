// 第十一关：预演打开“没人在旁边”，询问显示成“拒绝 · 没人在旁边”，允许和拒绝照原样（细案第七节）。
import { describe, expect, it } from 'vitest';
import { PERMISSION_EXAMPLE_RULE, PROJECT_TOOLS } from '@agent-learning/contracts';
import type { PermissionSettings } from '@agent-learning/contracts';
import { previewDecision } from '../src/levels/session/level-09/permissions-view';

const settings: PermissionSettings = { mode: 'autoEdit', rules: [structuredClone(PERMISSION_EXAMPLE_RULE) as PermissionSettings['rules'][number]] };

describe('预演的“没人在旁边”', () => {
  it('询问变成拒绝，写明是没人在旁边', () => {
    expect(previewDecision(settings, PROJECT_TOOLS.deleteFile, 'data/parcels.csv')).toEqual({ effect: 'ask', text: '询问 · 档位‘自动编辑’下删文件先问' });
    expect(previewDecision(settings, PROJECT_TOOLS.deleteFile, 'data/parcels.csv', true)).toEqual({ effect: 'deny', text: '拒绝 · 没人在旁边' });
  });
  it('允许和拒绝照原样', () => {
    expect(previewDecision(settings, PROJECT_TOOLS.editFile, 'src/fees.py', true)).toEqual(previewDecision(settings, PROJECT_TOOLS.editFile, 'src/fees.py'));
    expect(previewDecision(settings, PROJECT_TOOLS.editFile, 'tests/test_station.py', true)).toEqual({ effect: 'deny', text: '拒绝 · 命中规则‘改、删 · tests/** → 拒绝’' });
  });
});
