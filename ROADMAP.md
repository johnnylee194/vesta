# 🗺 Vesta 迭代开发计划（ROADMAP）

本文档定义 **Vesta** 从当前代码骨架演进至**全面替代 Todoist 并融合 OmniFocus 核心秩序引擎**的完整工程迭代计划。

---

## 📌 核心演进原则（设计共识）

1. **底座一步到位，拒绝返工**：跳过“先做纯 Todoist 再重构为 OmniFocus”的弯路，在 Phase 1 直接将双时间轴（`defer_date` / `due_date`）、双层平行/顺序（项目 + 父任务）、项目搁置状态、检视周期与重复规则一次性纳入三端 Schema 与同步协议。
2. **每个阶段 Web + Android 双端同步对齐**：日常超过一半的任务浏览、排期重排在手机上完成，因此不将移动端做成阉割版伴侣；每个业务里程碑均要求 **Web 端与 Android 端功能、状态机逻辑与交互体验同步验收**。
3. **单人神圣工作台，极简自托管**：采用环境变量/首次启动初始化唯一主账号 + 长效 JWT 认证，关闭公开注册，彻底剥离多租户与社交噪音。
4. **纯可视化极速交互，零文本误判**：新建与编辑任务统一采用快捷胶囊按钮与滑动/拖拽手势，不做自然语言吞字解析，确保中文任务标题 100% 原样保留。
5. **无焦虑排期与双模循环**：高频视图 `Upcoming` 拖拽改期默认修改「计划开始日（`defer_date`）」而非硬死线，彻底消灭假过期红字；周期性重复任务作为首版核心能力优先落地。

---

## Phase 0：基础工程骨架与同步原型（已完成 ✅）

### 当前已就绪能力
- [x] 建立 `/backend`、`/web`、`/mobile` 三端 Monorepo 结构。
- [x] 后端基于 `better-sqlite3` 完成初版基础表（`users`, `projects`, `tasks`, `tags`, `task_tags`）及 `/api/sync/pull`、`/api/sync/push` LWW 增量同步原型。
- [x] 根目录提供多阶段构建 `Dockerfile` 与 `docker-compose.yml`（后端托管 Web 静态构建产物）。
- [x] Web 端初始化 Vite + React + Tailwind + `shadcn/ui` 侧边栏布局与 `Inbox` 原型页。
- [x] Android 端初始化 Expo + `expo-sqlite` 数据库建表脚本与 `TestScreen` 验证页。

### 盘点发现的待收敛差异（将在 Phase 1 集中解决）
- 后端 `authMiddleware` 已校验 JWT，但尚未实现登录签发接口；Web 与 Mobile 目前硬编码 `mock-user-123` 占位 Token。
- Web 端 `Inbox.tsx` 使用的临时字段（`is_completed`, `order`）与后端 Schema（`status`, `order_val`, `user_id`）尚未对齐。
- Mobile 端 `schema.ts` 中 `task_tags` 使用了独立 `id` 主键，需与后端复合主键 `(task_id, tag_id)` 对齐。
- `docker-compose.yml` 服务名与数据库文件名仍沿用 `todoist` / `todoist.db`，需统一收敛为 `vesta`。

---

## Phase 1：Vesta 模型一步到位升级、单主账号鉴权与三端同步闭环（已完成 ✅）

> **阶段目标**：消除所有骨架期占位代码与字段偏差，一次性确立 Vesta 完整数据模型，跑通「单主账号登录 -> Web 本地缓存同步 <-> Backend SQLite <-> Android 离线 SQLite 同步」的真实端到端数据链路。

### 1.1 工程品牌与配置收敛
- [x] 将 `docker-compose.yml` 中的服务名、默认数据库路径（`/app/data/vesta.db`）及各端 `package.json` / `app.json` 应用名称统一更新为 `Vesta`。
- [x] 规范后端 `.env.example` 配置项：`PORT`、`DB_PATH`、`JWT_SECRET`、`VESTA_OWNER_USERNAME`、`VESTA_OWNER_PASSWORD`。

### 1.2 数据库 Schema 一步到位升级（Backend & Android 同构）
- [x] **`projects` 表扩展**：
  - `type TEXT DEFAULT 'parallel'`（`parallel` 平行 / `sequential` 顺序）
  - `status TEXT DEFAULT 'active'`（`active` 进行中 / `on_hold` 暂停搁置 / `completed` 已完结）
  - `review_interval INTEGER DEFAULT 7`（检视周期天数，可空表示不参与定期检视）
  - `last_reviewed_at INTEGER`（上次检视时间戳）
