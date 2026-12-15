// 顶栏那个"刷新"按钮和恢复过程的说法。
// 纯网页版：后端就在页面里，刷新或关掉页面，正在进行的运行就中断了，没有"接回运行"这件事。
// 桌面版（阶段 5 删除）刷新后还能接回服务端的运行，所以保留原来的说法。
const local = import.meta.env.VITE_AGENT_BACKEND === 'local';

export const sessionRefreshCopy = local ? {
  /** 界面上不再出现"连接代次"。 */
  showGeneration: false,
  button: '刷新会话状态',
  buttonTitle: '刷新会话状态：重新读取已保存的会话和运行记录；排队的任务保持暂停。',
  reconnecting: '正在读取会话状态',
  unknown: '状态不确定，请点“刷新会话状态”',
  stages: { query: '查询有没有运行在进行', reconnect: '接上还在进行的运行', archive: '核对并恢复已保存的记录', settle: '核对运行的最终状态' },
} : {
  showGeneration: true,
  button: '恢复连接与已保存会话',
  buttonTitle: '恢复连接：接回还在进行的运行，运行上限不会重置；排队的任务保持暂停。',
  reconnecting: '正在重新连接这次运行',
  unknown: '状态不确定，请点“恢复连接”',
  stages: { query: '查询工作区活动权', reconnect: '接回原运行', archive: '核验并恢复已保存档案', settle: '核对运行终态与清理状态' },
};
/** 只在纯网页版出现：这个页面在等另一个标签页的运行结束。 */
export const otherTabNotice = '另一个标签页正在运行第五关的任务，这个页面现在不能操作。等它运行结束，或者把它关掉以后，这个页面会自动跟上。';
