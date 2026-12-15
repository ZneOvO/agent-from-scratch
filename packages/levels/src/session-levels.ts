// 已经开放的会话关卡。加一关，就在这里加一条，再补上服务端包、交付检查和页面文字（见 ../README.md）。
import { sessionControlDefinition } from './session-control';
import type { SessionLevelDefinition } from './session-level';

export const SESSION_LEVELS: readonly SessionLevelDefinition[] = Object.freeze([sessionControlDefinition]);
export const getSessionLevel = (levelId: string): SessionLevelDefinition | undefined => SESSION_LEVELS.find(definition => definition.level.id === levelId);