- [x] **`tasks` 表扩展**：
  - `type TEXT`（可空；为空时继承父任务或所属项目的 `parallel` / `sequential` 模式，非空时显式控制子步骤解锁顺序）
  - `flagged INTEGER DEFAULT 0`（独立于优先级的星标聚焦布尔值）
  - `defer_date INTEGER`（计划开始 / 推迟时间戳，可空）
  - `repeat_rule TEXT`（JSON 字符串，描述重复模式：`fixed_schedule` 固定日历周期 vs `after_completion` 完成后顺延 N 天/周/月）
  - `completed_at INTEGER`（实际完成时间戳，支撑“完成后顺延”计算与归档回顾）
- [x] **Schema 一致性与自动迁移**：
  - 对齐 Android `mobile/src/database/schema.ts` 与后端 `backend/src/database.ts`（含 `task_tags` 复合主键 `(task_id, tag_id)` 一致化）。
  - 为后端与移动端编写幂等的数据库版本迁移逻辑（`PRAGMA user_version`），保障后续升级平滑无损。

### 1.3 极简个人自托管单主账号鉴权（Single-Owner Auth）
- [x] 后端启动时根据环境变量自动初始化/更新唯一主账号记录（密码使用 `bcrypt` 或 `scrypt` 哈希存储），不开放任何公开注册接口。
- [x] 新增 `POST /api/auth/login`（校验口令并签发长效 JWT）与 `GET /api/auth/me` 接口。
- [x] Web 端与 Android 端同步实现简洁纯粹的口令登录页、Token 安全持久化（Web `localStorage` / Android `expo-secure-store` 或本地配置表）以及 401 自动跳转登录逻辑，彻底移除 `mock-user-123`。

### 1.4 LWW 增量同步引擎升级与双端缓存层
- [x] 更新后端 `sync.service.ts` 的 `pull` / `push` SQL 语句，完整读写 `projects` 与 `tasks` 新增字段。
- [x] **Web 端本地缓存与断网兜底**：引入轻量本地持久化状态层（如 Zustand + IndexedDB 持久化存储 `last_sync_timestamp`、本地全量实体缓存与离线待推送变更队列 `dirty_queue`），实现网页秒开、乐观更新与断网暂存恢复同步。
- [x] **Android 端离线同步管理器**：基于 `expo-sqlite` 封装完整的本地 DAO 层与后台/前台增量同步调度器（App 唤醒、网络恢复、本地写入防抖后自动执行 `push -> pull` 事务合并）。

### ✅ Phase 1 验收标准
1. 使用主账号口令在 Web 端和 Android 端均能成功登录并持久保持会话。
2. Android 飞行模式下新建或修改带新字段（如 `defer_date`、`flagged`）的记录，恢复网络后能无损同步至后端并在 Web 端即时呈现，反之亦然。

---

## Phase 2：任务全生命周期、零误判快捷录入与周期性重复引擎（已完成 ✅ · 双端对齐）

> **阶段目标**：在 Web 与 Android 双端同步跑通项目、标签、多级嵌套子任务、纯可视化快捷录入以及核心的周期性重复任务闭环。

### 2.1 纯可视化快捷胶囊新建/编辑体验（Web + Android）
- [x] 打造零文本解析误判的新建/编辑面板：输入框下方统一排列单手易点的可视化快捷胶囊按钮：
  - **计划开始日（Defer）**：今天、明天、下周一、自定义日历选择、清除
  - **硬性死线（Due）**：仅在确有外部死线时点选设置
  - **星标（Flagged）**：一键点亮/取消圣火星标
  - **所属项目 & 标签**：快速下拉/弹窗选择
  - **重复规则（Repeat）** 与 **提醒时间（Reminder）**
- [x] 支持全局快速捕获入口（Web 端顶部 `+` 与全局快捷键唤起；Android 端底部常驻悬浮 FAB 一键唤起键盘）。

### 2.2 项目状态机、平行/顺序配置与标签管理（Web + Android）
- [x] 实现项目的完整增删改、颜色配置与拖拽/上下排序（基于 `order_val` 字符串字典序/Fractional Indexing，避免重排更新全表）。
- [x] 项目设置支持一键切换 **平行（Parallel）/ 顺序（Sequential）** 模式、**进行中 / 暂停搁置 / 已完结** 状态，以及 **检视周期天数（如 7 / 14 / 30 天）**。
- [x] 实现标签（`tags`）管理与任务的标签多选绑定（`task_tags` 软删除同步）。

