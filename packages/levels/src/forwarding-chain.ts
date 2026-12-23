// 第四关的三份“搬家转寄”资料：一份引一份，连成一条线。清单、标准答案和两封信都在这里。
// 原文在 packages/levels/materials/forwarding/。改了原文里的数字、引用那一段或网址，这里要一起改，反过来也一样；
// packages/levels/tests/forwarding-chain.test.ts 会核对两边一致。
// 不放进 STATION_CABINET：那是五份柜内资料的，第五、七、八关按“正好五份”在用。
// 细案见 docs/plans/browser-only/level-04-redesign-spec.md 第四、五节。

/** 一条有标准答案的事实。field 是资料卡 answers 里的项名；sentence 是资料里直接写出答案的那句话。
 * question 是客人在信里怎么问；rule 是资料卡格式里这一项怎么写。 */
export interface ForwardingFact { field: string; answer: number | boolean; sentence: string; question: string; rule: string }
/** 一份资料。name 是资料名，也是快照的标题；material 相对 packages/levels/materials/；
 * reference 是引到下一份的那一段，网址在段尾，最后一份没有。 */
export interface ForwardingMaterial { name: string; url: string; material: string; facts: readonly [ForwardingFact, ForwardingFact]; reference: string | null }

const notice = (code: string) => `https://yizhan.example/notice/${code}`;
const material = (name: string, code: string, file: string, facts: [ForwardingFact, ForwardingFact], reference: string | null): ForwardingMaterial =>
  Object.freeze({ name, url: notice(code), material: `forwarding/${file}.md`, facts: Object.freeze(facts.map(fact => Object.freeze(fact))) as unknown as readonly [ForwardingFact, ForwardingFact], reference });

export const FORWARDING = Object.freeze({
  move: material('搬家转寄办法', 'q7k2m9xd', 'move', [
    { field: 'forwardMonths', answer: 3, sentence: '转寄从办好那天起管 3 个月。', question: '转寄管几个月？', rule: '转寄管几个月，写数字。' },
    { field: 'firstForwardFree', answer: true, sentence: '头一回办转寄不收钱。', question: '头一回办转寄收不收钱？', rule: '头一回办转寄是不是不收钱，不收钱就写 true，收钱就写 false。' }
  ], `办转寄要填一张转寄单。单子怎么填、什么时候交，写在《转寄单填写说明》里，网址是 ${notice('h4w8t3bn')}`),
  form: material('转寄单填写说明', 'h4w8t3bn', 'form', [
    { field: 'formDaysAhead', answer: 2, sentence: '转寄单要在搬家前 2 天交到登记台。', question: '转寄单要在搬家前几天交？', rule: '转寄单要在搬家前几天交，写数字。' },
    { field: 'proxySubmitAllowed', answer: false, sentence: '转寄单不能托人代交。', question: '能不能托人代交？', rule: '转寄单能不能托人代交，能就写 true，不能就写 false。' }
  ], `转寄到期以后还想接着转，要办续办。续办的规矩写在《转寄续办办法》里，网址是 ${notice('z6r1p5vc')}`),
  renewal: material('转寄续办办法', 'z6r1p5vc', 'renewal', [
    { field: 'renewalFee', answer: 2, sentence: '续办一次收 2 元。', question: '续办一次收几元？', rule: '续办一次收几元，写数字。' },
    { field: 'renewAfterExpiryAllowed', answer: false, sentence: '过了期再来，不能续办，只能重新填转寄单，从头办。', question: '过了期还能不能续办？', rule: '过了期还能不能续办，能就写 true，不能就写 false。' }
  ], null)
} as const satisfies Record<string, ForwardingMaterial>);
export type ForwardingKey = keyof typeof FORWARDING;
/** 三份资料，照引用的顺序：第一份引第二份，第二份引第三份。 */
export const FORWARDING_CHAIN: readonly ForwardingMaterial[] = Object.freeze([FORWARDING.move, FORWARDING.form, FORWARDING.renewal]);

/** 两封信开头那一段的前半：先读哪一份，顺着网址读到没有新的为止，再交资料卡。后半一项一行，只列这封信问到的。 */
const CARDS_FORMAT = [
  '请先读信里给的那一份资料。它提到别的资料并写了网址的，也要照那个网址去读；新读到的资料再提到别的，接着读，直到没有新的为止。全部读完，再只输出纯 JSON {"cards":[{"title":"...","sourceUrl":"...","notes":"...","answers":{}}]}。',
  '读了几份就做几张卡，一份一张。title 是资料的标题，sourceUrl 是它的网址，notes 非空。',
  '信里每个问题的答案，写进写着它的那份资料的卡的 answers 里，项名和写法如下。数字、true、false 都不加引号。'
];
const factsOf = (chain: readonly ForwardingMaterial[]) => chain.flatMap(item => [...item.facts]);
/** 一封信：format 是资料卡格式，页面上收在信下面的“附：给程序看的格式，不用读”里；text 是客人自己的话，只说想知道什么。 */
export interface ForwardingLetter { from: string; format: string; text: string; /** 信里给的那一份。 */ first: ForwardingMaterial; /** 要顺着读完的几份，照顺序。 */ chain: readonly ForwardingMaterial[] }
const letter = (from: string, opening: string, chain: readonly ForwardingMaterial[]): ForwardingLetter => Object.freeze({
  from, first: chain[0]!, chain,
  format: [...CARDS_FORMAT, ...factsOf(chain).map(fact => `${fact.field}：${fact.rule}`)].join('\n'),
  // 网址后面空一格再接下文，不直接跟标点。
  text: `${opening}《${chain[0]!.name}》${chain[0]!.url} 我想问清楚几件事：${factsOf(chain).map(fact => fact.question).join('')}`
});
/** 搬家的信：给第一份，要顺着查三份。导入和任务 3 用。 */
export const MOVING_LETTER = letter('爱问问题的客人', '我下个月搬家，想办转寄，只找到这一份：', FORWARDING_CHAIN);
/** 续办的信：给第二份，要顺着查两份。任务 2 用。 */
export const RENEWAL_LETTER = letter('转寄快到期的客人', '我的转寄快到期了，手上只有这一份：', FORWARDING_CHAIN.slice(1));
/** 发给模型的整封信：先是格式，空一行，再是客人的话。 */
export const forwardingLetterText = (item: ForwardingLetter) => `${item.format}\n\n${item.text}`;
