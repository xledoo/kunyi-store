# 接 Waffo Pancake · 前后端搭建计划

> 日期：2026-12-03 · 状态：准备阶段，已搭好骨架，待定价 + 域名 + Waffo 测试账号后开工
> 项目名：社交热度反向指标 → 系列非标准指标站（首个指标：社交热度反向指标）
>
> **范围纠正（2026-12-04，用户）：本站点更像是他所有付费功能的支付接口，不仅仅是指标——指标只是其中一项。产品模型须是通用的付费功能/产品（`products` 不锁定指标，`indicator_ids` 改为通用的 `feature_ids` / `grants`），不要把站点写死成只卖指标。**
>
> **改名与定位（2026-12-04，用户）：项目文件夹改名为 kunyi-shop；站点就是一个商店，主要接支付功能，卖会员、课程等，指标只是会员权益的一部分，以此规避直接售卖指标的法律风险。产品模型：会员为主，指标作为会员权益（`grants`）发放，不单独作为投资建议产品售卖。指标本身也不归为“投资信号”，只是在某些情况下邮件提醒、某个指标达到了某个值而已——文案只陈述数值与阈值，不给买卖建议。**
> 定位：数据研究工具，不构成投资建议（上线前须律师审核，见 fu-peng-index README §七）

## 1. 选定的栈（已按你的免费过滤定）

**基座：FlareStarter（Apache-2.0，免费可商用可二开）**
- 位置：`~/workspace/indicator-site/`（刚 clone，`FlareStarter/flarestarter`）
- 栈：TanStack Start + Cloudflare Workers + D1 + Drizzle + Better Auth + Tailwind v4
- 自带、不用重写的东西：
- 用户系统：邮箱密码（强制验证）+ Google/GitHub OAuth、密码重置、删号
- 管理后台：角色、封禁、冒充登录、用户表、数据看板
- 中文 i18n：`/` 英文、`/zh` 中文，字典 `en.ts` / `zh.ts` 结构一致
- 内容管理：**只有 MDX 文件，没有后台发布**。`src/content/docs/`（Fumadocs 文档）+ `src/content/changelog/`（带 `published` 标记的更新日志）都是仓库里的 `.mdx` 文件，改完要提交 + 重新部署才能上线；没有博客列表、没有文章表、没有后台编辑器/草稿/定时发布。2026-12-04 用户指出这一点后已更正——之前计划里“内容管理：MDX”写得不准确。如果要 WordPress 式的“后台写文章 → 点发布”，需在 FlareStarter 上另加一个 DB 博客模块（见下）。
- 订单/订阅表 + webhook 幂等：`subscription`、`processed_webhook_events`（见下）
- 为什么不用 SaaSKit：它自带 Creem 但跑在 Vercel + Supabase，不是 Cloudflare；换 Waffo 也要改支付层，收益不如 FlareStarter 的中文 + 管理后台大。
- 为什么不直接在 `fu-peng-index/` 上扩：它现在是静态 Pages + 裸 Worker，没有用户系统、管理后台、CMS；FlareStarter 把这三样都给了，指标逻辑（H 计算、采样、提醒）作为模块迁进去更省事。

**原指标工程复用（`~/workspace/fu-peng-index/`，不动它，先当参考）：**
- `worker/src/compute.js` H 公式、阈值逻辑
- `worker/src/adapters.js` 数据源抽象层（SandBase / demo，§5.7）
- `worker/src/alerts.js` 提醒规则（只上穿触发 + 24h 冷却）
- `migrations/0002_billing.sql` 的表设计：`products` / `entitlements` / `magic_links` / `alert_subscriptions` / `alert_log` —— 迁到 FlareStarter 时按 Drizzle 重写，字段不变。

## 2. Waffo 接入点（已核实官方文档）

官方 SDK：
- `@waffo/pancake-ts`：TypeScript，零依赖，Node >= 20，自动 RSA-SHA256 签名，内置 webhook 验签公钥（test/prod）
- `@waffo/pancake-nextjs`：只给 Next.js App Router 用，TanStack Start 不用它
- 只需两个值就能起步：`WAFFO_MERCHANT_ID`（`MER_...`）+ `WAFFO_PRIVATE_KEY`（RSA PEM）

FlareStarter 里支付已经被抽象成一个接口，正好接 Waffo：