### 2.3 多级子任务树与父任务级顺序开关（Web + Android）
- [x] 支持无限/多级子任务拆解（`parent_id`）、同级任务拖拽/手势排序以及层级缩进调整。
- [x] 在包含子步骤的父任务详情中提供 **「子步骤按顺序解锁（Sequential）」** 独立开关，满足平行项目内局部流程按序推进的精细编排需求。

### 2.4 双模周期性重复任务引擎（核心迁移前提 · Web + Android）
- [x] 设计统一的纯函数重复推算器（Web 与 Android 共享同构 TypeScript 模块）：
  - **模式 A · 固定日历周期（Fixed Schedule）**：支持按天、按周（可勾选周几）、按月（指定几号或月末）、按年循环，基于原定基准日期计算下一期 `defer_date` 与 `due_date`。
  - **模式 B · 完成后顺延（After Completion）**：支持完成后隔 `N` 天 / 周 / 月再次浮现，严格基于本次实际完成时间（`completed_at`）向后顺延推算下一期的 `defer_date`（及相对 `due_date`）。
- [x] 当用户在任意一端勾选完成重复任务时，在本地事务中将该条目标记已完成（记录 `completed_at`），并立即在本地生成下一期新任务实例参与同步（离线状态下同样即时生效）。

### ✅ Phase 2 验收标准
1. 在电脑和手机上均可通过快捷胶囊极速创建带开始日、死线、星标、项目与重复规则的任务，任何含日期词汇的任务标题均不会被误截断。
2. 勾选完成“每周五固定复盘”与“完成后隔 14 天备份”两类重复任务时，双端均能离线即时生成准确的下一周期任务，且多端同步不产生重复副本。

---

## Phase 3：可用性状态机与五大核心视图工作台（已完成 ✅ · 双端对齐）

> **阶段目标**：注入 OmniFocus 灵魂，实装动态可用性计算引擎与五大核心视图，重点打磨高频使用的 `Upcoming` 无焦虑拖拽排期与 `Review` 定期检视流。

### 3.1 同构动态「可用性（Availability）」计算引擎
- [x] 抽取纯 TypeScript 状态机计算模块（Web 与 Android 共用同一套单元测试覆盖的逻辑），实时判定每个未完成任务的状态（`Available` 可用 / `Deferred` 未到开始日 / `Blocked` 前置阻塞 / `Paused` 项目已搁置）：
  1. 若所属项目为 `on_hold` 或 `completed` → `Paused`（日常执行视图隐藏）。
  2. 若任务自身或任一祖先任务的 `defer_date > now` → `Deferred`（到点前隐身）。
  3. **叶节点优先规则**：若任务存在未完成且未删除的子步骤，则该父任务作为行动组容器，不直接混入扁平「可用行动」清单，递归评估其子步骤。
  4. **双层顺序阻塞规则**：在任一层级（项目根级或父任务子级），若当前容器有效模式为 `sequential`，则仅按 `order_val` 排在第一位的未完成分支可继续向下解锁，后续同级分支全部判定为 `Blocked`。

### 3.2 收件箱、今日聚焦与可用行动池（Web + Android）
- [x] **收件箱（Inbox）**：展示 `project_id IS NULL` 的未完成事项，支持快速归类移入项目与排期。
- [x] **今日聚焦（Today · 圣火台）**：自动聚合满足「（`due_date` 在今日结束前或已逾期）**或**（`flagged = 1` 且当前状态为 `Available`）」的任务；清晰区分顶部的硬死线警示与今日星标行动。
- [x] **可用行动池（Available）**：按项目分组或扁平展示所有判定为 `Available` 的下一步行动，提供一键点亮星标（送入今日聚焦）的快捷操作；项目详情页则提供「仅看可用 / 显示全部剩余（含灰色标识的阻塞与推迟项）」视图切换开关。

### 3.3 日程预测（Upcoming）—— 无焦虑拖拽排期中枢（Web + Android 重点打磨）
- [x] 时间轴结构：一屏连贯纵览 **「已逾期（仅统计硬性死线 `due_date < today`）」+「今天」+「未来 7~14 天逐日分组」+「更远未来」**。
- [x] 视觉双轨区分：
  - 带有硬性死线（`due_date`）的事项展示醒目的截止徽章，逾期仅对硬死线标红。
  - 仅设了计划开始日（`defer_date`）的事项展示柔和的“计划开始”标识；到了当天若未完成，自动顺延归入「今天 / 已解锁」区域，**绝不变红报错**。
