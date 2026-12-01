# 🔥 Vesta — 个人独立执行者的神圣工作台

> **Vesta（维斯塔 · 罗马神话中守护圣火与内敛秩序之神）**
> 象征心流、纯粹与绝对的 **Focus（聚焦）**——剥离现代协同软件的社交噪音与协作冗余，回归个人独立执行者的神圣工作台。

---

## 🎯 产品定位

**Todoist 的敏捷交互 + OmniFocus 的 GTD 秩序内核。**

Vesta 是一款面向高自主性个体（独立开发者、咨询师、一人公司实践者）的自托管双端（Web + Android）个人行动中枢：
- **在「输入与排期端」**：保留极致的轻量、可视化快捷点选与顺滑的 `Upcoming` 拖拽重排手感，支持手机端全离线秒级捕获。
- **在「专注执行端」**：通过严谨的可用性状态机过滤焦虑，隐藏一切尚未到开始时机、被前置步骤卡住或已搁置项目的无关噪音，只向你暴露**此时此地真正能动手的下一步行动（Next Action）**。

---

## ✨ 核心设计支柱

### 1. 双时间轴无焦虑排期（Defer Date vs. Due Date）
严格区分 **计划开始日 / 推迟日（`defer_date`，何时浮现让你动手）** 与 **硬性截止日 / 死线（`due_date`，错过会产生真实后果）**：
- 未到计划开始日的事项自动从日常执行视图隐身，时机成熟才浮出水面。
- **无焦虑 `Upcoming` 拖拽重排**：在高频使用的「日程预测（Upcoming）」视图中纵览「已逾期死线 + 今天 + 未来多日」。随手将事项拖到某一天默认调整「计划开始日」——当天没做完也只是留在可用池，**绝不制造满屏“伪过期”红字焦虑**；只有真正的硬性死线逾期才会标红警示。

### 2. 精细聚焦的可用性状态机（Availability & Sequential）
- **项目 + 父任务双层「平行 / 顺序」控制**：不仅整个项目可设为平行（Parallel）或顺序（Sequential）推进，项目内的任意大任务拆分子步骤时也可单独设为“按顺序解锁”。
- **叶节点优先暴露（Leaf Next Action）**：当大任务拆解出子步骤后，「可用行动」视图只展示当下真正能动手的最底层子步骤（顺序模式下仅暴露同级未完成的第一步），避免父标题与子步骤同时堆积在清单中。
- **项目生命周期状态机**：支持项目处于 **进行中（Active）/ 暂停搁置（On Hold）/ 已完结（Completed）**。将暂不推进的项目设为“暂停”后，其下属任务立即从日常可用清单隐身，但到了检视日仍会提醒你盘点。

### 3. 五大核心工作台视图（Perspectives）
拒绝繁杂重叠的侧边栏，精简融合为职责分明的 5 大核心视图：
1. **收件箱（Inbox）**：灵光一现、尚未归类排期的临时想法暂存区。
2. **今日聚焦（Today · 圣火台）**：每日开机唯一盯住的聚焦面板，自动汇总「今日截止 / 已逾期硬死线 + 手动打上星标（Flagged）」的可用行动。
3. **可用行动池（Available）**：做完今日必办仍有余力时的挑活池——展示所有进行中项目下已到开始时间、且未被前置步骤阻塞的可执行动作，支持一键标星送入今日聚焦。
4. **日程预测（Upcoming）**：按日历时间轴展示逾期死线、今日与未来日程，区分呈现计划开始日与硬死线，支持电脑拖拽与手机手势极速重排。
5. **定期检视（Review）**：为项目设定检视周期（如每 7 天 / 14 天），到期自动进入待检视队列，提供「一键标记已检视（顺延下一周期）」与项目搁置/清理流，维持整个系统的长期可信度。

### 4. 双模周期性重复任务（Recurring Engine）
作为日常主力使用的核心闭环，原生支持两种循环语义：
- **固定日历周期**：如“每月 10 号交服务器账单”、“每周五下午复盘”，严格按日历锚点循环。
- **完成后顺延 N 天（弹性间隔）**：继承 OmniFocus 经典设计（如“完成后每 14 天清理一次备份”），从实际打勾完成日起算下一期的开始日/截止日，推迟几天完成也绝不连环堆积催命。

### 5. 零误判速记与全离线提醒
- **纯可视化快捷胶囊输入**：新建与编辑统一采用单手友好的快捷按钮与滑动手势（一键点选开始日、死线、重复周期、星标、项目），不做自然语言自动吞字解析，彻底杜绝正常任务标题被误识别。
- **离线优先与系统级本地闹钟**：Android 端基于本地 SQLite 完整离线读写；提醒依托系统级本地定时器（AlarmManager）离线准时触发，通知横幅支持直接一键 Snooze 推迟。

---

## 🏗 技术架构与运维底座

本项目采用 Monorepo 结构，围绕**多端同构数据模型 + LWW（Last-Write-Wins）增量同步 + 极简个人自托管**构建：

