// 驿站资料柜：前五关换成“AI 驿站”主线后要读的五份资料，和每份资料里有标准答案的事实。
// 原文在 packages/levels/materials/cabinet/。改了原文里的数字，这里要一起改，反过来也一样；
// packages/levels/tests/station-cabinet.test.ts 会核对两边一致。
// 现在还没有关卡用它：第 3–5 关换题时从这里取网址和答案。细案见 docs/plans/browser-only/levels-01-05-storyline-spec.md 第三、四节。

/** 一条有标准答案的事实。field 是第 4 关资料卡里的字段名；sentence 是资料里直接写出答案的那句话。 */
export interface StationCabinetFact { field: string; answer: number | boolean; sentence: string }
/** 一份资料。name 是资料名，也是快照的标题；topic 是资料卡里的主题名；material 相对 packages/levels/materials/。 */
export interface StationCabinetMaterial { name: string; topic: string; url: string; material: string; facts: readonly [StationCabinetFact, StationCabinetFact] }

const material = (name: string, topic: string, slug: string, facts: [StationCabinetFact, StationCabinetFact]): StationCabinetMaterial =>
  Object.freeze({ name, topic, url: `https://yizhan.example/cabinet/${slug}`, material: `cabinet/${slug}.md`, facts: Object.freeze(facts.map(fact => Object.freeze(fact))) as unknown as readonly [StationCabinetFact, StationCabinetFact] });

export const STATION_CABINET = Object.freeze({
  mailing: material('寄信须知', 'mailing', 'mailing-rules', [
    { field: 'maxLetterGrams', answer: 20, sentence: '一封平信最重 20 克。' },
    { field: 'liquidAllowed', answer: false, sentence: '信封里不能装液体。' }
  ]),
  timetable: material('线路时刻表', 'timetable', 'timetable', [
    { field: 'harborRunsPerDay', answer: 3, sentence: '码头线每天 3 班，一周七天都发车。' },
    { field: 'foothillRunsOnSunday', answer: false, sentence: '山脚线周一到周六每天 2 班，周日不发车。' }
  ]),
  prices: material('价目表', 'prices', 'prices', [
    { field: 'urgentLetterPrice', answer: 3, sentence: '加急信 3 元一封。' },
    { field: 'receiptFree', answer: true, sentence: '回执不收钱。' }
  ]),
  lostAndFound: material('失物招领办法', 'lostAndFound', 'lost-and-found', [
    { field: 'keepDays', answer: 30, sentence: '捡到的东西在驿站保管 30 天。' },
    { field: 'feeCharged', answer: false, sentence: '领取不收钱。' }
  ]),
  parcels: material('代收包裹须知', 'parcels', 'parcels', [
    { field: 'freeStorageDays', answer: 3, sentence: '包裹到站以后，免费保管 3 天。' },
    { field: 'proxyPickupAllowed', answer: true, sentence: '可以托人代领，代领的人要带取件条。' }
  ])
} as const satisfies Record<string, StationCabinetMaterial>);
export type StationCabinetKey = keyof typeof STATION_CABINET;
export const STATION_CABINET_MATERIALS: readonly StationCabinetMaterial[] = Object.freeze(Object.values(STATION_CABINET));

/** 第 5 关固定题：两位客人的小测里各有两道，答案是整数。sentence 是资料里能直接读出答案的那句话。 */
export interface StationQuizQuestion { id: string; material: StationCabinetKey; question: string; answer: number; sentence: string }
export const STATION_QUIZ_QUESTIONS: readonly StationQuizQuestion[] = Object.freeze(([
  { id: 'max-weight', material: 'mailing', question: '一封平信最重可以是多少克？', answer: 20, sentence: '一封平信最重 20 克。' },
  { id: 'heavy-letter', material: 'mailing', question: '一封 50 克的信要付几元？', answer: 3, sentence: '一封 50 克的信，落在 41 克到 60 克这一档，要付 3 元。' },
  { id: 'harbor-runs', material: 'timetable', question: '码头线每天发几班？', answer: 3, sentence: '码头线每天 3 班：07:30、12:00、17:30。' },
  { id: 'foothill-runs', material: 'timetable', question: '山脚线每天发几班？', answer: 2, sentence: '山脚线周一到周六每天 2 班：08:00、15:00。' }
] satisfies StationQuizQuestion[]).map(question => Object.freeze(question)));
