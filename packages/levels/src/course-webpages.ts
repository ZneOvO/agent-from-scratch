// 课程题目让模型读取的全部网页。课程网页库（apps/web/public/webpage-library）要为这里的每个网址准备一份快照。
// 题目里新增或改动网址时，这里要同步改，并重新生成快照：corepack pnpm webpage-library:build。
// packages/levels/tests/course-webpages.test.ts 会核对题目里出现的网址和这张表一致。
export const COURSE_WEBPAGES: readonly string[] = Object.freeze([
  'https://docs.python.org/3/tutorial/introduction.html',
  'https://docs.python.org/3/tutorial/floatingpoint.html',
  'https://docs.python.org/3/tutorial/controlflow.html',
  'https://docs.python.org/3/library/json.html',
  'https://docs.python.org/3/library/venv.html'
]);
