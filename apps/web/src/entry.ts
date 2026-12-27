import './styles/home.css';

// 首页不启动工作台，也不打开学习者的存档。原来的 ?demo 和 ?demo=关卡编号仍可直接分享。
const params = new URLSearchParams(location.search);
if (params.has('learn') || params.has('demo')) {
  void import('./main');
} else {
  const home = document.querySelector<HTMLTemplateElement>('#home')!;
  document.getElementById('root')!.append(home.content);
}
