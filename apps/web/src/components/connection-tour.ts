import { GREETING } from '../credentials/greeting';
import { API_DOCS_ENTRY } from '../levels/canvas/lookup';
import type { CoachStop } from '../ui/Coach';

/** 模型连接的逐栏介绍。文字照抄 docs/plans/browser-only/guide-popups-spec.md 第四节，要改先改那里。key 对应面板上的 data-coach。 */
/** 最后一栏：只有第一关任务 1 会接着打一次招呼，别的时候只保存。 */
const saveLines = (demo: boolean, greets: boolean): string[] => greets
  ? demo ? [`把线和卡插好，接着打一次招呼：“${GREETING}”。`, '演示里不调用真模型，不花钱，回复是预设好的。下面别的设置先不用动。']
    : [`把线和卡插好，接着打一次招呼：“${GREETING}”。会花一点点话费。`, '收到回复才算接通。下面别的设置先不用动。']
  : demo ? ['把线和卡插好。', '演示里不调用真模型，不花钱。下面别的设置先不用动。']
    : ['把线和卡插好。这里只保存，不发消息，不花钱。', 'key 对不对，要到下次点“运行”才知道。下面别的设置先不用动。'];
/** openDocs 打开“API 文档在哪看”。greets：点“保存并连接”以后会不会打招呼。 */
export const connectionStops = (demo: boolean, openDocs: () => void, greets = false): readonly CoachStop[] => {
  const filled = demo ? ['演示里已经填好。'] : [];
  return [
    { key: 'service', title: '模型服务', lines: ['电话打给哪一家。DeepSeek、Kimi 这些公司都提供模型，选您有账号的那家。', '还没有账号，可以选“试过，能用”里的。', ...filled] },
    { key: 'model', title: '模型名称', lines: ['一家有好几个模型。这里自动填好的型号可以直接用。', '要自己填或换型号，照服务商 API 文档里的名称填。网页上的产品名可能不同。', ...filled], more: { label: API_DOCS_ENTRY.title, open: openDocs } },
    { key: 'endpoint', title: '服务地址', lines: ['电话号码。程序往这个网址发消息。', '选好模型服务就自动填上，一般不用改。', ...filled] },
    { key: 'key', title: 'API key', lines: ['电话卡。那家靠它认出是您，话费也记在您账上。', demo ? '演示里放了一张占位的卡，不用填真的。' : '在那家的网站上新建一个，复制过来。它像密码，别发给别人。'] },
    { key: 'save', title: '保存并连接', lines: saveLines(demo, greets) },
  ];
};
