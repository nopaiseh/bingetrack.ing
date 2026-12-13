# 技术规范

协作与变更须遵守本文。专题细节请看链接，勿在此重复展开：

- [缓存与 Vercel 写入用量](caching.md)
- [部署与回滚](deployment.md)
- [内容管理工作台](manage-workspace.md)
- [单人管理与 Passkey](single-owner-admin.md)
- [站点 Doodle 临时换肤](doodles.md)
- [数据库结构与维护](../supabase/README.md)

技术栈与命令见根目录 [README](../README.md)：Next.js 16 App Router、React 19、TypeScript、UnoCSS、Supabase、Vercel；Node.js 24。改框架相关代码前先查 `node_modules/next/dist/docs/`（见 `AGENTS.md`）。

## 1. 目录结构

| 路径                   | 放什么                                                                                                                                                                           |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/`                 | App Router：公开页（如 `movies/`、`shows/`、`albums/`、`books/`、`search/`）、`app/api` Route Handler、`app/auth`、路由组 `app/(admin)/`（`/manage`、`/settings`，组名不进 URL） |
| `components/`          | 多页共用 UI；按域分子目录（如 `dashboard/`、`search/`）                                                                                                                          |
| `lib/`                 | **生产**代码：查询、映射、认证、管理逻辑、共享类型与工具                                                                                                                         |
| `lib/functions/`       | 公开数据读取、`unstable_cache`、mapper（经视图统一映射）                                                                                                                         |
| `lib/admin/`           | 管理端解析、列表、报告、保存与缓存失效                                                                                                                                           |
| `lib/api/`             | API／搜索参数校验与 URL 状态（不含直接 DB 访问）                                                                                                                                 |
| `lib/auth/`            | 浏览器与服务端认证客户端、空闲登出                                                                                                                                               |
| `lib/supabase/`        | 无用户会话的公开服务端客户端（`public-server.ts`）                                                                                                                               |
| `lib/types/`           | 共享类型；新增媒体字段时与 mapper、迁移同步                                                                                                                                      |
| `lib/media-types.ts`   | 媒体类型单一配置源（见第 3 节）                                                                                                                                                  |
| `lib/doodles/`         | 站点 doodle 类型、注册表与解析（见 [doodles.md](doodles.md)；生产注册表默认为空）                                                                                                |
| `supabase/migrations/` | `public` schema 的唯一结构来源                                                                                                                                                   |
| `supabase/tests/`      | pgTAP                                                                                                                                                                            |
| `supabase/fixtures/`   | 本地／CI 浏览器夹具，禁止导入生产                                                                                                                                                |
| `tests/`               | Vitest 单元与组件测试（`*.test.ts(x)`，入口见 `vitest.config.mts`）                                                                                                              |
| `tests/helpers/`       | **仅测试用**辅助代码（例：`song-release-year.ts`）；**不要**放进 `lib/`                                                                                                          |
| `e2e/`                 | Playwright（`*.spec.ts`）                                                                                                                                                        |
| `scripts/`             | 环境检查、站长工具、smoke、依赖补丁等                                                                                                                                            |
| `docs/`                | 运维与设计说明                                                                                                                                                                   |
| 根目录                 | `proxy.ts`、`instrumentation*.ts`、Sentry／Uno／ESLint／Prettier 等配置                                                                                                          |

两条约定（与 README 一致）：

1. 公开数据一律经 `lib/functions/` 读取视图并统一映射。
2. 公开查询用匿名客户端；管理端用带会话的客户端。二者勿混用，以免公开缓存带上用户会话。

`proxy.ts` 只为 `/manage`、`/settings`、`/auth` 刷新会话并加私有缓存头；公开详情页的 UUID 校验与 ISR 关系见 [caching.md](caching.md)。旧 `/admin` 路由已删除，访问应 404。

## 2. 命名

按仓库现状归纳，新代码对齐同一套：

| 对象               | 约定                                            | 示例                                                                                                         |
| ------------------ | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 源／模块文件       | kebab-case                                      | `media-types.ts`、`revalidate-media.ts`、`format-runtime.ts`                                                 |
| React 组件文件     | PascalCase                                      | `MediaCardBody.tsx`、`ContinueWatchingRail.tsx`                                                              |
| 同域非组件辅助     | 可与组件并列的 kebab 或同目录工具               | `dashboard-links.ts`、`search-model.ts`                                                                      |
| Vitest             | 主题 + `.test.ts`／`.test.tsx`                  | `media-repo.test.ts`、`home-dashboard.test.tsx`                                                              |
| Playwright         | 主题 + `.spec.ts`                               | `core-journeys.spec.ts`、`admin-access.spec.ts`                                                              |
| 迁移               | `YYYYMMDDHHMMSS_snake_name.sql`，时间戳递增     | `20261121060000_v_all_media_music_coalesce_dates.sql`                                                        |
| pgTAP              | snake_case + `.test.sql`                        | `permission_guard.test.sql`、`music_atomic_save.test.sql`                                                    |
| TS 函数／变量      | camelCase                                       | `searchMediaServer`、`requireOwner`、`parseMediaSearchParams`                                                |
| TS 类型／组件      | PascalCase                                      | `PublicMediaType`、`MediaInformation`                                                                        |
| 导出常量           | UPPER_SNAKE 或配置对象                          | `CATALOG_DB_TYPES`、`SEARCH_DB_TYPES`、`MEDIA_TYPE_DEFINITIONS`                                              |
| 表／列／枚举值     | snake_case                                      | `media_items`、`tv_show`、`want_to_watch`、`in_progress`                                                     |
| 视图               | 多为 `v_` 前缀                                  | `v_all_media`、`v_manage_media_order`、`v_media_season_summaries`、`v_report_*`；例外如 `release_year_stats` |
| SQL 函数           | snake_case；参数常用 `p_`                       | `is_site_owner()`、`manage_save_media(p_data)`、`search_media(...)`、`get_media_stats(p_media_type)`         |
| 管理 RPC           | 现行写入 `manage_*`；`admin_*` 为兼容旧调用保留 | 见 [manage-workspace.md](manage-workspace.md)                                                                |
| Server Action 文件 | `actions.ts` 或 `*-actions.ts`                  | `list-actions.ts`、`report-actions.ts`、`reference-actions.ts`                                               |
| RLS 策略名         | 英文短句                                        | `"Allow SELECT from website"`、`"Owner insert"`                                                              |

路径别名：`@/` → 仓库根。测试专用模块：`@/tests/helpers/...`。

## 3. 组件与接口约定

### 媒体类型

单一配置源：[`lib/media-types.ts`](../lib/media-types.ts)。

| 导出                                                                    | 用途                                                                              |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `MEDIA_TYPE_DEFINITIONS`                                                | 路由段、中文标签、封面比例、元数据字段、追踪文案、schema.org、enabled／admin 开关 |
| `CATALOG_DB_TYPES`                                                      | 有公开顶层路由且启用的 DB 类型（当前：`movie`、`tv_show`、`album`、`book`）       |
| `SEARCH_DB_TYPES`                                                       | 公开搜索 `type=` 白名单（目录类型 + `music`）                                     |
| `PUBLIC_MEDIA_TYPES`／`ENABLED_PUBLIC_CATALOG_PATHS`                    | 公开路由段与路径                                                                  |
| `ADMIN_BULK_DB_TYPES`／`mediaTypes`                                     | 管理端批量与表单标签                                                              |
| `isCatalogDbMediaType`／`isSearchDbMediaType`／`publicRouteToDbType` 等 | 校验与路由↔DB 转换                                                                |

**禁止**在路由、API、组件、SQL 调用处另写一套类型字面量列表。新增类型：先改本文件，再补迁移、mapper 与 `lib/types`。

### API 与 Supabase 分层

典型公开搜索路径：

1. **Route Handler**（如 `app/api/media/route.ts`）：限流、解析 URL、校验、设 `Cache-Control`、映射 400／429／503；不堆业务 SQL。
2. **参数层**（`lib/api/`）：`parseMediaSearchParams`／`parseCountMode`／`buildCategoryCountQuery`／`enforceMediaRateLimit` 等；媒体类型集合取自 `SEARCH_DB_TYPES`。
3. **数据层**（`lib/functions/`）：经 `getSupabasePublicServer()` 读 `v_all_media`／`search_media` 等，mapper 转前端类型。唯一的精确计数入口是 `countMediaServer`（`count: exact` + `limit(0)`，表路径 GET、RPC 默认 POST）；`countMediaCategoriesServer` 对五类并行调用它（任一失败整次失败）。
4. **管理写入**：Server Action → `requireOwner()` → RPC（如 `manage_save_media`）→ 按 [caching.md](caching.md) 失效。

`GET /api/media`：默认返回 `{ rows, total }`。`count=only` 时接受与列表相同的筛选参数，经与搜索页相同的 `buildCategoryCountQuery` 为每类构造筛选后返回 `{ counts: { movie, tv_show, album, book, music } }`，不拉行、不做封面 enrichment。非法 `count` 或其他参数 → 400；超限 → 429（`Retry-After` + `Cache-Control: no-store`）；任一分类计数失败 → 503。限流键优先本地 `getClaims()`（仅有会话 Cookie 时），否则 IP；细则见 [caching.md](caching.md)。

页面 Server Component 同样只通过 `lib/functions/`（或管理侧 `lib/admin/`）取数，不在页面文件里散落 Supabase 查询。

### 样式约定（UnoCSS）

批 0 起使用 `presetWind4` + `presetAttributify`（前缀 `un-`，`prefixedOnly: true`）。属性式与 `className` 可并存；新写法优先属性式。约定摘要：

| #   | 约定                                                                                                                                                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R1  | 属性一律带 `un-`；值写成字符串，无值工具类写 `un-flex="~"` / `un-hidden=""`，禁止无值属性（React 会丢掉）                                                                                                                                                                                  |
| R2  | 状态／响应式用变体属性：`un-hover="…"`, `un-sm="p-6"`；叠加变体写进值里                                                                                                                                                                                                                    |
| R3  | 不用 `hover:(a b)` 分组——当前 `@unocss/postcss` 管线对 TSX 不跑 transformer                                                                                                                                                                                                                |
| R4  | 渐变停靠点独立属性：`un-bg` / `un-from` / `un-via` / `un-to`，不要塞进同一个 `un-bg`                                                                                                                                                                                                       |
| R5  | 任意值用方括号，空格用 `_`                                                                                                                                                                                                                                                                 |
| R6  | 保留在 `className`：`group`／`peer`、仓库组件类（`surface-*`、`focus-ring`…）、`i-*` 图标、`!` 重要标记、任意属性类、透传／拼接的 `className`、`lib` 里的 class 常量                                                                                                                       |
| R7  | 只写在原生 DOM／`next/link`／`next/image`；自定义组件须显式透传 `...rest`                                                                                                                                                                                                                  |
| R8  | 同一 CSS 属性不要 class 与属性两边都写                                                                                                                                                                                                                                                     |
| R9  | 迁移时同步更新按 class 子串匹配的选择器（如 reduced-motion、`bg-transparent` 输入框规则）；`bg-transparent` 的 input 保留在 class                                                                                                                                                          |
| R10 | 单测 `toHaveClass` 随迁移改为属性断言或行为断言；`focus-ring` 等仍在 class 的断言不变                                                                                                                                                                                                      |
| R11 | 书写顺序：布局 → 盒模型 → 排版 → 颜色／背景 → 效果／过渡 → 状态变体；每个前缀只出现一次                                                                                                                                                                                                    |
| R12 | 属性值里的 token 可能被再扫出游离类，仅增体积；全站迁移后观察 CSS 体积                                                                                                                                                                                                                     |
| R13 | `text-[10px]`/`[11px]`/`[12px]`/`[12.5px]`/`[13px]` 留在 `className`：`globals.css` 的 `:is(.text-xs, .text-\[…px\]) { font-size: var(--type-min) }` 14px 下限只认类选择器，写成 `un-text="[12px]"` 会绕过下限                                                                             |
| R14 | 含动态 className（模板字符串、条件、props 拼接）的元素整体保持 `className`，不拆成「静态属性 + 动态 class」                                                                                                                                                                                |
| R15 | 被测试、e2e 或 `globals.css` 选择器按名字引用的仓库类（`.search-media-card`、`.letter-tile`、`.mobile-tab-scrim`、`.upcoming-hero-poster-col` 等）留 `className`；属性断言用 `tests/helpers/un-attrs.ts` 的 `expectUn`                                                                     |
| R16 | 一个迁移 PR 只改本批清单内文件；除 `className`/`un-*` 外源码（逻辑、文案、结构、其他 props）零改动                                                                                                                                                                                         |
| R17 | 写法以 `tools/translate.mjs` 的输出为准（方向合并进 `un-p`/`un-m`、`min`/`max` 合并、`"~"` 与带值写法合并、负值 `t--2`）；工具无法证明等价的 token 保持 class，不得用改值去凑                                                                                                              |
| R18 | 不产出任何 CSS 的「死类」（如季页的 `lg:surface-muted`：仓库类没有响应式变体）原样留在 `className`，迁移 PR 不翻译、不删除；清理须另开 PR                                                                                                                                                  |
| R19 | 新增或修改 `un-*` 后必须保证每个取值在构建产物 CSS 里有规则（`scripts/check-un-coverage.mjs` / `npm run check:un-coverage`）。`@unocss/preset-attributify` 的提取器会被元素前面的 `x < y` 比较运算误导而漏扫该元素独有的属性值，且不报错；遇到时把该样式写进 `className`（类提取不受影响） |

批 0 有意接受：`shadow-xs`×2、`wrap-break-word`×1（原 Wind3 静默无效，现生效）；`focus-ring` 用 blocklist 去掉 Uno 自动生成的环，只保留 `globals.css` 设计中的白色 `:focus-visible` 轮廓。详见根 README「样式约定」与批 0 PR 说明。批 1 起每批以 `verify-pr` 等价证明为验收；批 2 起另以 `substr` 脚本核对按属性子串匹配的选择器（R9）迁移前后命中一致。

### 数据缓存键

改缓存结构（`unstable_cache` 包装函数的返回字段或形状）时，须同步升级缓存键版本后缀（如 `-v3` → `-v4`），并同步更新 [caching.md](caching.md) 中的键表。键表、时效、标签与系列降级不写缓存的机制见该文档。

### 权限与安全

- **站长**：每个管理页与写入 Action 调用 `requireOwner()`（Auth + 空闲 Cookie + `is_site_owner()`）。细节：[single-owner-admin.md](single-owner-admin.md)。
- **RLS**：所有 `public` 表必须启用；事件触发器 `rls_auto_enable` 覆盖新建表。匿名／登录对影视数据默认可 `SELECT`；写入仅 `authenticated`，策略使用 `(select public.is_site_owner())`。
- **调用者权限**：业务函数为 `security invoker`（不用 `SECURITY DEFINER`），并固定 `search_path`；视图声明 `with (security_invoker = true)`。
- **授权**：新建函数显式 `grant execute`——公开给 `anon, authenticated`，管理只给 `authenticated`——并 `revoke` 自 `public`／不需要的角色。`supabase/tests/permission_guard.test.sql` 会动态枚举对象查漏。

客户端不得嵌入运维密钥，不得设认证绕过开关。管理区不渲染公开站顶栏／页脚／底部标签（见 [manage-workspace.md](manage-workspace.md)）。

## 4. 数据库迁移规则

**合并进 `main` 会把迁移应用到生产库，因此批准合并等于批准上线。** 含迁移的 PR 按生产变更标准审查，不能当普通文案或纯前端改动。

1. **新建**：`supabase migration new <名称>`；文件名时间戳须严格递增，避免与并行 PR 乱序（必要时在合并前改名）。
2. **只增不改**：已合并／已应用的迁移文件不得再改内容；修正一律新增迁移。
3. **优先兼容增量**：加列、表、索引、函数、权限、RLS；尽量让新旧应用版本短暂共存。发布顺序与回滚见 [deployment.md](deployment.md)、[supabase/README.md](../supabase/README.md)。
4. **替换视图／函数**：保持列名、类型、顺序与授权语义不变（若追加列须写明）；注明 `security_invoker`／权限是否变化及对公开／管理端的影响。仓库内常见写法：「列与 security_invoker 保持不变」「无新增数据暴露」。
5. **破坏性改动**（`DROP`、改列类型、删／改业务数据、收紧约束可能导致失败）：在 PR 说明里**单独标出**，附验证步骤与回滚方案；破坏前先备份受影响数据。
6. **依赖生产数据的约束**（如唯一约束）：迁移内先查重／预检，有违规则 `RAISE` 并给出样例，**禁止静默跳过**（参见 `20261120140000_music_atomic_save_and_constraints.sql` 对曲序重复的预检）。
7. **本地验证**：`supabase db reset` → 载入 `supabase/fixtures/` → `supabase test db`；PR 写明结果与回滚方案。
8. **CI 也会从零应用迁移**：`supabase start` 按文件名顺序跑完全部 `migrations/`，迁移无法重建时质量检查失败，不得请求审查。

基线：`20260925000000_initial_schema.sql`。查询视图约定（`v_all_media`、`v_manage_media_order`、`v_media_series_years` 等）与管理 RPC 一览见 [supabase/README.md](../supabase/README.md)。`seed.sql` 有意留空；业务测试数据只用 fixtures，且勿导入生产。

## 5. 测试要求

| 改动范围                                                       | 要求                                                          |
| -------------------------------------------------------------- | ------------------------------------------------------------- |
| 业务逻辑（`lib/`、Route Handler、Server Action、共享组件行为） | 补／改 Vitest：`npm test` 或 `npm run test:coverage`          |
| 数据库结构、RPC、视图、RLS、权限                               | 补／改 pgTAP：`supabase test db`                              |
| 关键用户流程                                                   | 视情况补 `e2e/`；管理 E2E **仅**对本地 Supabase，禁止打生产库 |

pgTAP：优先使用 `select plan(N)`，且 **N 与断言条数一致**；只有沿用既有风格时才用 `no_plan()`（如部分 `admin_schema`／`manage_reports`）。改断言数时同步改 `plan`。

CI：`.github/workflows/test.yml`（工作流名 `Application quality checks`，任务名含 Lint／types／build／unit／browser／database）在每个 PR 与 `main` 推送时运行大致顺序：生产依赖审计 → Prettier → ESLint → `tsc` → Vitest 覆盖率 → 本地 Supabase 并应用迁移 → 载入 fixtures → `env:check` → 生产构建 → Playwright → pgTAP。`.github/workflows/migration-hygiene.yml` 另检：新增迁移版本须严格大于 base 分支最大版本；`supabase/schema_snapshot.sql` 须与从迁移重建后的 `public` schema 一致（见 `npm run db:schema:snapshot`）。

**CI 全绿才能请求审查。** 覆盖率门槛见 `vitest.config.mts`（lines／statements／functions／branches）。改公开页或缓存逻辑前先读 [caching.md](caching.md)；部署与 smoke 见 [deployment.md](deployment.md)。仅测试用的 mock、样例构造与口径辅助放 `tests/helpers/`，保持 `lib/` 可被生产构建引用的代码干净。本地跑 Vitest 前须确认依赖补丁已由 `postinstall` 打上；若安装跳过了 scripts，见 [README 命令说明中的 postinstall 段](../README.md#命令)。

## 6. 流程与安全

1. **分支**：不直接推 `main`；一律经拉取请求。`main` 受保护，必要状态检查为上述质量工作流（平台核对见 [deployment.md](deployment.md)）。
2. **架构审查**：审查结论只能是 **通过**／**需修改**／**不建议合并**。
3. **合并**：架构审查为「通过」后，由作者请**阁主本人**批准再合并；他人不得代合。合并一律用 **Squash and merge**，使 `main` 上每个 PR 只留一个提交；提交标题沿用 PR 标题并带 `(#编号)`，便于阅读历史和按 PR 回滚。
4. **密钥**：不得出现在代码、提交、PR 正文、聊天或日志中；不得放进任何 `NEXT_PUBLIC_*` 变量。模板在 `.env.example`，本机放被 Git 忽略的 `.env.local`（权限建议 `600`）。
5. **预览环境**：Preview／测试环境**不得**持有生产 `SUPABASE_SERVICE_ROLE_KEY`（无 service role key）。公开页与 Passkey 会话只用 `NEXT_PUBLIC_SUPABASE_URL` 与 `NEXT_PUBLIC_SUPABASE_ANON_KEY`。Vercel Preview 是否构建由 `scripts/vercel-ignore-build.sh` 决定（见 [deployment.md](deployment.md)「预览构建是否跳过」）；需要强制预览时在**提交标题**加 `[preview]`。
6. **发布**：应用经 Vercel 在合并 `main` 后发布生产；数据库随迁移合并上线（见第 4 节）。事后 smoke、域名核对与回滚步骤见 [deployment.md](deployment.md)。

站长 Passkey、空闲登出、Agent／开发登录与本地 `npm run owner:login` 见 [single-owner-admin.md](single-owner-admin.md)。管理工作台路由与表单行为见 [manage-workspace.md](manage-workspace.md)。

日常命令速查（完整表见 README）：`npm run lint`、`npx tsc --noEmit`、`npm test`、`npm run test:e2e`、`supabase test db`、`DEPLOYMENT_URL=<地址> npm run smoke`。格式化用 Prettier（`npm run format`／`format:check`）；CI 会检查格式。
