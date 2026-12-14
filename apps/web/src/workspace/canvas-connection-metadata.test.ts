import { describe, expect, it } from 'vitest';
import { connectionFor } from './CanvasWorkbench';
describe('canvas connection inheritance and last-passed metadata lookup', () => {
  it('preserves imported native id/provider independently of graph binding id and options order', () => {
    const imported = { id: 'native-file-account', provider: 'commandcode', endpoint: 'https://explicit.example/v1', model: 'explicit/model', options: { thinking: 'disabled' as const, temperature: 0.2 } };
    const binding = { bindingId: 'inherited-model-port', kind: 'model' as const, endpoint: imported.endpoint, model: imported.model, options: { temperature: 0.2, thinking: 'disabled' as const } };
    expect(connectionFor(binding, [imported])).toEqual(imported);
    expect(connectionFor({ ...binding, endpoint: 'https://other.example/v1' }, [imported])).toMatchObject({ provider: 'custom', endpoint: 'https://other.example/v1' });
    expect(connectionFor({ ...binding, endpoint: 'https://other.example/v1' }, [imported]).id).not.toBe(imported.id);
  });
});
