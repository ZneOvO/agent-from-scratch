import { fireEvent } from '@testing-library/react';

/** jsdom 不放动画，由测试说“放完了”。它没有 AnimationEvent，React 就改听带前缀的名字，所以两个名字都发。 */
export function endAnimation(target: Element, animationName: string) {
  for (const type of ['animationend', 'webkitAnimationEnd']) fireEvent(target, Object.assign(new Event(type, { bubbles: true }), { animationName }));
}
