# 本地开发（Windows）

项目：指标站，基于 FlareStarter，线上地址 https://kunyi.us.ci

## 1. 解压
把这个 zip 解压到任意目录，例如 `D:\projects\indicator-site`。
**不要**把解压后的目录放在 Google Drive 同步文件夹里直接开发——Drive 同步会和 `node_modules`、`.wrangler` 打架。正确做法：解压到本地普通目录开发，改完再部署；Drive 里的 zip 只当作备份/传输用。

## 2. 安装依赖
```powershell
cd D:\projects\indicator-site
corepack enable
pnpm install
```
没有 pnpm 时先装 Node 20+，再 `npm i -g pnpm`。

## 3. 本地配置
```powershell
cp .dev.vars.example .dev.vars
```
在 `.dev.vars` 里填：
- `BETTER_AUTH_SECRET`：任意随机长字符串（本地用，和线上那个可以不一样）
- `BETTER_AUTH_URL`：`http://localhost:3000`
- 其他（Resend、Stripe、Waffo 等）没有就先空着，项目会优雅降级。

## 4. 本地跑起来
```powershell
pnpm dev
```
打开 http://localhost:3000。本地 D1 用 miniflare 模拟，迁移用 `pnpm db:migrate:local`。

## 5. 部署到线上
需要 Cloudflare API Token（账号级，有 Workers / D1 / KV 权限），设为环境变量后：
```powershell
$env:CLOUDFLARE_API_TOKEN="你的 Token"
$env:CLOUDFLARE_ACCOUNT_ID="72b9d7e9b6ebbf28cc26cd1de5523824"
pnpm deploy:prod
```
注意：部署脚本是 `CLOUDFLARE_ENV=production pnpm build && wrangler deploy`，不要直接 `wrangler deploy --env production`，否则会用到占位 ID。

## 已在线上建好的资源（都在 wrangler.jsonc 里）
- D1：`flarestarter-db-prod`（75af8b64-e246-42f6-80d0-997baa84db02）
- KV：`kunyi-cache`（e42b3e58c2e048f6887e4b107f5df0fb）
- Worker：`kunyi-indicator-prod`，域名 kunyi.us.ci / www.kunyi.us.ci
- R2：账号未开通，wrangler.jsonc 里 R2 绑定已注释，头像上传暂不可用。

## 其他文件
- `WAFFO_INTEGRATION_PLAN.md`：接 Waffo 收款的实施计划。
- `AGENTS.md`：这个仓库的开发约定（看一下再改代码）。