```ts
// src/features/billing/payment.ts —— 已有，无需改接口
interface PaymentProvider {
ensureCustomer(user, existingCustomerId): Promise<string>
createCheckoutSession(input: CheckoutInput): Promise<{ url: string}>
createPortalSession(customerId, returnUrl): Promise<{ url: string}>
parseWebhook(rawBody, signature): Promise<DomainEvent>
cancelSubscription(subscriptionId): Promise<void>
}
```

Stripe 的实现是 `src/features/billing/stripe.ts`（`createStripeProvider`），Waffo 照抄它的结构，新建 `src/features/billing/waffo.ts`（`createWaffoProvider`）：

| PaymentProvider 方法 | Waffo 对应做法 |
|---|---|
| `ensureCustomer` | Waffo 没有独立 Customer 对象；用本站 `user.id` 当 `buyerIdentity`，返回 `user.id`（不调 Waffo API） |
| `createCheckoutSession` | `client.checkout.authenticated.create({ productId: PROD_xxx, currency, buyerEmail, buyerIdentity: { userId}, successUrl, language: 'zh-Hans', includePaymentMethods})`，返回 `checkoutUrl` 跳转 |
| `createPortalSession` | `client.auth.createCustomerPortalLink()`，已登录用户自助管理订单/退款 |
| `parseWebhook` | `verifyWebhook(rawBody, X-Waffo-Signature)` —— **必须用 raw text，不能先 JSON.parse**，否则验签失败；再把 Waffo 事件翻译成 `DomainEvent` |
| `cancelSubscription` | 本项目 1 年/买断都是一次性，订阅暂时不用；先实现成空操作（幂等），以后有订阅再接 `client.customer(token).cancelSubscription()` |

Webhook 事件（至少订阅这几个）：
- `order.completed` → 发授权（写 `entitlements` + `orders`，生成 magic link）
- `refund.succeeded` → 撤销授权（`entitlements.status='revoked'`）
- `subscription.*` → 现阶段忽略（无订阅产品），先记日志

Webhook 路由：新建 `src/routes/api/webhooks/waffo.ts`，仿照已有的 `src/routes/api/webhooks/stripe.ts`（它已处理了 `handleWebhook` 的幂等 + 乱序守卫，复用 `billing.server.ts` 的 `applyDomainEvent`）。

**关键坑（官方文档明确写了）：**
- checkout 的 `successUrl` 必须是绝对 `https://`，且付款后不会自动跳回，要用户点 Done；成功页不能当作付款凭证，**发授权只认 webhook**，成功页只靠 `successUrl` 里自己拼的内部订单号做展示。
- `couponId` / `promotionCode` 绝不能从浏览器请求体里取，服务端定死。
- 订阅不支持微信/支付宝；微信支付每买家每月累计上限 ¥1,000，定价超了微信会隐藏——见 Waffo 调研。
- 私钥只放服务端（`wrangler secret put`），绝不进前端、绝不进仓库。

## 3. 要新加的表（Drizzle，迁自 fu-peng-index 0002）

FlareStarter 已有 `subscription`（单 Pro 计划）和 `processed_webhook_events`。本项目是“多指标 × 1年/买断”，要加：

- `products`：`slug`（如 `social-heat-1y` / `social-heat-lifetime` / `bundle-all-1y` / `bundle-all-lifetime`）、`indicator_ids` JSON、`billing`（`yearly|lifetime`）、`price_cents`、`currency`、`waffo_product_id`（`PROD_xxx`）
  - **通用化（2026-12-04，用户）：产品类别 = 课程、报告、工具、会员、指标，须支持日后扩充。`products` 加 `kind`（`course|report|tool|membership|indicator|…`，可扩展枚举/配置）、`feature_ids` JSON（替代仅指标的 `indicator_ids`，授权按 feature 粒度发）；新类别 = 加 kind 值 + 对应交付/授权模块，不改核心表。**
- `orders`：`waffo_order_id`、`user_id`、`product_id`、`amount_cents`、`currency`、`payment_method`、`status`（`paid|refunded`）、`created_at`
- `entitlements`：`user_id`、`product_id`、`indicator_id`、`status`、`expires_at`（NULL=买断）、`device_limit` 默认 2
- `magic_links`：只存 token 的 SHA-256，24h 有效，一次激活绑定设备，可吊销
- `alert_subscriptions` / `alert_log`：沿用 fu-peng-index 的设计（阈值上穿 + 冷却）

