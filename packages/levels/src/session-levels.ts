// 已经开放的会话关卡。加一关，就在这里加一条，再补上服务端包、交付检查和页面文字（见 ../README.md）。
import { contextManagementDefinition } from './context-management';
import { sessionControlDefinition } from './session-control';
import { memoryDefinition } from './memory-level';
import { skillsDefinition } from './skills-level';
import { codingDefinition } from './coding-level';
import { subagentsDefinition } from './subagents-level';
import { integratedDefinition } from './integrated-level';
import type { SessionLevelDefinition } from './session-level';

export const SESSION_LEVELS: readonly SessionLevelDefinition[] = Object.freeze([sessionControlDefinition, contextManagementDefinition, skillsDefinition, memoryDefinition, codingDefinition, subagentsDefinition, integratedDefinition]);
export const getSessionLevel = (levelId: string): SessionLevelDefinition | undefined => SESSION_LEVELS.find(definition => definition.level.id === levelId);
