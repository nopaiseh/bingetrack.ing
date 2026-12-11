# 单人管理与 Passkey

网站只有一个管理员（站长）。公开页面匿名读取；`/manage`、`/settings` 和每个写入用的 Server Action 都会先向 Supabase Auth 验证用户，再调用 `is_site_owner()` 核对是否为站长（`lib/auth/server.ts` 的 `requireOwner`）。数据库的 RLS 使用同一张 `site_owner` 表：这张表只有一个槽位，普通用户不能写入。公开页面、Passkey 会话和 `/auth/confirm` 只用 `NEXT_PUBLIC_SUPABASE_URL` 与 `NEXT_PUBLIC_SUPABASE_ANON_KEY`。服务端生成一次性登录链接时（设置页的 Agent 链接、`/auth/agent-login`、仅开发环境的 `/auth/dev-login`）读取 `SUPABASE_SECRET_KEY`，没有则使用 `SUPABASE_SERVICE_ROLE_KEY`。生产环境配置的是 `SUPABASE_SERVICE_ROLE_KEY`，不设置 `SUPABASE_SECRET_KEY` 或 `AGENT_LOGIN_TOKEN`。`AGENT_LOGIN_TOKEN` 留空时 `/auth/agent-login` 返回 404。

## 密码策略

本站登录面以 Passkey 与一次性链接为主，**应用层目前没有注册／改密／重置密码入口**。密码相关端点仍可能经 Supabase Auth（GoTrue）直接触达，因此策略分三层：

| 层     | 作用                                             | 落点                                                                                                                                                                                                                                                                                                               |
| ------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **L1** | GoTrue 硬约束（真正挡住直连设密）                | 生产 Auth **控制台**（`config.toml` 不会自动推到生产）：`Minimum password length = 15`、`Password requirements = No required characters`、`Secure password change = true`；Free 计划无「泄露密码防护」，保持关闭                                                                                                   |
| **L2** | 应用层统一校验（为将来任何密码流程预置唯一入口） | `lib/auth/password-policy.ts`（`assertPasswordAcceptable`）+ 服务端词表 `lib/auth/password-blocklist.server.ts` + HIBP range API（k-匿名，只发 5 位前缀，`Add-Padding: true`，超时 1500 ms **fail-open**，Sentry warning `password_hibp_unavailable` 不含密码派生数据）。词表与 HIBP **仅服务端**，不进前端 bundle |
| **L3** | 站长账号保持无密码                               | 运维建号不设密码；继续只用 Passkey + 一次性链接。L1 的 Secure password change 用于抬高「被盗会话偷偷设密」成本                                                                                                                                                                                                     |

规则摘要：最小 **15** 码点（NFKC，不 trim）；最多 **64** 码点且 UTF-8 **≤72** 字节；不强制四类字符混合；拒绝全同／顺序／键盘行／邮箱本地部分与站名词；先本地词表再 HIBP（出现次数 ≥1 即拒）。本地 `supabase/config.toml` 已同步 `minimum_password_length = 15`、`password_requirements = ""`、`secure_password_change = true`——**生产须在控制台单独改，且需阁主逐条批准**。旧密码不强制立即改；若将来出现设密／改密／重置，必须在服务端先 `assertPasswordAcceptable` 再调 Supabase。

## 认证方式

