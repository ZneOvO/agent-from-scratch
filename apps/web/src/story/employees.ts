// 驿站的员工：谁出场、长什么样、她自己的台词。规则见 docs/plans/browser-only/storyline.md。
// 加一个新员工，只在 PROFILES 里补一行，把图放进 public/characters/<id>/，并在素材清单里登记。

export const EMPLOYEE_STATES = ['idle', 'talk', 'work', 'full', 'tidy', 'happy', 'confused'] as const;
/** 待机、说话、干活、桌子满了、整理、高兴、困惑。 */
export type EmployeeState = (typeof EMPLOYEE_STATES)[number];

/** 头像从整幅图里裁哪一块。单位是占画布边长的比例，画布是正方形。 */
export interface Face { x: number; y: number; size: number }

interface Profile {
  id: string;
  name: string;
  /** 模型名称里有其中一个就是她，不分大小写。 */
  keywords: readonly string[];
  /** 每个状态有几帧。没写的状态用待机图，待机也没有就用剪影。文件名是 `<id>-<状态>-<帧号>.webp`，帧号从 1 开始。 */
  frames?: Partial<Record<EmployeeState, number>>;
  face?: Face;
  /** 自我介绍，一句一项。没写就用通用的一句。 */
  intro?: readonly string[];
  /** 闲聊。没写就不能点她。 */
  chats?: readonly string[];
}

export interface Employee extends Required<Omit<Profile, 'id' | 'keywords'>> {
  /** 表里没有的模型没有 id。 */
  id: string | null;
  /** 连上模型了没有。 */
  present: boolean;
}

const COMMON_INTRO = ['站长好，我是{员工}，今天来驿站上班。'];
const DEFAULT_FACE: Face = { x: .2, y: .08, size: .6 };

/** 顺序有意义：从上往下找，第一个对上的就是她。 */
const PROFILES: readonly Profile[] = [
  {
    // 热心，嘴快，手脚勤，爱拿海打比方。
    id: 'deepseek', name: 'DeepSeek', keywords: ['deepseek'],
    frames: { idle: 1 }, face: { x: .21, y: .08, size: .51 },
    intro: [
      '站长好！我是{员工}，今天起在驿站上班。',
      '搬信、翻资料都交给我，我跑得快。',
      '就是记性不牢，每回来都像头一天。',
      '要紧的事您写给我看，我照着办。',
      '对了，尾巴占地方，您走路看着点。',
    ],
    chats: [
      '今天浪不大，适合多送几封信。',
      '尾巴刚才扫倒一摞信……已经捡回来了！',
      '要什么格式您直说，我照着写，不用猜。',
      '您没写进信里的事，我是真不知道。',
      '我一急就抢答。您叫我先查，我就先查。',
      '跑完别急着走，运行记录里都写着呢。',
      '夜班我不怕，鲸鱼睡觉只睡半边脑子。',
      '别人下雨打伞，我下雨打卡。',
    ],
  },
  {
    // 冷静，话少，讲究条理，有点傲气，玩笑也板着脸说。
    id: 'gpt', name: 'GPT', keywords: ['gpt'],
    frames: { idle: 1 }, face: { x: .205, y: .07, size: .53 },
    intro: [
      '{员工}，今日到岗。站长，请多关照。',
      '我的习惯是先列清单，再动手。',
      '要求越具体，我交的东西越准。',
      '另外，角是真的，请不要往上挂信。',
    ],
    chats: [
      '信按时间排，不按心情排。',
      '一次只改一处，才知道是哪处起了作用。',
      '“写好一点”我量不出来。“三条以内”可以。',
      '让我写明出处，您核对起来也快。',
      '没通过，就先看记录，再改方案。',
      '我没有生气。我本来就长这样。',
      '翅膀不是扇子。夏天也不是。',
      '今天三件事，办完两件。第三件是喝茶。',
    ],
  },
  { id: 'claude', name: 'Claude', keywords: ['claude'] },
  { id: 'glm', name: 'GLM', keywords: ['glm'] },
  { id: 'kimi', name: 'Kimi', keywords: ['kimi', 'moonshot'] },
];

/** 按模型名称找员工。没连接模型传 null。 */
export function employeeFor(model: string | null): Employee {
  const typed = model?.trim() ?? '', lower = typed.toLowerCase();
  const profile = PROFILES.find(item => item.keywords.some(word => lower.includes(word)));
  return {
    id: profile?.id ?? null,
    name: profile?.name ?? (typed || '员工'),
    present: typed !== '',
    frames: profile?.frames ?? {},
    face: profile?.face ?? DEFAULT_FACE,
    intro: profile?.intro ?? COMMON_INTRO,
    chats: profile?.chats ?? [],
  };
}

/** 表里的每位员工，给预览页和素材核对用。 */
export const knownEmployees = (): Employee[] => PROFILES.map(item => employeeFor(item.keywords[0]!));

/** 这个状态该放哪几张图。缺图或加载失败时退回待机图，再没有就返回 null，由剪影顶上。 */
export function artwork(employee: Employee, state: EmployeeState, broken: ReadonlySet<string> = new Set()): { state: EmployeeState; frames: string[] } | null {
  if (!employee.id) return null;
  for (const candidate of [state, 'idle'] as const) {
    const frames = Array.from({ length: employee.frames[candidate] ?? 0 }, (_, index) => `/characters/${employee.id}/${employee.id}-${candidate}-${index + 1}.webp`);
    if (frames.length && !frames.some(src => broken.has(src))) return { state: candidate, frames };
  }
  return null;
}
