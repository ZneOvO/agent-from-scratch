// tsx loads the production geometry and React component, so tutorial silhouettes cannot drift.
import { register } from 'tsx/esm/api';
register();
await import('./render-diagrams.mjs');
