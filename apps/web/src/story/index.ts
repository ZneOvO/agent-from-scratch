// 别处只从这里导入。台词的文字不从这里出去，外面只拿得到键和组件。
export { EmployeeCard } from './EmployeeCard';
export { StoryDialog } from './StoryDialog';
export { LevelScenes, useLevelScenes } from './LevelScenes';
export { createStorySeen, useScene } from './seen';
export type { StorySeen } from './seen';
export { employeeFor } from './employees';
export type { Employee, EmployeeState } from './employees';
export type { ReactionKey, SceneKey } from './lines';
