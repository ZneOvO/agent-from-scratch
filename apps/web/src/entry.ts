import './styles/home.css';
import { showHome } from './home';
import { openingScreen } from './opening';

// 首页不启动工作台，也不打开学习者的存档。原来的 ?demo 和 ?demo=关卡编号仍可直接分享。
const params = new URLSearchParams(location.search), root = document.getElementById('root')!;
if (params.has('learn') || params.has('demo')) {
  const opening = openingScreen();
  root.append(opening.element);
  import('./main').catch((error: unknown) => { console.error(error); opening.failed(); });
} else {
  showHome(root);
}
