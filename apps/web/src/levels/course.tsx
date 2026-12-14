import type { Draft, LevelManifest } from '@agent-learning/contracts';
import { EMPTY_ENDPOINT, EMPTY_MODEL } from '../../../../packages/levels/src';

export function initializeCourseDraft(level: LevelManifest, draft: Draft): Draft {
  if (level.id === 'call-tools') { draft.editorState.autoHistoryEnabled = true; return draft; }
  if (level.id !== 'connect-model') return draft;
  for (const binding of draft.solution.bindings) if (binding.kind === 'model') {
    if (binding.endpoint === EMPTY_ENDPOINT) binding.endpoint = '';
    if (binding.model === EMPTY_MODEL) binding.model = '';
  }
  return draft;
}