- 登录只用 Passkey（Supabase 原生 Passkey，目前是 Experimental）。没有公开注册、邮箱登录表单或找回密码接口。
- 首次绑定和凭证全部丢失后的恢复，都由站长在本地用运维工具生成一次性登录链接。打开 `/auth/confirm` 只会看到确认页；点击「Continue / 继续登录」后才会验证凭证并进入 `/settings` 绑定 Passkey。直接 GET（聊天预览、预取）不会消耗链接，也不会写入登录 Cookie。
- `/settings` 管理凭证：添加、重命名、移除，显示每个凭证的最后使用日期。界面不允许移除最后一个凭证，移除前要重新做一次 Passkey 验证。注意这只是界面保护，Supabase 的凭证 API 本身仍由该用户会话授权，服务端没有数量约束。
- 30 分钟无操作自动登出。计时组件挂在根布局，不随导航栏在管理区卸载；只有指针、键盘、滚动、触摸和回到前台算活动。标签页通过 localStorage 与 BroadcastChannel 共享活动时间，一个标签登出会登出其余标签（`lib/auth/idle.ts`、`components/IdleSession.tsx`）。真实操作最多每分钟 `POST /auth/activity` 一次，所以服务端记下的时间最多比最后一次操作早大约 1 分钟。浏览器直接调用 Supabase RPC 不经过这道 30 分钟检查；管理页、Server Action 和进入 proxy 的路径会查。闲置超时后，如果还没打开这些页面，浏览器里的 Supabase 令牌仍然可以直接请求 Supabase，数据库的 RLS 继续生效。
- 服务端把签过名的最近活动时间放在 HttpOnly、Secure、SameSite=Lax 的 Cookie 里，时间戳绑定用户 id。HMAC 子密钥用 HKDF-SHA256 从已有的 `SUPABASE_SECRET_KEY`（未设置则用 `SUPABASE_SERVICE_ROLE_KEY`）派生，info 为 `bingetrack-idle-cookie-v1`，不拿原始密钥签名，也不新增环境变量。两者都缺失时活动 Cookie 无法核验，已登录访问管理区会被登出，管理功能不可用。魔法链接、开发登录和 Agent 登录在签发会话时写下第一枚 Cookie；Passkey 登录只在浏览器完成 WebAuthn，把 access/refresh token 交给 `POST /auth/passkey`，由服务端 `setSession` 写入 HttpOnly 会话 Cookie 并尽量刷新令牌后写下第一枚活动 Cookie，客户端再上报 `/auth/activity`，第一次 401 会再试一次。刚完成本次认证约 2 分钟内如果 Cookie 还没写上，或浏览器里还留着验不过的旧 Cookie，活动接口可以补写一枚当前用户的 Cookie。这个窗口优先看访问令牌里带时间戳的 `amr`（服务端校验后的值，用服务器时钟比较）。实验性的 Passkey 令牌如果只有方法名、没有可解析的时间戳，才改用 `getUser()` 读到的 `last_sign_in_at`。有 `amr` 时间戳时不再看 `last_sign_in_at`，所以一份已经过期的 `amr` 不能被最近的登录时间救回来。绝不使用令牌的 `iat` 或 `exp`，刷新 access token 不能重新打开窗口。`last_sign_in_at` 是账号级字段：同一账号在另一台设备登录，会让这个账号其他会话的两分钟补记窗口也打开。已经超时的活动 Cookie 本身不算有效活动；只有没有有效 Cookie，并且认证时间仍在窗口内，才会补写。
- 退出通过 `POST /auth/logout`；`GET` 只会跳回首页，防止链接预取或跨站图片把站长登出。已经登录后的活动上报若返回 401，浏览器会立刻登出。Passkey 登录当下这一次如果最终仍是 401，会先说明空闲保护没能启动，再登出并回到 `/?authError=activity`。
- `proxy.ts` 只为 `/manage`、`/settings`、`/auth` 刷新会话，并给这些响应加 `Cache-Control: private, no-store`。公开页面不读 Cookie，也就不会把会话写进公开缓存，也不会在那些页面上因空闲而清会话。已登录且路径会进入 proxy 时，proxy 只读取活动 Cookie：缺失、签名无效、用户不匹配或超过 30 分钟都会清除 Supabase 会话、把活动 Cookie 设为过期，并重定向到 `/`。`GET /auth/confirm` 不做这次检查，避免过期会话把一次性登录链接的查询串冲掉。`requireOwner()` 在渲染管理页和 Server Action 时再查一次同一枚 Cookie，失败同样登出、清掉活动 Cookie 并回到首页。`POST /auth/logout` 也会清掉它。proxy 不写入新的活动时间，因此令牌刷新、预取和 RSC 请求都不能延长空闲期限。合并后，还没有这枚 Cookie 的已有会话会在第一次访问 `/manage` 或 `/settings` 时被登出一次。
- `/auth/dev-login` 只在 `next dev` 下可用，生产构建一律返回 404。
- `/settings` 支持站长一键生成「Agent 临时登录链接」。生成时服务端读取 `SUPABASE_SECRET_KEY`，未设置则使用 `SUPABASE_SERVICE_ROLE_KEY`。链接形如 `/auth/confirm?token_hash=...&type=magiclink&next=/manage`，1 小时内有效，只能验证 1 次。Agent 打开后要点击「Continue / 继续登录」才会登录并进入 `/manage`。
- `/auth/agent-login` 供远程浏览器 Agent（Grok Bot）在无法调用本地硬件 Passkey 时按固定口令登录。仅当服务端环境变量设置了 `AGENT_LOGIN_TOKEN`（同时配好 `OWNER_EMAIL`，以及 `SUPABASE_SECRET_KEY` 或 `SUPABASE_SERVICE_ROLE_KEY`）时启用；未设置口令时 GET 与 POST 一律返回 404。生产环境不设置 `AGENT_LOGIN_TOKEN`，接口保持关闭。口令只能放在 `POST /auth/agent-login` 的 `Authorization: Bearer <口令>` 里。`?next=/manage` 可以指定站内回跳，但查询串、JSON 和表单中的 `token` 一律返回 401，已启用时的 GET 返回 405。口令用 SHA-256 摘要做常量时间比较。通过后签发站长 Cookie 会话并 303 跳转。不要把口令放进 URL，否则会进入浏览器历史、访问日志和 Referer。