| 模块 | 技术栈 | 核心职责与设计说明 |
| :--- | :--- | :--- |
| **`/backend`** | Node.js + Express + `better-sqlite3` | 中央数据源与静态托管服务。采用**极简个人自托管单主账号模式**（环境变量初始化唯一主账号 + 长效 JWT，关闭公开注册），提供基于时间戳与软删除（`is_deleted`）的 `/api/sync/pull` & `/api/sync/push` 增量同步引擎。 |
| **`/web`** | React + Vite + TypeScript + Tailwind + `shadcn/ui` | 桌面/浏览器工作台。采用「本地缓存秒开 + 断网暂存兜底 + 增量同步」，在客户端动态计算任务可用性状态机，提供高频键盘与拖拽排期体验。 |
| **`/mobile`** | React Native + Expo + `expo-sqlite` | Android 主力端（与 Web 端功能完整对齐）。本地 SQLite 全量持久化，支持断网整理重排、网络恢复增量同步，以及 `expo-notifications` 系统级本地通知。 |
| **部署与备份** | Docker Compose + Git 增量 `.sql` 备份 | 单容器打包后端与 Web 静态资源，挂载宿主机 SQLite 数据卷；配合宿主机定时任务将校验通过的纯文本 `.sql` 增量推送到 GitHub 私有仓库备份。 |

### 数据库核心模型概览
- **`projects`**：`id`, `user_id`, `name`, `color`, `type` (`parallel` / `sequential`), `status` (`active` / `on_hold` / `completed`), `review_interval`, `last_reviewed_at`, `order_val`, `is_deleted`, `created_at`, `updated_at`
- **`tasks`**：`id`, `user_id`, `project_id`, `parent_id`, `content`, `description`, `type` (`parallel` / `sequential`, 可继承父级), `priority`, `flagged`, `defer_date`, `due_date`, `reminder_time`, `repeat_rule` (JSON 固定周期/完成后顺延规则), `status`, `completed_at`, `order_val`, `is_deleted`, `created_at`, `updated_at`
- **`tags` & `task_tags`**：多对多上下文标签体系，全表支持 `updated_at` 与 `is_deleted` 增量同步。

---

## 🚀 本地开发与部署

### 本地开发启动

1. **启动后端服务**
   ```bash
   cd backend
   npm install
   npx ts-node src/index.ts
   ```
   后端默认监听 `http://localhost:3000`，首次运行自动初始化本地 SQLite 数据库。

2. **启动 Web 前端**
   ```bash
   cd web
   npm install
   npm run dev
   ```

3. **启动 Android 移动端（Expo）**
   ```bash
   cd mobile
   npm install
   npx expo start
   ```

### Docker 生产环境自托管部署

```bash
docker compose up -d --build
```
服务默认映射至宿主机 `10030` 端口（`http://localhost:10030`），SQLite 数据库持久化挂载于 `./data` 目录。

### 数据备份与恢复机制

Vesta 采用 **「宿主机独立备份仓库统一增量 SQL 备份（主力）+ 变更前手动文件快照（辅助）」** 方案（详见 [docs/OPERATIONS.md](./docs/OPERATIONS.md)）：
- **集中式每日增量备份**：宿主机独立的私有备份仓库通过统一脚本与 `targets.conf` 纳管所有自托管 SQLite 数据库；只需在 `targets.conf` 中登记 `vesta` 的生产库路径，即可享受每日 `PRAGMA integrity_check;` 校验、原子导出 `vesta.sql` 与 Git 增量推送，业务仓库本身保持纯粹无冗余脚本。
- **升级前手动快照**：重大升级维护前直接执行 `cp data/vesta.db ./backup-$(date +%Y%m%d).db` 留存单文件快照。

---

## 🗺 迭代开发路线图总览

鉴于日常超过一半的整理与排期操作在手机端完成，Vesta 采用 **「一步到位升级数据底座 + 每个里程碑 Web 与 Android 双端同步对齐交付」** 的演进策略。

完整的功能拆解、技术改造点与分阶段验收标准详见 👉 **[ROADMAP.md](./ROADMAP.md)**。

- **Phase 0：基础工程骨架与同步原型**（已完成 ✅）
  Monorepo 初始化、后端基础表与 LWW 同步接口、Web 布局骨架、Android `expo-sqlite` 原型及 Docker 构建配置。
- **Phase 1：Vesta 模型一步到位升级、单主账号鉴权与三端同步闭环**（待开始）
  工程命名统一收敛为 `vesta`；一次性补齐双时间轴、双层顺序/平行、项目状态、检视与重复规则字段；落地单主账号口令登录与长效 JWT；打通 Backend + Web 本地缓存 + Android `expo-sqlite` 真实增量同步闭环。
- **Phase 2：任务全生命周期、零误判快捷录入与周期性重复引擎（Web + Android 双端对齐）**
  双端交付纯可视化快捷胶囊新建/编辑面板、项目状态与顺序/平行管理、多级子任务树排序，以及「固定日历周期 + 完成后顺延 N 天」双模重复任务引擎。
- **Phase 3：可用性状态机与五大核心视图工作台（Web + Android 双端对齐）**
  封装双端同构的动态可用性（Availability）计算引擎；双端同步实装「收件箱」、「今日聚焦（死线+星标）」、「可用行动池」、「日程预测（Upcoming 无焦虑拖拽/手势重排）」与「定期检视（Review）」完整工作流。
- **Phase 4：Android 本地闹钟通知、高频手势打磨与集中式备份运维对接（主力切换里程碑 🎯）**
  实装 Android 系统级本地提醒与横幅一键 Snooze、双端搜索与手势/快捷键打磨，并完善宿主机集中式 SQLite 备份对接与单库恢复 SOP，正式具备从 Todoist 全面切换主力自用的条件。
