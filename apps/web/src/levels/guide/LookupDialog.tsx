import { CenterDialog } from '../../ui/CenterDialog';
import type { LookupEntry } from '../canvas/lookup';
import { EntryWords } from './LookupMenu';

/**
 * 在屏幕中间单看随手查里的一条。问号、气泡底下的链接点开它：那时引导多半收成一条，看不到“随手查”，
 * 翻过去还会盖住正在填的设置。关掉就回到原来的地方，填了一半的还在。
 */
export function LookupDialog({ entry, close }: { entry: LookupEntry; close(): void }) {
  // 按键不往外传：外面的设置、结果也听 Esc，一次只关这一层。
  return <div style={{ display: 'contents' }} onKeyDown={event => event.stopPropagation()}><CenterDialog className="lookup-dialog" icon="book" kicker="随手查" title={entry.title} close={close} actions={<button type="button" className="primary" data-autofocus onClick={close}>知道了</button>}><EntryWords entry={entry} /></CenterDialog></div>;
}
