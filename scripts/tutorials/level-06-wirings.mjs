/** 第六关三张接线图：画哪些组件、接哪些线、各放在哪。
 * 接线照 packages/levels/src/context-management.ts 的 GROUP_WIRES、CONTEXT_WIRE 和 CHECK_NODES；端口由 catalog.test.ts 核对。
 * nodes：at 是左上角；title 只在界面上另有名字时写。
 * wires：from、to 是“组件.端口”；via 是中间拐弯的位置，依次是 x、y、x；badge 是编号圆点的位置；old 表示要换掉的旧线。 */
const wire=(from,to,extra={})=>({from,to,...extra});

/** 第 2 轮：压缩组件群的 6 条数据线。 */
export const compactionGroupWiring={
 scale:.8,
 nodes:[
  {id:'read',kind:'context.read',title:'读取上下文 · 压缩',ports:['>context:messages'],at:[30,36]},
  {id:'split',kind:'context.split',ports:['<context:messages','>old:messages','>recent:messages'],at:[356,20]},
  {id:'update',kind:'context.update',ports:['<summary:string','<recent:messages'],at:[706,20]},
  {id:'prompt',kind:'system.prompt',title:'系统提示 · 压缩',ports:['>text:text'],at:[30,274]},
  {id:'messages',kind:'messages.build',title:'消息组装 · 压缩',ports:['<system:text','<history:messages','<currentInput:text','>messages:messages'],at:[356,226]},
  {id:'call',kind:'llm.call',title:'LLM Call · 压缩',ports:['<messages:messages','>text:text'],at:[700,274]},
 ],
 wires:[
  wire('read.context','split.context'),
  wire('split.old','messages.history',{via:[592,203,318],badge:[455,203]}),
  wire('prompt.text','messages.currentInput'),
  wire('messages.messages','call.messages'),
  wire('call.text','update.summary',{via:[942,203,672],badge:[806,203]}),
  wire('split.recent','update.recent'),
 ],
 texts:[{text:'里面写着“压缩要求”',at:[30,428]},{text:'“系统提示”端口空着',at:[356,437]}],
};

/** 第 2 轮：主流程的“历史消息”换个来源。 */
export const historySourceWiring={
 scale:.95,
 nodes:[
  {id:'load',kind:'session.load',ports:['>history:messages'],at:[40,44]},
  {id:'read',kind:'context.read',ports:['>context:messages'],at:[40,246]},
  {id:'messages',kind:'messages.build',ports:['<system:text','<history:messages','<currentInput:text','>messages:messages'],at:[440,120]},
 ],
 wires:[wire('load.history','messages.history',{old:true,via:[352]}),wire('read.context','messages.history',{via:[392]})],
 texts:[{text:'全部对话',at:[42,222]},{text:'摘要，加上之后的对话',at:[42,424]}],
 button:{label:'压缩',note:'接好以后，到“会话”的“上下文”里点',at:[748,200]},
};

/** 第 4 轮：“检查用量”接进主流程的 4 条执行线。 */
export const automaticCheckWiring={
 scale:.76,
 boxes:[{label:'压缩组件群',at:[150,238],size:[508,190]}],
 nodes:[
  {id:'load',kind:'session.load',ports:['>next:control'],at:[24,36]},
  {id:'check',kind:'context.check',ports:['<enter:control','>over:control','>under:control'],at:[312,22]},
  {id:'read',kind:'context.read',ports:['<enter:control'],at:[736,51]},
  {id:'compactRead',kind:'context.read',title:'读取上下文 · 压缩',ports:['<enter:control'],at:[172,284]},
  {id:'update',kind:'context.update',ports:['>next:control'],at:[438,284]},
 ],
 wires:[
  wire('load.next','check.enter'),
  wire('check.under','read.enter'),
  wire('check.over','compactRead.enter',{via:[540,208,130],badge:[330,208]}),
  wire('update.next','read.enter',{via:[696],badge:[696,300]}),
 ],
 texts:[{text:'……',at:[401,352]},{text:'写摘要，换掉旧内容',at:[455,268]}],
};
