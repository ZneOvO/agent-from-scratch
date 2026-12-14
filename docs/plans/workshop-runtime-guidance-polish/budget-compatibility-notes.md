# 输出8192与旧方法兼容契约

本文件为v1.0.0的预算边界契约。用户已经选择五关新组件8192、旧草稿手动升级，并要求旧成绩/未评测Run/通过版可继续使用。具体标识符可适配仓库，以下语义与历史复验边界必须实现。

## 最小边界

保留hash/fingerprint算法，增加服务器白名单内预算策略ID（实际命名待定，如legacy/output-8192-v1）。公开客户端只传受限ID，不传任意limits正文；服务器按levelId、policy及既有可调maxModelCalls选择完整规则。未知策略、放宽时间/context/调用次数的输入必须拒绝。不借此升级课程、评分或奖励版本。

CanvasCompileRequest目前无policy，service.compile总取当前manifest。应共享编译核心但分开普通请求解析和可信历史复验：历史必须先经过CanvasStore签名/workspace/origin核验，从完整快照匹配合法旧策略，再复算原methodHash/program/sourceMap/inputIdentity。method.limits与prepared.limits一致，不能只比较maxOutputTokens。

CanvasSnapshot(storage.ts:11–16)已保存method.limits、prepared.limits、canonical graph/program/dependencies/sourceMap/input。storage:60–87对snapshot签名、读取验证、receipt digest覆盖完整payload；完成物也保留完整method及所有accepted Run。可用可信旧记录恢复原预算，不补写旧证据。没有真实读取个人库，本结论基于schema和写读路径。

## 文档及操作

- 旧缺字段草稿解释为legacy，所有节点值及方法identity不变；新空文档明确current，新LLM8192。
- 复制旧LLM保留原值。旧文档新增LLM时，新节点8192与切current策略原子提交，其他节点原值不动。
- “采用新默认值”显式作用于当前选定实例，值与策略一起改；属于语义编辑，旧成绩保留但新方法按既有规则验证。
- 恢复最后通过版还原图、对应预算策略及原maxModelCalls；当前Workbench只恢复图/位置会遗漏maxModelCalls，需修。
- 跨关继承保留已有节点值，新关明确自己的策略，不能盲传上一关policy；旧L4→L5路径不再无条件覆盖所有token为4096。
- policy放文档graph外的显式非秘密字段，实际limits本已参与hash，不再重复把policy字符串塞入graph.config。
- 值＋policy＋保存元数据要同一事务/撤销/回滚；TeachingCanvas当前重建document会丢额外字段、semantic判断只比较graph（:138–166），不能仅外层挂字段导致undo恢复值却没恢复旧identity。

## L5专门兼容

SessionConfigurationSnapshot包含solution/program/limits，签名envelope重复核对program/bindings/limits并重算fingerprint。历史A/B材料不需重跑；SessionSubmissions.build主要已经按旧配置验签/构建，保留优势。

普通旧草稿可能没有任何历史Run，因此仅从历史快照取旧limits不足。利用现有ExecutionProfile，保留能重建旧依赖字节的服务器legacy bundle（L5 manifest/教学资源/execution-profile limits）。course依赖只有元数据和各关id/version，非全部manifest正文。旧指纹算法不变，legacy路径不新增参与hash的资源。

L5 draft可沿editorState.fieldValues保存受限policy；compile/start/configuration接口贯通，预检与实际启动必须选择同一规则。application.ts:332重建请求、WorkspaceApp:217–218、session-controller:26/235需防遗漏。服务端仍核查profile/limits一致性及generation授权。

旧配置可继续原A/B材料交付；主动升级后的新配置按现有规则要求同指纹材料。旧完整交付可以在原配置下恢复/查看/继续，不自动把当前新配置替换回去；无需新增跨任意历史配置的作品挑选系统。不得混拼旧A与新B，也不删除旧报告。避免扩大成全课程版本迁移：validation及session-submission当前固定level.version1.0.0。

新策略的per-call默认值和硬上限均为8192，可调范围1–8192；只改本项，所有其他预算维度、模型/工具次数、context、超时和证据大小限制保持。旧草稿展示实际旧策略与原值，组件内的“采用新默认值（8192）”是明确动作；给出方法变化提示，不串改其他实例。不新增长期冗余“默认来源”字段来猜测旧值；策略ID、原值与显式动作已经足够。

跨关创建尚不存在的新草稿一律使用该关current策略，已有继承节点值原样保留，后续新增实例才是8192。现存L5草稿缺policy按legacy；用户首次从旧L4创建新L5时使用current profile、保留导入的各实例输出值，不沿用旧导入函数强写4096。已存在的L5不因再次查看上关或教程而改变profile。采用默认、切策略和保存失败的回滚/撤销必须同时恢复值与策略；L5沿现有配置恢复/撤销能力实现，不为本任务重做整套编辑器。

## 必需反例

冻结本基线四关methodHash和L5fingerprint向量；升级后旧草稿无操作深等。旧已完成未评测Run零新增调用评测；完整旧L4通过版恢复、查成绩、导出并继承L5；旧已签名A/B四份材料交付，混指纹拒绝。

明确升级、撤销、重开、复制、新增多LLM、跨关继承矩阵；UI/compiler/runtime/出站字段均使用同策略，8192实际发送、8193拒绝。unknown policy、额外limits、伪造旧快照、跨workspace、放宽maxModelCalls/duration/context全部拒绝。原60/120s超时、context/body边界及length评分失败保持。