## 首次上线步骤

1. 确认基线与后续迁移已通过合并进 `main` 由 Supabase GitHub 集成应用到生产（单人管理所需的结构已包含在基线迁移中），然后部署应用。
2. 在 Supabase Authentication 中：
   - 关闭新用户注册、匿名登录和所有不用的登录方式，启用 Passkey。
   - RP display name 填 `bingetrack.ing`，RP ID 填 `bingetrack.ing`；Origins 只列 `https://bingetrack.ing` 和 `https://www.bingetrack.ing`。
   - Site URL 设为正式域名。
   - RP ID 绑定之后不要再改，否则已有凭证全部失效。Vercel 的随机预览域名不能使用生产 Passkey。
3. 用下面的运维工具创建站长账号并生成初始化链接。工具不发邮件，站长邮箱只写在本地被忽略的配置里。
4. 站长亲自打开链接并点击「Continue / 继续登录」，在 `/settings` 用 Touch ID / Face ID / 密码管理器完成绑定。建议绑定两个独立的凭证，退出后分别验证能否登录。
5. 验证：匿名访客能正常浏览；站长能增删改；其他账号不能直接写表或调用 RPC；退出与会话刷新正常。真实设备上的验证必须由站长本人完成，自动化测试不能代替。

Supabase SDK 或 API 升级后，要重新验证 Passkey 的注册、登录、重命名和移除流程。

## 初始化与恢复工具

在根目录的 `.env.local` 里补充以下变量（保留其他已有变量），文件权限设为 `600`：

```dotenv
NEXT_PUBLIC_SUPABASE_URL=你的项目 URL
NEXT_PUBLIC_SITE_URL=https://www.bingetrack.ing
OWNER_EMAIL=站长邮箱
SUPABASE_SECRET_KEY=仅用于本地运维的 Supabase secret key
```

不要把密钥发到聊天里，也不要放进任何 `NEXT_PUBLIC_` 变量。

上面的 `SUPABASE_SECRET_KEY` 只给本机 `npm run owner:login` 使用，这个脚本不会读取 `SUPABASE_SERVICE_ROLE_KEY`。已经部署的网站在生成一次性链接时如果没有 `SUPABASE_SECRET_KEY`，会改用 `SUPABASE_SERVICE_ROLE_KEY`。生产环境配置的是 `SUPABASE_SERVICE_ROLE_KEY`，不设置 `SUPABASE_SECRET_KEY` 和 `AGENT_LOGIN_TOKEN`。

首次初始化（创建账号并指定站长）：

```sh
npm run owner:login -- --create
```

工具只会把该邮箱对应的用户 ID 设为站长，已有站长时拒绝替换。

凭证全部丢失时重新生成登录链接（不会创建新账号，也不会更换站长）：

```sh
npm run owner:login
```

链接写入被忽略的 `.local-admin/login-link.txt`（权限 `600`）。它是临时登录凭证：不需要 SMTP，不要粘贴到聊天、提交到 Git 或出现在日志里，用完立即删除该文件。

## 本地开发与 CI

- 本地 Supabase 配置已关闭注册，并启用 `localhost` 作为 RP。绑定测试凭证要用 `http://localhost:3000`，不能用 `127.0.0.1` 或生产项目的凭证代替；公开页面的 E2E 仍可使用 `127.0.0.1`。
- 本地开发可以访问 `/auth/dev-login` 直接以 `OWNER_EMAIL` 登录，需要在 `.env.local` 配置 `OWNER_EMAIL` 和 `SUPABASE_SECRET_KEY`（或本地的 `SUPABASE_SERVICE_ROLE_KEY`）。
- CI 运行 `supabase test db`，覆盖账号隔离、原子保存、重复编号回滚、整棵树删除和公开读取。测试账号和数据只存在于回滚的事务里。

## 保存后的缓存刷新

管理页的响应都是私有、不缓存的；公开页面继续用匿名客户端和公开缓存。

保存或删除成功后，只让受影响的条目失效：条目本身、所属电视节目、同系列作品，加上首页、目录页和站点地图。修改人物、类型等关联资料或执行批量清理时，影响面难以界定，会让全站缓存失效。完整规则见 [缓存与 Vercel 写入用量](caching.md)。

公开 API 响应还有 30–60 秒的 CDN 缓存和 stale-while-revalidate 窗口，可能短暂返回旧数据；其他已打开的浏览器页面需要刷新才能看到新内容。

## 删除规则

删除需要输入完整标题。删除电视节目会同时删除它的季、集、观看记录和评分；删除季会同时删除该季的集。数据库在同一个事务里收集全部后代的 `media_items` 一起删除，不会只删掉外键关系而留下孤立的媒体行。类型、语言、地区和人物词条本身保留，以免影响其他作品。当前的编辑表单不修改音乐、书籍和其他人物职务。
