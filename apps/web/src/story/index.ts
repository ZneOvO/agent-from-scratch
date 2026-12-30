// 别处只从这里导入。台词的文字不从这里出去，外面只拿得到键和组件。
export { EmployeeCard } from './EmployeeCard';
export { EmployeeFace, EmployeeSays, StaffName } from './EmployeeFace';
export { StoryDialog } from './StoryDialog';
export { LevelScenes, useLevelScenes } from './LevelScenes';
export { StaffPicker, useArrival } from './StaffPicker';
export { StaffProvider, createStaffStore, staffName, useEmployee, useStaff } from './staff';
export type { StaffStore } from './staff';
export type { StaffChoice } from './employees';
export { createStorySeen, DEMO_STORY_SEEN_KEY, STORY_SEEN_KEY, useScene } from './seen';
export type { StorySeen } from './seen';
export type { ReactionKey, SceneKey } from './lines';