- [x] **无焦虑重排交互**：
  - **Web 端**：支持跨日期分组顺滑拖拽（Drag & Drop）任务卡片调整排期——默认直接更新任务的 `defer_date` 为目标日期（若原任务仅有硬死线且无推迟日，则提供轻提示或按修饰键改死线）；支持同日内拖拽排序。
  - **Android 端**：支持长按拖拽跨日移动，同时针对单手触屏提供卡片快捷滑动/底部日期面板一键改期（明天 / 下周 / 指定日），手感与电脑端保持同等高效。

### 3.4 定期检视（Review）视图与工作流（Web + Android）
- [x] 侧边栏（Web）与底部/抽屉导航（Android）展示 `定期检视` 入口及当前到期需检视的项目数量角标（筛选条件：`status IN ('active', 'on_hold')` 且 `review_interval IS NOT NULL` 且 `COALESCE(last_reviewed_at, created_at) + review_interval * 86400000 <= now`）。
- [x] 检视专注界面：逐个展开到期项目的完整任务树（包括暂停中、被阻塞、未来的全部事项），方便增删子步骤、调整项目「进行中 / 暂停搁置」状态，底部提供醒目的 **「完成检视（一键更新 `last_reviewed_at = now` 并切入下一个待检视项目）」** 按钮。

### ✅ Phase 3 验收标准
1. 在顺序项目或顺序父任务下创建 1-2-3 步，确认「可用行动」与「今日聚焦」中只露出第 1 步；勾选第 1 步后第 2 步立即自动浮现；将项目设为“暂停搁置”后其任务立即从可用池隐身。
2. 在 Web 与 Android 的 `Upcoming` 视图中均能顺畅跨天重排任务，未设硬死线的计划任务跨天留存不产生任何红字逾期噪音。
3. 到期项目准确进入 `Review` 队列，点击“完成检视”后角标递减并同步至另一端。

---

## Phase 4：Android 本地通知、交互细节打磨与自建备份闭环（已完成 ✅ · 主力切换里程碑 🎯）

> **阶段目标**：补齐移动端系统级离线提醒、双端高频操作效率细节以及生产级 GitHub 私有库自动增量备份体系，达到稳定日常主力切换标准。

### 4.1 Android 系统级离线本地通知与横幅 Snooze
- [x] 基于 `expo-notifications` 实现本地提醒协调器：每当本地任务新增/修改/完成或后台同步拉取变更后，自动重新校准未完成任务的系统闹钟（基于 `reminder_time` 或带时间的 `due_date`）。
- [x] 注册通知交互分类（Notification Categories），在系统通知横幅上直接提供快捷动作按钮：
  - **「完成」**：不打开 App 直接后台打勾完成（若为重复任务同步触发下一期生成）。
  - **「推迟 1 小时 / 推迟到明天」**：直接更新本地 `reminder_time` / `defer_date` 并重新注册闹钟。

### 4.2 双端高频效率与心流体验打磨
- [x] **全局即时搜索**：Web（`Cmd/Ctrl + K`）与 Android 均支持按关键词毫秒级检索所有项目、未完成与已完成归档任务。
- [x] **已完成日志（Logbook）**：按完成日期倒序回顾每日完成的事项，提供正向心流反馈并支持误触撤销恢复。
- [x] **手势与键盘细节**：Android 任务行支持顺手左滑/右滑快捷操作（标星、改计划开始日）；Web 端完善上下键导航、空格完成、快捷键标星与深浅色主题自适应。

### 4.3 宿主机集中式备份对接与单库恢复运维手册
- [x] 解耦业务仓库与宿主机备份脚本，不内置冗余 `backup.sh`，通过宿主机独立私有备份仓库的声明式清单 `targets.conf` 统一纳管 `vesta.db`（由统一引擎执行 `PRAGMA integrity_check`、原子 `.dump` 与按需 Git 增量推送）。
- [x] 编写配套运维手册 `docs/OPERATIONS.md`：提供 Vesta 在 `targets.conf` 中的标准注册行、重大升级前手动单文件快照命令（`cp data/vesta.db ./backup-$(date +%Y%m%d).db`），以及基于 `git show <hash>:vesta.sql | sqlite3 data/vesta.db` 的单库安全恢复 SOP（避免在多项目共享备份库中 `git checkout` 影响其他项目）。

### ✅ Phase 4（主力上线）终极验收标准
1. Android 手机锁屏且完全断网状态下，预设提醒准时响铃，横幅点击“推迟到明天”或“完成”直接生效，联网后自动同步回服务端与 Web 端。
2. 生产容器部署于宿主机后，`scripts/backup.sh` 手动试跑与定时调度均能通过完整性校验并将 `vesta.sql` 推送至 GitHub 私有备份仓库，利用备份 SQL 可在空库中 100% 还原所有项目、子任务树与配置。