注册表：`src/db/schema.ts`；迁移：`pnpm db:generate` → `pnpm db:migrate:local`。

## 4. 前后端页面清单

| 页面 | 说明 |
|---|---|
| `/`、`/zh` 首页 | 指标介绍 + 实时 H 读数（演示数据先标明是演示）+ 方法论摘要 |
| `/pricing`、`/zh/pricing` | 定价页：单指标 1 年 / 买断、全站打包 1 年 / 买断；定价必须不登录可见（Waffo 审核要求） |
| `/indicators/social-heat-reversal` | 仪表盘：迁自 `fu-peng-index/pages/`（H 走势图、信号日志、公式卡、数据源卡）；未购买只看演示/摘要，购买后看全量 |
| `/app/account` | 已有 FlareStarter 的 account 页，扩展：我的授权、到期日、设备管理、提醒订阅（设阈值）、客服入口 |
| `/app/admin` | 已有管理后台，扩展：订单列表、授权列表、退款处理、指标管理 |
| `/docs/*`（MDX） | 方法论、回测说明、隐私政策、服务条款、退款政策（Waffo 审核要求，须公开可访问） |
| `/api/webhooks/waffo` | Webhook 入口（上） |
| `/api/checkout/waffo` | 建 checkout session（服务端，验登录 + 产品存在 + 价格服务端定死） |

## 5. 环境变量（待填，全部走 secret，不进代码）

```
WAFFO_MERCHANT_ID=MER_...
WAFFO_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----... # 测试与生产各一对，别混
WAFFO_PRODUCT_SOCIAL_HEAT_1Y=PROD_...
WAFFO_PRODUCT_SOCIAL_HEAT_LIFETIME=PROD_...
WAFFO_PRODUCT_BUNDLE_1Y=PROD_...
WAFFO_PRODUCT_BUNDLE_LIFETIME=PROD_...
BETTER_AUTH_SECRET=... # FlareStarter 已有
BETTER_AUTH_URL=https://<你的域名>
RESEND_API_KEY=... # 发授权链接 + 提醒邮件（先留空可跑，收费前接）
```

本地开发：`pnpm dev`（:3000），Waffo webhook 本地调试要 HTTPS 隧道（官方推荐 ngrok，`cloudflared` 也行；不要用 localtunnel，它会 strip `X-Waffo-Signature` 头）。

## 6. 实施顺序

1. **定价 + 域名 + Waffo 账号**（你的决定，见 §7）→ 才能建产品、拿 `PROD_xxx`、跑通测试支付
2. 装依赖 + 跑通 FlareStarter 本地（`pnpm install`，本机无 pnpm，需 `corepack enable pnpm`；`pnpm dev`）
3. 加表 + 写 `waffo.ts` + webhook 路由 + 翻译事件 → `DomainEvent`
4. 迁指标仪表盘 + H 计算 + 采样 Cron（13:00/13:15 UTC 两批，免费版 50 子请求上限）进 FlareStarter
5. 定价页 + 成功页 + 我的授权 + magic link 激活 + 设备绑定
6. 测试支付全链路（测试卡 `4576 7500 0000 0110`）→ webhook 幂等重放测试 → 退款撤销测试
7. 部署到自有域名 → Waffo 商店审核（1–3 工作日，需定价/隐私/条款/客服邮箱齐全）→ 切生产 key

## 7. 现在需要你定的三件事

1. **定价**：单指标 1 年 / 买断、全站打包 1 年 / 买断各多少钱？币种 USD 还是 CNY？（微信每月 ¥1,000 上限会影响定价）
2. **域名**：有没有现成域名？没有的话先定一个（Waffo 审核强制要求自有域名，不接受 `*.pages.dev`）。
3. **Waffo 账号**：去 waffo.ai 注册（个人，大陆身份证），先开测试模式，拿到 `MERCHANT_ID` + 测试私钥给我（走 Secure Vault，不要直接发聊天里）。

## 8. 还没做的提醒

- SandBase key 还没拿：真实采样、回测都还没跑，**先别卖**；仪表盘先标演示数据。
- 法律审核还没做：定位是数据研究工具、不构成投资建议，上线前须律师审核。
- Stripe 的代码留在仓库里不动（`stripe.ts` 保留），只把默认支付商切到 Waffo；以后要加 Stripe 再切回来不用重写。
