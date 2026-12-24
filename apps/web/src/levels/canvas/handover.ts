// 几关之间接着用的两样：工牌上的那句话，和合好的“上下文组装”。引导照它写，演示给直接点进来的人备画布时也照它摆，两边就不会对不上。
// 这里不碰台词，演示那一边也能用。
import { MODULES } from '../../../../../packages/levels/src/modules';

/** 第二关写在工牌上的那一句。`{员工}` 换成她现在的名字。 */
export const BADGE_LINE = '你叫{员工}，在 AI 驿站接待客人。';
/** 第三关导入时换上的那一句，后面几关一直用它。 */
export const PLAIN_BADGE = '你叫{员工}，在 AI 驿站接待客人，回答寄信的问题。';
/** 第三关合的那一组：只管把消息叠好的四样。名字和“上下文组装”模块是同一个，照 MODULES 写；里面那张卡叫“消息组装”，别弄混。 */
export const STACK: readonly string[] = ['input.current', 'input.history', 'system.prompt', 'messages.build'];
export const STACK_NAME = MODULES.context.name;

/** 照这一句写的工牌，不管上面是谁的名字。 */
const written = (line: string): RegExp => new RegExp(`^${line.split('{员工}').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^，。\\n]+')}$`);
const GIVEN_LINE = written(BADGE_LINE), GIVEN = [GIVEN_LINE, written(PLAIN_BADGE)];
/** 去掉第二关给的那一句，不管名字是谁。别的话一个字不动。 */
export const withoutBadgeLine = (text: string): string => text.split('\n').filter(line => !GIVEN_LINE.test(line.trim())).join('\n');
/** 工牌的第一行就是引导给的那两句之一。 */
export const isGivenBadge = (text: string): boolean => GIVEN.some(line => line.test(text.split('\n')[0]!.trim()));
