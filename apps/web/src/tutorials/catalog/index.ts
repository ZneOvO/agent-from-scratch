import rawTutorials from './tutorials.json';
import { createTutorialRegistry, levelTutorialSchema } from '../schema';
/** Production content only; reading never applies a graph, configuration, or Run. */
export const productionTutorials = rawTutorials.map(value => levelTutorialSchema.parse(value));
export const tutorialRegistry = createTutorialRegistry(productionTutorials);
export function getLevelTutorial(levelId: string) { return tutorialRegistry.get(levelId); }
