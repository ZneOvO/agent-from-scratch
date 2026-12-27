# 把 AgentStep 从 GitHub 发布到 EdgeOne

对外只分享 `https://agentstep.cn/`。首页有两个入口，`/?demo` 使用预设回复，`/?learn` 使用学习者自己的 API Key。第 9–11 关还会在另一个来源运行 Python 测试，访客无需单独打开沙箱。

## 首次发布

### 1. 准备 GitHub

确认要发布的改动已经合入 [ZneOvO/agent-from-scratch 的 main](https://github.com/ZneOvO/agent-from-scratch/tree/main)，尤其是 [`edgeone.json`](../edgeone.json)、[构建脚本](../scripts/edgeone-pnpm.sh) 和首页。Makers 只能读取 GitHub 上的提交。本地的 `dist/`、`.env` 和测试记录无需上传。

### 2. 从同一个仓库导入两个项目

在 [EdgeOne Makers 控制台](https://console.cloud.tencent.com/edgeone/pages) 选择导入 Git 仓库，授权 GitHub 时只选此仓库。先配置沙箱，再配置主站。项目名可改，输出目录按表填写。

| 控制台字段 | 沙箱 | 主站 |
| --- | --- | --- |
| 项目名 | `agentstep-sandbox` | `agentstep-web` |
| 生产分支 | `main` | `main` |
| 根目录 | `./` | `./` |
| 框架 | Vite | Vite |
| **输出目录** | **`dist/web-sandbox`** | **`dist/web`** |
| 生产环境自定义域名 | `sandbox.agentstep.cn` | `agentstep.cn` |
| DNSPod 主机记录 | `sandbox` | `@` |

两个项目都选「全球可用区（不含中国大陆）」。按[腾讯云的加速区域规则](https://cloud.tencent.com/document/product/1552/127403)，这个区域绑定自定义域名时不要求 ICP 备案。中国大陆访客使用自定义域名，平台默认的预览链接有时效。

- [构建环境](https://cloud.tencent.com/document/product/1552/127392)先用平台预装的 Node 24.18.0 启动 npm，再由构建脚本按 `package.json` 指定的 Node 24.19.0 和 pnpm 11.19.0 安装依赖、执行构建。保留本地的 `.node-version`。不要再给 Makers 添加指定 24.19.0 的 `.nvmrc`，否则平台会在执行安装命令前报版本切换失败。
- 两个项目共用 [edgeone.json 的安装、构建命令和响应头](https://cloud.tencent.com/document/product/1552/127389)。一次构建生成两个目录，各项目只发布表中对应的一个。不要把整个 `dist`、仓库根目录或旧预览包当作输出目录。
- 构建命令已设置 `VITE_SANDBOX_ORIGIN=https://sandbox.agentstep.cn`。不需要在项目里填写模型 Key、GitHub 令牌或腾讯云密钥。
- 核对生产分支及输出目录再点击「开始部署」。两个项目均开启生产环境自动部署。开发分支是否自动预览可单独设置。

### 3. 分别接入 DNS 和 HTTPS

1. 在每个项目的「域名管理」中[添加对应的自定义域名](https://cloud.tencent.com/document/product/1552/127404)，选生产环境。按提示在 [DNSPod](https://console.dnspod.cn/) 添加验证记录，完成归属权验证。
2. 为该域名选择 HTTPS 配置 → 申请免费证书 → 自动验证。按[免费证书说明](https://cloud.tencent.com/document/product/1552/127407)，申请后在一小时内配置好 CNAME。签发时间另计。
3. 在 DNSPod 的 `agentstep.cn` 下添加[默认线路 CNAME](https://cloud.tencent.com/document/product/1552/127409)。主机记录见表，**记录值用各自项目实际分配的目标**，不要附加 `https://` 或路径。若根域名已有邮件等记录，先检查冲突，别覆盖已有服务。
4. 等两个域名分别显示 CNAME 已生效、证书已配置。若主站另绑 `www`，建议统一跳转到根域名。两个地址的浏览器存档不互通。

## 发链接前检查

用中国大陆的宽带和手机热点分别打开无痕窗口，关闭代理，用电脑验证以下各项。跨境连接速度会受网络线路影响。

- 打开根域名，两个入口都能进。免 Key 体验不要求登录，不向模型服务发请求。退出演示后直接进入正式闯关，可带走演示方案。
- 从第 1 关进入演示，检查课程目录。依次打开 [第 9 关](https://agentstep.cn/?demo=coding-permissions)、[第 10 关](https://agentstep.cn/?demo=subagents)、[第 11 关](https://agentstep.cn/?demo=integrated)，实际运行测试或交付评测。首次运行需加载约 13.5 MB 的 Python 环境。
- 若后几关无法跑测试，检查沙箱的 `/pyodide/pyodide.asm.wasm` 返回 HTTP 200 和 `application/wasm`，主站的 `frame-src` 包含沙箱，沙箱的 `frame-ancestors` 允许主站。沙箱是供页面嵌入的，直接打开看不到课程。

## 后续更新

改动合入 `main` 后，[Git 集成](https://cloud.tencent.com/document/product/1552/127369)会分别触发两个项目构建。确认两边部署成功、提交号一致，再复测首页和沙箱。日常更新沿用原域名及 DNS。若要回退，将两个项目恢复到同一版已验证的代码。
