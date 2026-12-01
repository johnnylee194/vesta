# Vesta 自托管运维与数据备份恢复手册

本文档规范 **Vesta** 在宿主机上的生产部署、接入宿主机集中式 SQLite 备份仓库、变更前手动快照以及标准化灾难恢复流程。

---

## 1. 生产环境部署

1. 复制环境变量模板并填写强口令与密钥：
   ```bash
   cp .env.example .env
   ```
   至少修改以下配置项：
   - `JWT_SECRET`：随机生成的长字符串
   - `VESTA_OWNER_USERNAME`：主账号名（默认 `owner`）
   - `VESTA_OWNER_PASSWORD`：主账号访问口令

2. 启动 Docker 容器：
   ```bash
   docker compose up -d --build
   ```
   服务默认运行于宿主机 `10030` 端口，SQLite 数据库持久化位于 `./data/vesta.db`。

---

## 2. 接入宿主机集中式自动增量备份（主力方案）

Vesta 本身不内置独立的备份脚本，而是统一由宿主机独立的 **私有备份仓库**（`backup-all.sh` + `targets.conf`）每日定时串行完成 `PRAGMA integrity_check` 校验、原子 `.dump` 导出与 Git 增量推送。

只需在你的备份仓库 `targets.conf` 中新增以下 **1 行生产库配置**（测试环境不写入清单即可天然隔离）：

```text
vesta|/home/jlee/vesta/data/vesta.db|SELECT 'projects=' || (SELECT COUNT(*) FROM projects WHERE is_deleted=0 AND status!='completed') || ',active_tasks=' || (SELECT COUNT(*) FROM tasks WHERE is_deleted=0 AND status=0)
```

---

## 3. 手动文件快照（升级维护前辅助方案）

在执行容器镜像升级、数据结构变更或重大维护前，顺手留存一份单文件快照：

```bash
cp data/vesta.db ./backup-$(date +%Y%m%d).db
```

---

## 4. 标准化单库数据恢复流程（SOP）

因为备份仓库同时保管多个项目的 `.sql` 文件，回滚 Vesta 时**请勿在备份仓库中执行 `git checkout` 切换整个仓库**，而是使用 `git show` 单独提取指定历史版本的 `vesta.sql`：

1. **停服**（避免容器继续写入产生 WAL 冲突）：
   ```bash
   docker compose down
   ```
2. **查看备份历史并选定提交哈希**（在你的备份仓库目录执行）：
   ```bash
   git -C /path/to/your-backup-repo log -n 10 --oneline -- vesta.sql
   ```
3. **移走旧库并从指定历史版本 SQL 重建**：
   ```bash
   mv data/vesta.db data/vesta.db.broken
   rm -f data/vesta.db-wal data/vesta.db-shm
   git -C /path/to/your-backup-repo show <commit-hash>:vesta.sql | sqlite3 data/vesta.db
   ```
   *(若恢复最新备份，可直接 `sqlite3 data/vesta.db < /path/to/your-backup-repo/vesta.sql`；若使用手动快照，则 `cp ./backup-YYYYMMDD.db data/vesta.db`。)*
4. **核验记录数并重启服务**：
   ```bash
   sqlite3 data/vesta.db "SELECT COUNT(*) AS projects FROM projects WHERE is_deleted = 0; SELECT COUNT(*) AS tasks FROM tasks WHERE is_deleted = 0;"
   docker compose up -d
   ```
