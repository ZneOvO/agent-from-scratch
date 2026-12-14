/** Explicitly isolated test entry. It is never registered in the production course. */
import { MemoryEvaluationService, type EvaluationServiceOptions } from '../src/service';
export function createTestEvaluationService(options: Omit<EvaluationServiceOptions, 'verifyRealSessionSources'>): MemoryEvaluationService {
  return new MemoryEvaluationService({ ...options, verifyRealSessionSources: () => false }, true);
}
