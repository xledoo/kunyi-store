# kunyi-shop 开发说明

> 定位：一个商店，不是“指标站”。主要接支付功能，卖会员、课程、报告、工具等付费功能；指标只是会员权益的一部分，不是单独售卖的产品，更不是“投资信号”——指标只是在某些情况下邮件提醒、某个指标达到了某个值而已，文案只陈述数值与阈值，不给买卖建议。
>
> 线上地址：https://kunyi.us.ci（已部署 FlareStarter 默认页，仅为脚手架）
> 本地目录：`kunyi-shop/`（FlareStarter 克隆，TanStack Start + Cloudflare Workers + D1 + KV + Drizzle + better-auth）

---

## 一、为什么要开发

现在线上的站只是一个空壳，是 FlareStarter 脚手架自带的默认落地页，什么业务都没有：

1. **没有商品**：没有会员、课程、报告、工具这些可卖的东西，没有定价页，买家无从下单。
2. **没有支付**：没有接任何收款（Waffo 未接，Stripe 也未接），收不到钱。
3. **没有授权**：付了钱之后拿不到东西，没有“谁买了什么、用到什么时候、能在几台设备上看”的记录。
4. **没有指标内容**：社交热度反向指标的计算、展示、邮件提醒都还没迁进来，指标只是个研究结论，躺在报告文件里。
5. **过不了收款审核**：Waffo 上线收款前要审核，缺定价页、隐私条款、服务条款、客服邮箱这些页面，现在一个都没有，提交了也会被打回。
6. **还是别人的牌子**：首页写的是 FlareStarter，文案、Logo、定价都是模板的，不是你的商店。

所以要开发，就是把这个空壳变成一个能收钱、能交付、能过审核的商店。

---

## 二、要开发什么（按顺序做）

### 第 1 步：把商品模型改成通用的（基础，不做后面都白搭）
- 现状：FlareStarter 只有一个 Pro 订阅计划；旧指标工程的表是按“卖指标”设计的。
- 要做：
  - `products` 表加 `kind` 字段，取值 `course | report | tool | membership | indicator`，以后加新类别只加值，不改表结构。
  - `products` 用通用的 `feature_ids` / `grants`（替代只针对指标的 `indicator_ids`），一个产品授权哪些功能。
  - `orders`（订单：谁、买了哪个产品、多少钱、什么支付方式、是否退款）、`entitlements`（授权：谁、哪个产品、哪个功能、到期时间，买断则到期为空、设备上限默认 2 台）按 `WAFFO_INTEGRATION_PLAN.md` 里列的字段建表（Drizzle 迁移）。
- 验收：能建一个“会员 1 年”和一个“课程单买”两种产品，价格存在服务端，不由前端传。

### 第 2 步：接 Waffo 收款（核心，先跑通测试支付）
- 现状：只有 Stripe 的支付抽象，没接 Waffo。
- 要做（详见 `WAFFO_INTEGRATION_PLAN.md`）：
  - 用官方 SDK `@waffo/pancake-ts`，按 FlareStarter 的 `PaymentProvider` 接口写 `src/features/billing/waffo.ts`（`createWaffoProvider`），再加 Webhook 路由 `src/routes/api/webhooks/waffo.ts`。
  - Webhook 必须读原始请求体验签（`verifyWebhook`），不能先解析 JSON；事件至少处理 `order.completed`（发货）、`refund.succeeded`（收回授权），订阅类事件先记日志。
  - 付款成功后靠 Webhook 发货，不靠成功页跳转（Waffo 成功后不自动跳回，需买家点 Done）。
  - 密钥：去 waffo.ai 注册个人商户、开测试模式，拿到 `WAFFO_MERCHANT_ID` 和测试私钥，通过安全入口给我，不要贴在聊天里；产品在 Waffo 后台建，拿到 `PROD_xxx` 再填进 `products` 表。
  - 测试卡：`4576 7500 0000 0110`，任意未来过期日、任意 CVC。
- 验收：测试模式下一笔订单从下单 → 付款 → Webhook → 授权到账全通，退款后授权被收回。

### 第 3 步：会员与授权（交付的骨架）
- 要做：
  - 会员购买后发授权：会员权益包括看指标、看报告、课程折扣等，按 `grants` 发放。
  - 授权链接防转发：一次激活、绑定设备/浏览器（上限 2 台）、每次取数据服务端校验、可吊销。
  - 邮件发购买链接（Resend，未配则先在支付成功页直接展示链接，邮件作备份）。
  - 管理后台能看订单列表、授权列表、退款处理。
- 验收：一个账号买了会员，能在两台设备上看指标，第三台拒绝；退款后看不了。

