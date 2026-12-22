// 第一关任务 1：“保存并连接”以后接着打一次招呼，收到回复才算接通（level-01-redesign-spec.md 第四节）。
// 回复记在引导进度里，刷新以后还在；没打通只在这次打开期间记着，刷新以后再说“没打通”就是乱说。
import { useEffect, useRef, useState } from 'react';
import type { Diagnostic } from '@agent-learning/contracts';
import type { CanvasConnectionController } from '../../credentials/connection-controller';
import type { Greeting } from '../../credentials/greeting';

/** 没打通：为什么，是不是和上一次一样的毛病。 */
export interface MissedGreeting { readonly diagnostics: readonly Diagnostic[]; readonly again: boolean }
/** 连接面板用的。只在要打招呼的任务里给它，别的时候面板只保存。 */
export interface GreetingDesk {
  /** 收到的回复。还没打过、没打通都是 null。 */
  readonly said: Greeting | null;
  /** 上一次没打通，是 key 不对还是别的毛病。 */
  readonly missed: 'credential' | 'other' | null;
  /** 要重新保存了：上一次的回复、上一次的“没打通”都收掉。 */
  begin(): void;
  /** 打一次。收到回复是 true，没打通是 false；半路换了连接或者离开了是 null。 */
  dial(controller: CanvasConnectionController): Promise<boolean | null>;
}
/** 回复出来以后留多久给人读，再让“电话响了”出来。响铃自己还会再等 0.8 秒。 */
export const READ_MS = 2_200;

export function useGreeting({ on, said, demo, save }: {
  /** 现在这个任务要打招呼。 */
  on: boolean;
  said: Greeting | null;
  /** 演示里回复是预设好的，不写是哪个模型回的。 */
  demo: boolean;
  save(greeting: Greeting | null): void;
}): { desk: GreetingDesk | null; missed: MissedGreeting | null; reading: boolean } {
  const [missed, setMissed] = useState<MissedGreeting | null>(null), [reading, setReading] = useState(false);
  const latest = useRef({ on, said, save }); latest.current = { on, said, save };
  const live = useRef(true), last = useRef('');
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => { if (!reading) return; const timer = setTimeout(() => setReading(false), READ_MS); return () => clearTimeout(timer); }, [reading]);
  if (!on) return { desk: null, missed: null, reading: false };
  return {
    missed, reading,
    desk: {
      said, missed: !missed ? null : missed.diagnostics.some(item => item.code === 'CREDENTIAL_INVALID') ? 'credential' : 'other',
      begin: () => { setMissed(null); if (latest.current.said) latest.current.save(null); },
      dial: async controller => {
        const result = await controller.greet();
        if (!result || !live.current || !latest.current.on) return null;
        if (result.ok) { last.current = ''; setReading(true); latest.current.save({ reply: result.reply, model: demo ? '' : result.model }); return true; }
        const code = result.diagnostics[0]!.code;
        setMissed({ diagnostics: result.diagnostics, again: last.current === code }); last.current = code; return false;
      },
    },
  };
}
