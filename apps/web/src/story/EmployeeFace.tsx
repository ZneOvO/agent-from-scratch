import type { ReactNode } from 'react';
import { EmployeePortrait, useStill } from './EmployeePortrait';
import { LineTag } from './LineTag';
import { reactionFor } from './lines';
import type { ReactionKey } from './lines';
import { employeeFor } from './employees';
import type { StaffChoice } from './employees';
import { useEmployee } from './staff';

/** 圆头像，缩成一条的地方用。还没选人时是剪影。 */
export function EmployeeFace({ vacant = false, reaction = null, still = false }: { vacant?: boolean; reaction?: ReactionKey | null; still?: boolean }) {
  const employee = useEmployee(vacant), reduced = useStill();
  return <span className="employee-face"><EmployeePortrait key={employee.id} employee={employee} state={(reaction && employee.id && reactionFor(reaction, employee)?.state) || 'idle'} still={still || reduced} /></span>;
}
/** 只写名字：起过就用起的，没起就用默认的。 */
export function StaffName({ choice }: { choice: StaffChoice }): ReactNode { return employeeFor(choice).name; }
/** 只有一句话，没有气泡。没有人或者没有话时什么也不画。 */
export function EmployeeSays({ vacant = false, reaction }: { vacant?: boolean; reaction: ReactionKey | null }): ReactNode {
  const employee = useEmployee(vacant), line = reaction && employee.id ? reactionFor(reaction, employee) : null;
  return line && <span className="employee-says-line">{line.text} <LineTag /></span>;
}
