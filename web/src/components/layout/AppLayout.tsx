import React, { useEffect, useMemo, useState } from "react"
import { Outlet, NavLink, useNavigate } from "react-router-dom"
import {
  Menu,
  Inbox,
  Flame,
  Zap,
  CalendarRange,
  RotateCw,
  Search,
  Plus,
  RefreshCw,
  LogOut,
  WifiOff,
  Tag as TagIcon,
  X,
  CheckCircle2,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useVesta } from "@/store/VestaContext"
import { computeAvailability } from "@/lib/availability"
import { ProjectModal } from "@/components/ProjectModal"
import { TaskEditor } from "@/components/TaskEditor"
import { SearchModal } from "@/components/SearchModal"

export const AppLayout: React.FC = () => {
  const navigate = useNavigate()
  const [isSidebarOpen, setIsSidebarOpen] = useState(true)
  const [projectModalOpen, setProjectModalOpen] = useState(false)
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [newTagName, setNewTagName] = useState("")
  const [addingTag, setAddingTag] = useState(false)

  const {
    projects,
    tasks,
    tags,
    syncStatus,
    pendingCount,
    syncNow,
    logout,
    user,
    createProject,
    createTask,
    createTag,
    deleteTag,
  } = useVesta()

  const avail = useMemo(() => computeAvailability(projects, tasks), [projects, tasks])
  const inboxCount = useMemo(
    () => tasks.filter((t) => !t.project_id && t.status === 0).length,
    [tasks]
  )

  const toggleSidebar = () => setIsSidebarOpen((prev) => !prev)

  // Global keyboard shortcuts: `Cmd/Ctrl + K` search, `Q` quick capture
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setSearchOpen((prev) => !prev)
        return
      }
      const target = e.target as HTMLElement | null
      const tagName = target?.tagName?.toLowerCase()
      if (tagName === "input" || tagName === "textarea" || tagName === "select" || target?.isContentEditable) {
        return
      }
      if (e.key.toLowerCase() === "q" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        setQuickAddOpen(true)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
      {/* Top Navigation Bar */}
      <header className="flex h-12 items-center justify-between border-b px-4 shrink-0 bg-primary/5">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={toggleSidebar} className="h-8 w-8">
            <Menu className="h-5 w-5" />
            <span className="sr-only">Toggle Sidebar</span>
          </Button>
          <div className="flex items-center gap-1.5 font-semibold text-sm mr-2">
            <Flame className="h-4 w-4 text-orange-500" />
            <span>Vesta</span>
          </div>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="hidden sm:flex items-center justify-between gap-2 h-8 w-64 px-2.5 rounded-md bg-background/60 border text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              搜索任务与项目...
            </span>
            <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-muted">⌘K</kbd>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => setQuickAddOpen(true)}
            className="h-8 text-xs gap-1 rounded-full px-3"
            title="快速新建任务 (快捷键 Q)"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">速记</span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => void syncNow()}
            className="h-8 text-xs text-muted-foreground gap-1.5"
            title="立即增量同步"
          >
            {syncStatus === "offline" ? (
              <>
                <WifiOff className="h-3.5 w-3.5 text-amber-500" />
                <span>离线{pendingCount > 0 ? ` (${pendingCount})` : ""}</span>
              </>
            ) : (
              <>
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncStatus === "syncing" ? "animate-spin text-primary" : ""}`}
                />
                <span className="hidden sm:inline">
                  {syncStatus === "syncing"
                    ? "同步中..."
                    : pendingCount > 0
                      ? `待同步 (${pendingCount})`
                      : "已同步"}
                </span>
              </>
            )}
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => void logout()}
            className="h-8 w-8 text-muted-foreground"
            title={`退出登录 (${user?.username ?? "owner"})`}
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside
          className={`
            ${isSidebarOpen ? "w-64" : "w-0"}
            transition-all duration-300 ease-in-out overflow-hidden flex-shrink-0 bg-muted/30 border-r
          `}
        >
          <div className="h-full w-64 overflow-y-auto p-2 py-4 flex flex-col gap-1">
            <nav className="flex flex-col gap-1">
              <NavLink
                to="/app/inbox"
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    isActive ? "bg-primary/10 text-primary" : "hover:bg-muted text-foreground/80"
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Inbox className="h-4 w-4 text-blue-500" />
                  收件箱
                </span>
                {inboxCount > 0 && (
                  <span className="text-xs text-muted-foreground">{inboxCount}</span>
                )}
              </NavLink>
              <NavLink
                to="/app/today"
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    isActive ? "bg-primary/10 text-primary" : "hover:bg-muted text-foreground/80"
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Flame className="h-4 w-4 text-orange-500" />
                  今日聚焦
                </span>
                {avail.todayCount > 0 && (
                  <span className="text-xs font-medium text-orange-600">{avail.todayCount}</span>
                )}
              </NavLink>
              <NavLink
                to="/app/available"
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    isActive ? "bg-primary/10 text-primary" : "hover:bg-muted text-foreground/80"
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Zap className="h-4 w-4 text-emerald-500" />
                  可用行动池
                </span>
                {avail.availableTasks.length > 0 && (
                  <span className="text-xs text-muted-foreground">{avail.availableTasks.length}</span>
                )}
              </NavLink>
              <NavLink
                to="/app/upcoming"
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    isActive ? "bg-primary/10 text-primary" : "hover:bg-muted text-foreground/80"
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <CalendarRange className="h-4 w-4 text-purple-500" />
                  日程预测
                </span>
                {avail.overdueHardTasks.length > 0 && (
                  <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-red-100 text-red-700">
                    {avail.overdueHardTasks.length}
                  </span>
                )}
              </NavLink>
              <NavLink
                to="/app/review"
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    isActive ? "bg-primary/10 text-primary" : "hover:bg-muted text-foreground/80"
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <RotateCw className="h-4 w-4 text-amber-600" />
                  定期检视
                </span>
                {avail.dueReviewProjects.length > 0 && (
                  <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700">
                    {avail.dueReviewProjects.length}
                  </span>
                )}
              </NavLink>
              <NavLink
                to="/app/logbook"
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    isActive ? "bg-primary/10 text-primary" : "hover:bg-muted text-foreground/80"
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <CheckCircle2 className="h-4 w-4 text-slate-500" />
                  已完成日志
                </span>
              </NavLink>
            </nav>

            {/* Projects Section */}
            <div className="mt-7">
              <div className="px-3 text-xs font-semibold text-muted-foreground mb-2 flex items-center justify-between">
                <span>项目</span>
                <button
                  type="button"
                  onClick={() => setProjectModalOpen(true)}
                  className="p-0.5 rounded hover:bg-muted hover:text-foreground"
                  title="新建项目"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <nav className="flex flex-col gap-0.5">
                {projects.length === 0 ? (
                  <div className="px-3 py-1.5 text-xs text-muted-foreground">暂无项目</div>
                ) : (
                  projects.map((project) => (
                    <NavLink
                      key={project.id}
                      to={`/app/projects/${project.id}`}
                      className={({ isActive }) =>
                        `flex items-center justify-between gap-2 rounded-md px-3 py-1.5 text-sm transition-colors ${
                          isActive
                            ? "bg-primary/10 text-primary font-medium"
                            : "hover:bg-muted text-foreground/80"
                        }`
                      }
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: project.color || "#f97316" }}
                        />
                        <span className="truncate">{project.name}</span>
                      </div>
                      {project.status === "on_hold" && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 shrink-0">
                          暂停
                        </span>
                      )}
                    </NavLink>
                  ))
                )}
              </nav>
            </div>

            {/* Tags Section */}
            <div className="mt-6">
              <div className="px-3 text-xs font-semibold text-muted-foreground mb-2 flex items-center justify-between">
                <span>标签</span>
                <button
                  type="button"
                  onClick={() => setAddingTag((prev) => !prev)}
                  className="p-0.5 rounded hover:bg-muted hover:text-foreground"
                  title="新建标签"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              {addingTag && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (newTagName.trim()) {
                      createTag(newTagName.trim())
                      setNewTagName("")
                      setAddingTag(false)
                    }
                  }}
                  className="px-2 mb-2 flex items-center gap-1"
                >
                  <Input
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                    placeholder="标签名..."
                    className="h-7 text-xs"
                    autoFocus
                  />
                  <Button type="submit" size="sm" className="h-7 px-2 text-xs">
                    加
                  </Button>
                </form>
              )}
              <div className="px-2 flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag.id}
                    className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground group"
                  >
                    <TagIcon className="h-3 w-3" />
                    {tag.name}
                    <button
                      type="button"
                      onClick={() => deleteTag(tag.id)}
                      className="opacity-0 group-hover:opacity-100 hover:text-red-600"
                      title="删除标签"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto bg-background flex justify-center">
          <div className="w-full max-w-4xl p-6 lg:p-8">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Create Project Modal */}
      <ProjectModal
        open={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        onSave={(data) => {
          const created = createProject(data)
          if (created) {
            navigate(`/app/projects/${created.id}`)
          }
        }}
      />

      {/* Global Quick Capture Modal */}
      {quickAddOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-20 px-4">
          <div className="w-full max-w-xl">
            <TaskEditor
              defaultProjectId={null}
              submitLabel="立即捕获"
              onSubmit={(val) => {
                createTask(val)
                setQuickAddOpen(false)
              }}
              onCancel={() => setQuickAddOpen(false)}
            />
          </div>
        </div>
      )}
      {/* Global Search Modal */}
      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  )
}
