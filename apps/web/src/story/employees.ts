// 驿站的员工：四个形象，长什么样、叫什么、她自己的台词。学习者自己选一位，名字可以改。
// 选谁和连接哪个模型没有关系。台词照抄 docs/plans/browser-only/level-01-redesign-spec.md 第五节，要改先改那里。
// 编号只用在代码和图片的文件名里，页面上看不到。图放在 public/characters/<编号>/，并在素材清单里登记。

export const EMPLOYEE_STATES = ['idle', 'talk', 'work', 'full', 'tidy', 'happy', 'confused'] as const;
/** 待机、说话、干活、桌子满了、整理、高兴、困惑。 */
export type EmployeeState = (typeof EMPLOYEE_STATES)[number];

/** 头像从整幅图里裁哪一块。单位是占画布边长的比例，画布是正方形。 */
export interface Face { x: number; y: number; size: number }

interface Profile {
  /** 默认名字。学习者没改名时用它。 */
  name: string;
  /** 一句性格，写在选人的卡片上。 */
  trait: string;
  /** 打来应聘时，电话里的第一句。 */
  ring: string;
  /** 每个状态有几帧。没写的状态用待机图。文件名是 `<编号>-<状态>-<帧号>.webp`，帧号从 1 开始。 */
  frames: Partial<Record<EmployeeState, number>>;
  face: Face;
  /** 自我介绍，一句一项。 */
  intro: readonly string[];
  /** 闲聊，点她随机说一句。 */
  chats: readonly string[];
}

const PROFILES = {
  whale: {
    // 老实，实在，有点笨手笨脚。说短话，不绕弯，偶尔冒一句傻话。
    name: 'DeepSeek', trait: '憨厚可爱', ring: '喂喂？是驿站吗？我、我想来上班！',
    frames: { idle: 4, talk: 4, work: 4, happy: 4, confused: 4 }, face: { x: .255, y: .085, size: .485 },
    intro: [
      '站长好！我是{员工}，往后这根线归我接。',
      '我不太会说漂亮话，念信可认真了。',
      '就是记性不牢，每通电话都像头一回。',
      '您要是听见扑通一声，那是我的尾巴。',
      '第一通得您打过来，我就守在电话边上。',
    ],
    chats: [
      '今天浪不大，适合多送几封信。',
      '尾巴刚才扫倒一摞信……已经捡回来了！',
      '要什么格式您直说，我老老实实照着写。',
      '您没写进信里的事，我是真不知道。',
      '您叫我先查，我就先查，一步一步来。',
      '做完别急着走，运行记录里都写着呢。',
      '夜班我不怕，鲸鱼睡觉只睡半边脑子。',
      '下雨不用给我送伞，我不怕湿。',
    ],
  },
  dragon: {
    // 不急不慢，有条理。不训人，也不卖弄。
    name: 'GPT', trait: '沉稳冷静', ring: '您好，我来应聘。现在方便说话吗？',
    frames: { idle: 4, talk: 4, work: 4, happy: 4, confused: 4 }, face: { x: .235, y: .06, size: .52 },
    intro: [
      '站长，您好。我是{员工}。',
      '我的习惯是先列清单，再动手。',
      '要求越具体，我交的东西越准。',
      '每通电话都是新的，上一通我不会记得。',
      '第一通请您打过来。我会接。',
    ],
    chats: [
      '信按时间排，不按心情排。',
      '一次只改一处，才知道是哪处起了作用。',
      '“写好一点”不好量，“三条以内”就清楚了。',
      '让我写明出处，您核对起来也快。',
      '没通过不要紧。先看记录，再改方案。',
      '我没有生气，只是在想事情。',
      '别急，一件一件来，都会办完。',
      '今天三件事，办完两件。第三件是喝茶。',
    ],
  },
  cat: {
    // 爱闹，爱接话，用感叹号最多。闹归闹，提示要说对。
    name: 'Gemini', trait: '调皮活泼', ring: '喂喂？猜猜我是谁！……啊，我是来应聘的。',
    frames: { idle: 4, talk: 4, work: 4, happy: 4, confused: 4 }, face: { x: .235, y: .105, size: .5 },
    intro: [
      '站长！我是{员工}，两只耳朵都竖着呢。',
      '有好玩的信先给我，不好玩的也给我。',
      '您一次说清几件事，我就按几件办。',
      '不过每通电话都是新的，上一通记不住啦。',
      '第一通您打过来，看我接得多快！',
    ],
    chats: [
      '左眼看信，右眼看钟。开玩笑的。',
      '那根线我没咬，是它自己晃的。',
      '您问得越细，我答得越准。不信试试？',
      '一封信问三件事？编上号，我就不容易漏。',
      '您没给的资料我看不见，翻口袋也没有。',
      '想知道我收到了什么？运行记录里都有。',
      '尾巴竖起来，就是有新信了。',
      '刚才那声喵不是我。……好吧，是我。',
    ],
  },
  reader: {
    // 客气，从容，说话像写信。不用感叹号。
    name: 'Claude', trait: '成熟优雅', ring: '您好，冒昧打扰。请问驿站还招人吗？',
    frames: { idle: 4, talk: 4, work: 4, happy: 4, confused: 4 }, face: { x: .235, y: .035, size: .515 },
    intro: [
      '站长，您好。我是{员工}，幸会。',
      '您慢慢说，我会听完再回。',
      '给我的材料，我会从头读到尾。',
      '只是电话一放下，方才的话就不记得了。',
      '第一通请您打来，我随时恭候。',
    ],
    chats: [
      '信我会读两遍。一遍看字，一遍看意思。',
      '先想，再写。多等一会儿，往往值得。',
      '要几条，请写明几条。说清楚也是体贴。',
      '同一句话换个问法，答案可能就不一样。',
      '我也会记错。要紧的数，请对一遍原文。',
      '花开了。夹一朵在书里，当书签。',
      '雨天适合读信，晴天适合回信。',
      '不必着急。茶还热着，信也还在。',
    ],
  },
} satisfies Record<string, Profile>;

