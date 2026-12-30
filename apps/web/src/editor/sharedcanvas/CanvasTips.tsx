import { CenterDialog } from '../../ui/CenterDialog';
import { Icon } from '../../ui/Icon';
import { ComponentIcon } from './ComponentGraphic';
import './canvas-tips.css';

/** 示意图独立于画布，不创建节点，也不占用真实端口。 */
function WireExample({ controls }: { controls: boolean }) {
  return <figure className="tips-example">
    <div className="tips-diagram" aria-hidden="true">
      <div className="tips-node">
        <strong><ComponentIcon kind="llm.call" />LLM Call</strong>
        {controls && <span>继续</span>}
        <span>文本</span>
      </div>
      <div className="tips-wires">
        {controls && <span className="tips-execution"><i /></span>}
        <span><i /></span>
      </div>
      <div className="tips-node">
        <strong><ComponentIcon kind="output" />实际输出</strong>
        {controls && <span>进入</span>}
        <span>文本</span>
      </div>
    </div>
    <figcaption>
      <span>圆形端口传数据</span>
      {controls && <span>方形端口接执行线</span>}
    </figcaption>
  </figure>;
}

export function CanvasTips({ controls, close }: { controls: boolean; close(): void }) {
  return <CenterDialog className="canvas-tips" title="搭建小提示" icon="book" close={close}
    actions={<button type="button" className="primary" data-autofocus onClick={close}>回到画布<Icon name="arrowRight" /></button>}>
    <WireExample controls={controls} />
    <dl className="tips-steps">
      <div>
        <dt><Icon name="component" size={18} />放置组件</dt>
        <dd>点击组件箱里的组件，或把它拖到画布上。双击组件打开设置。</dd>
        <dd>折角的纸只提供数据，紫色标题的组件负责做事。</dd>
      </div>
      <div>
        <dt><Icon name="send" size={18} />连接端口</dt>
        <dd>从右侧的输出接到左侧的输入。可以拖动，也可以依次点击两个端口。</dd>
        <dd>图中，蓝线把模型的回答送到实际输出。{controls && '紫色虚线指定执行顺序。'}</dd>
      </div>
      <div>
        <dt><Icon name="undo" size={18} />修改与撤销</dt>
        <dd>选中组件或连线，按 <kbd>Delete</kbd> 删除。误删时点底栏的“撤销”。</dd>
      </div>
    </dl>
  </CenterDialog>;
}