### 第 4 步：指标内容迁进来（会员权益之一）
- 现状：指标逻辑在旧工程 `~/workspace/fu-peng-index/` 里（仅供参考，别直接改它）。
- 要做：
  - H 计算、采样、回测逻辑迁进 kunyi-shop（公式 H=(z笔记+z互动+z新增作者)/3，阈值 H≥2.0 且分位数≥0.95；三个核实过的案例见研究报告，不可编造）。
  - 数据源先接 SandBase 免费接口（每天 100 次免费调用，采样计划每天 50 次；需你注册后提供 API Key），不要锁死小红书，数据源做抽象层，换源只改配置。
  - 指标页只对有授权的会员展示，未授权显示购买入口；页面标注数据来源与“不构成投资建议”。
  - 邮件提醒：指标达到设定阈值时发邮件，只在上穿阈值时触发、带 24 小时冷却期防刷屏；文案只说“指标达到了 X”，不给买卖建议。
- 验收：回测先跑通、信号可验证，再上线展示；没回测过的指标不上架。

### 第 5 步：过 Waffo 审核要的页面（不做审不过）
- 要做（全部不登录可见，链接放页脚）：
  - `/pricing` 定价页：每个产品的名字、价格、计费周期（一次付费 / 订阅、是否自动续费）、包含的功能。
  - 隐私政策、服务条款页（可用 Waffo 官方模板起草，再按实际改）。
  - 客服邮箱：真实、有人看的邮箱，展示在网站上，且与 Waffo 后台提交的一致。
  - 首页改成你自己的商店介绍：卖什么、给谁、怎么用，第一眼能看懂。
- 验收：按 Waffo 官方审核清单逐项自查一遍再提交，审核一般 1–3 个工作日。

### 第 6 步：品牌与内容（MDX，不用另搭 CMS）
- 要做：
  - 把 FlareStarter 的名字、Logo、文案换成 kunyi-shop；首页、定价页做中文（`/zh` 已有中英文路由，字典 `en.ts` / `zh.ts` 必须结构一致）。
  - 内容管理保持 MDX 文件方式：文档放 `src/content/docs/`，更新日志放 `src/content/changelog/`，改文件、提交、重新部署即发布。
- 验收：首页不再出现 FlareStarter 字样，中英文切换正常。

### 第 7 步：上线前收尾（再卖之前必须完成）
- 域名：`kunyi.us.ci` 是 DNSHE 免费子域名，Waffo 审核有被拒风险，且 1 年到期需续期；正式收款前换成自己注册的 `.com`（Cloudflare Registrar 约 $11.17/年），再提交审核。
- R2：账号还没开通，头像上传暂时不可用；要在 Dashboard 开通 R2 后，把 `wrangler.jsonc` 里注释掉的 R2 绑定加回来再部署。
- Token：当前 Cloudflare API Token 2026-12-11 到期，过期前换新的。
- 法律：上线卖之前做律师审核（香港 + 内地证券法方向）；页面挂“不构成投资建议”，不承诺收益，不做个性化建议。

---

## 三、本地怎么跑（摘要，详见 LOCAL_DEV.md）

```powershell
pnpm install
cp .dev.vars.example .dev.vars   # 填 BETTER_AUTH_SECRET、BETTER_AUTH_URL=http://localhost:3000
pnpm dev                          # http://localhost:3000
pnpm db:migrate:local             # 本地 D1 迁移
```

部署（不要直接 `wrangler deploy --env production`，会用到占位 ID）：

```powershell
$env:CLOUDFLARE_API_TOKEN="你的 Token"
$env:CLOUDFLARE_ACCOUNT_ID="72b9d7e9b6ebbf28cc26cd1de5523824"
pnpm deploy:prod
```

线上已有资源：D1 `flarestarter-db-prod`、KV `kunyi-cache`、Worker `kunyi-indicator-prod`，都在 `wrangler.jsonc` 里配好了。

---

## 四、文件地图

- `WAFFO_INTEGRATION_PLAN.md`：接 Waffo 的实施计划（SDK、接口映射、表结构、页面清单）。
- `LOCAL_DEV.md`：本地开发步骤。
- `AGENTS.md`：这个仓库的开发约定（改代码前看一眼：环境变量只从 `@/lib/env` 读、i18n 双语字典、Drizzle 迁移流程）。
- `~/workspace/fu-peng-index/`（旧工程，仅参考）：指标 H 计算、采样、提醒、计费表设计的原始实现。
- `~/workspace/research_notes/fu-peng-xiaohongshu-index-20261203-1244/report.md`：指标研究报告（公式、核实过的案例、数据源抽象层设计）。