export type StaffId = keyof typeof PROFILES;
export const STAFF_IDS = Object.keys(PROFILES) as StaffId[];
export const isStaffId = (value: unknown): value is StaffId => typeof value === 'string' && Object.hasOwn(PROFILES, value);

/** 学习者选了谁、给她起了什么名字。名字是空的就用默认名字。 */
export interface StaffChoice { id: StaffId; name: string }
/** 还没选过的人直接进了后面的关卡时，先由第一位顶上。 */
export const DEFAULT_STAFF: StaffChoice = { id: 'whale', name: '' };

export interface Employee extends Profile {
  /** 还没有人来应聘时是 null，画剪影。 */
  id: StaffId | null;
  /** 没改名时叫什么。 */
  defaultName: string;
}

const NOBODY: Employee = { id: null, name: '员工', defaultName: '员工', trait: '', ring: '', frames: {}, face: { x: 0, y: 0, size: 1 }, intro: [], chats: [] };

export function employeeFor(choice: StaffChoice | null): Employee {
  if (!choice) return NOBODY;
  const profile = PROFILES[choice.id];
  return { ...profile, id: choice.id, defaultName: profile.name, name: choice.name || profile.name };
}

/** 四位员工，没改过名的样子。 */
export const allEmployees = (): Employee[] => STAFF_IDS.map(id => employeeFor({ id, name: '' }));

/** 这个状态该放哪几张图。缺图或加载失败时退回待机图，再没有就返回 null，由剪影顶上。 */
export function artwork(employee: Employee, state: EmployeeState, broken: ReadonlySet<string> = new Set()): { state: EmployeeState; frames: string[] } | null {
  if (!employee.id) return null;
  for (const candidate of [state, 'idle'] as const) {
    const frames = Array.from({ length: employee.frames[candidate] ?? 0 }, (_, index) => `/characters/${employee.id}/${employee.id}-${candidate}-${index + 1}.webp`);
    if (frames.length && !frames.some(src => broken.has(src))) return { state: candidate, frames };
  }
  return null;
}
