// 收起来的一叠长什么样：深色标题条、文件夹图标、名字、几样；下面一排里面那几样的小图标；最底下一行字，后面叠两层边。
// 模块卡用这张脸；口、小工具条、牌子画在外面（ModuleViews.tsx）。
import { useContext } from 'react';
import { ReplayingRun } from './use-runtime-playback';
import { Icon } from '../../ui/Icon';
import { ComponentIcon } from './ComponentGraphic';
import { FOLDER_ICONS, FOLDER_ICON_LIMIT, FOLDER_TITLE } from './geometry';
import { componentAppearance } from './visual-model';

export interface FolderMember { readonly id: string; readonly kind: string; readonly title: string }
export interface FolderFaceProps {
  readonly name: string; readonly members: readonly FolderMember[]; readonly height: number;
  /** 里面正在跑的那张：图标圈一下，最底下写它的名字。 */
  readonly acting?: string | undefined;
  /** 鼠标停上去看到的话。 */
  readonly title: string;
  /** 平时最底下写什么。 */
  readonly foot: string;
  /** 有没做完的事：最底下那行写成橙色。写的是停上去看到的全文。 */
  readonly warning?: string | undefined;
}
export function FolderFace({ name, members, height, acting, title, foot, warning }: FolderFaceProps) {
  const replaying = useContext(ReplayingRun);
  const running = members.find(member => member.id === acting), shown = members.length > FOLDER_ICON_LIMIT ? FOLDER_ICON_LIMIT - 1 : members.length;
  return <div className="canvas-drag canvas-folder" style={{ height }} title={title}>
    <header className="canvas-folder-title" style={{ height: FOLDER_TITLE }}><Icon name="folder" size={24} /><strong>{name}</strong><span>{members.length} 样</span></header>
    <div className="canvas-folder-icons" style={{ height: FOLDER_ICONS }}>{members.slice(0, shown).map(member => <span key={member.id} className={`tone-${componentAppearance(member.kind).tone}`} title={member.title} data-acting={member.id === acting}><ComponentIcon kind={member.kind} /></span>)}{members.length > shown && <em>+{members.length - shown}</em>}</div>
    {running ? <footer className="canvas-folder-foot"><i className="component-status-dot" aria-hidden="true" /><span>{running.title} {replaying ? '回放中' : '执行中'}</span></footer> : <footer className="canvas-folder-foot" data-warning={Boolean(warning)} title={warning}><span>{foot}</span></footer>}
  </div>;
}
