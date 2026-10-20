// The sketch format and the drawing canvas model (A10), stroke cleanup and grouping (A11),
// shape recognition (A12), meaning rules (A13), layout inference (A14), and the test set with
// its accuracy measurements (A21).
export * from './describe.js';
export * from './evaluate/metrics.js';
export * from './evaluate/report.js';
export * from './evaluate/synthetic.js';
export * from './evaluate/testSet.js';
export * from './geometry.js';
export * from './history.js';
export * from './layout/build.js';
export * from './layout/grid.js';
export * from './layout/pipeline.js';
export * from './improve.js';
// A sample drawing (the blog home page) for demos and the studio's mock API.
export { blogSketch, type FixtureHand } from './layout/sketchFixtures.js';
export * from './layout/xyCut.js';
export * from './meaning/engine.js';
export * from './meaning/relations.js';
export * from './palette.js';
export * from './preprocess.js';
export * from './recognize/accuracy.js';
export * from './recognize/classify.js';
export * from './recognize/dollarP.js';
export * from './recognize/features.js';
export * from './recognize/shortStraw.js';
export * from './recognize/templates.js';
export * from './render.js';
export * from './schema.js';
export * from './strokes.js';
export * from './synthetic.js';
export * from './types.js';
export * from './view.js';
