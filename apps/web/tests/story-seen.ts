/** 第 1–5 关的开场和收尾先记成看过，员工先选好第一位，免得不看剧情的页面测试都要先关一次对话框。要看剧情的测试不调它。 */
const NAMES = [1, 2, 3, 4, 5].flatMap(level => [`level-0${level}/opening`, `level-0${level}/closing`]);
export function markStorySeen() {
  for (const key of ['agent-learning-story-seen', 'agent-learning-demo-story-seen']) localStorage.setItem(key, JSON.stringify(NAMES));
  for (const key of ['agent-learning-staff', 'agent-learning-demo-staff']) localStorage.setItem(key, JSON.stringify({ id: 'whale', name: '' }));
}
