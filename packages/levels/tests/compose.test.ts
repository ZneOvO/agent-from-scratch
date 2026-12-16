import { describe, expect, it } from 'vitest';
import { parseMailingForm } from '../src';

const VALID_FORM = JSON.stringify({ destination: ' 码头镇 ', timesPerWeek: 3, lettersPerTime: 2, reminders: ['信封上写清收信人', '每封不超过 20 克', '傍晚五点前交到登记台'], extra: 'extra fields are not scored' });
describe('second level disclosed destination JSON rule', () => {
  const form = (destination: unknown) => JSON.stringify({ ...JSON.parse(VALID_FORM), destination });
  it.each(['码头镇', ' 码头镇 ', '寄往码头镇', '码头镇的奶奶家', '从山脚村寄到码头镇', '（码头镇）', '不寄码头镇'])('accepts the disclosed place marker and preserves raw destination: %s', destination => {
    const result = parseMailingForm(form(destination)); expect(result.ok).toBe(true); if (result.ok) expect(result.form.destination).toBe(destination);
  });
  it.each(['', '   ', 3, null, '山脚村', '码头', '码 头 镇', '河湾'])('rejects invalid place/type: %s', destination => { expect(parseMailingForm(form(destination)).ok).toBe(false); });
  it('allows alternative reminders, surrounding whitespace and extra fields', () => { expect(parseMailingForm(VALID_FORM).ok).toBe(true); expect(parseMailingForm(VALID_FORM.replace(' 码头镇 ', '码头镇')).ok).toBe(true); });
  it.each(['```json\n' + VALID_FORM + '\n```', VALID_FORM.slice(0, -1), VALID_FORM.replace(':3,', ':"3",'), VALID_FORM.replace(':2,', ':"2",'), VALID_FORM.replace(':3,', ':4,'), VALID_FORM.replace('信封上写清收信人', '   '), VALID_FORM.replace('码头镇', '山脚村'), '{"destination":"码头镇"}'])('does not repair invalid result %s', value => { expect(parseMailingForm(value).ok).toBe(false); });
});
