import type { ReactNode } from 'react';
import { EmployeePortrait, useStill } from './EmployeePortrait';
import { LineTag } from './LineTag';
import { reactionFor } from './lines';
import type { ReactionKey } from './lines';
import { useEmployee } from './staff';

/** 圆头像，缩成一条的地方用。还没选人时是剪影。 */
export function EmployeeFace({ vacant = false, reaction = null }: { vacant?: boolean; reaction?: ReactionKey | null }) {
  const employee = useEmployee(vacant), still = useStill();
  return <span className="employee-face"><EmployeePortrait key={employee.id} employee={employee} state={(reaction && employee.id && reactionFor(reaction, employee)?.state) || 'idle'} still={still} /></span>;
}
/** 只有一句话，没有气泡。没有人或者没有话时什么也不画。 */
export function EmployeeSays({ vacant = false, reaction }: { vacant?: boolean; reaction: ReactionKey | null }): ReactNode {
  const employee = useEmployee(vacant), line = reaction && employee.id ? reactionFor(reaction, employee) : null;
  return line && <span className="employee-says-line">{line.text} <LineTag /></span>;
}
