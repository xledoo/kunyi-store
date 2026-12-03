# 本地开发（Windows）

项目：kunyi-shop，基于 FlareStarter。
线上地址：https://okunyi.com
（旧域 https://kunyi.us.ci 仍绑在同一 Worker）

## 1. 解压
把这个 zip 解压到任意目录，例如 `E:\Projects\kunyi-store`。
**不要**把解压后的目录放在 Google Drive 同步文件夹里直接开发——Drive 同步会和 `node_modules`、`.wrangler` 打架。正确做法：解压到本地普通目录开发，改完再部署；Drive 里的 zip 只当作备份/传输用。

## 2. 安装依赖
```powershell
cd E:\Projects\kunyi-store
corepack enable
pnpm install
```
没有 pnpm 时先装 Node 20+，再 `npm i -g pnpm`。

## 3. 本地配置
```powershell
cp .dev.vars.example .dev.vars
cp wrangler.example.jsonc wrangler.jsonc
```
在 `.dev.vars` 里填：
- `BETTER_AUTH_SECRET`：任意随机长字符串（本地用，和线上那个可以不一样，至少 32 字符）
- `BETTER_AUTH_URL`：`http://localhost:3000`
- 其他（Resend、Stripe、Waffo 等）没有就先空着，项目会优雅降级。

`wrangler.jsonc` 含真实生产 D1/KV id，已被 git 忽略。本机已填好生产段；换机器时从 `wrangler.example.jsonc` 复制后再填 id。

## 4. 本地跑起来
```powershell
pnpm db:migrate:local
pnpm dev
```
打开 http://localhost:3000。本地 D1 用 miniflare 模拟。

## 5. 部署到线上（PowerShell）

`package.json` 的 `pnpm deploy:prod` 用的是 Unix 写法 `CLOUDFLARE_ENV=production ...`，在 PowerShell 里会失败。Windows 用下面这两步：

```powershell
# 已 wrangler login 时不必再设 API Token
$env:CLOUDFLARE_ENV = "production"
pnpm build
pnpm exec wrangler deploy
```

不要直接 `wrangler deploy --env production`，否则会用到顶层占位 ID。环境是在 **build 时**经 `CLOUDFLARE_ENV` 烘焙进 `dist` 的。

schema 变更时先迁再生产库，再部署：

```powershell
pnpm db:migrate:prod
```

生产 secrets（`BETTER_AUTH_SECRET`、`ADMIN_EMAILS`）已写入 Worker，不进仓库；改密钥用 `pnpm exec wrangler secret put <NAME> --env production`，或 `wrangler secret bulk .prod.vars --env production`（`.prod.vars` 已 gitignore）。

## 已在线上建好的资源（2026-12-04 重建，都在本地 wrangler.jsonc）

- Account：`72b9d7e9b6ebbf28cc26cd1de5523824`
- Worker：`kunyi-shop` → https://okunyi.com（兼 https://kunyi.us.ci）
- D1：`flarestarter-db-prod`（`ebbeefb8-29eb-4648-a4fe-61b4574bae2c`，APAC）
- KV：binding `CACHE`（`84de7c7841c54185a9eb79f472a5a8ba`）
- R2：账号未开通。生产 `wrangler.jsonc` 里没有 `r2_buckets`，头像上传暂不可用。
- 管理员：`ADMIN_EMAILS` 为 `xledoo@gmail.com,kunyi673@gmail.com`。未配 Resend，线上邮箱验证是关掉的。
- 旧资源（已删，不要再用）：Worker `kunyi-indicator-prod`、D1 `75af8b64-...`、KV `kunyi-cache` / `e42b3e58...`。
- `www.okunyi.com` 已绑，Worker 内 301 到 `okunyi.com`（登录 cookie 只认 apex）。
- `workers.dev` 在绑定自定义域后默认关闭（`kunyi-shop.xledoo.workers.dev` 现为 404）。需要备用入口时在 production 段加 `"workers_dev": true` 再部署。

## 其他文件
- `DEVELOPMENT.md`：kunyi-shop 开发路线。
- `WAFFO_INTEGRATION_PLAN.md`：接 Waffo 收款的实施计划。
- `AGENTS.md`：这个仓库的开发约定（看一下再改代码）。
