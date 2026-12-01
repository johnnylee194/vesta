import React from "react"
import { Routes, Route, Navigate } from "react-router-dom"
import { AppLayout } from "./components/layout/AppLayout"
import { Inbox } from "./pages/Inbox"
import { Login } from "./pages/Login"
import { ProjectView } from "./pages/ProjectView"
import { TodayView } from "./pages/TodayView"
import { AvailableView } from "./pages/AvailableView"
import { UpcomingView } from "./pages/UpcomingView"
import { ReviewView } from "./pages/ReviewView"
import { LogbookView } from "./pages/LogbookView"
import { VestaProvider, useVesta } from "./store/VestaContext"

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { token, authReady } = useVesta()
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
        正在加载 Vesta 工作台...
      </div>
    )
  }
  if (!token) {
    return <Navigate to="/login" replace />
  }
  return <>{children}</>
}

function AppRoutes() {
  const { token } = useVesta()

  return (
    <Routes>
      <Route
        path="/login"
        element={token ? <Navigate to="/app/today" replace /> : <Login />}
      />
      <Route path="/" element={<Navigate to="/app/today" replace />} />
      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="inbox" element={<Inbox />} />
        <Route path="today" element={<TodayView />} />
        <Route path="available" element={<AvailableView />} />
        <Route path="upcoming" element={<UpcomingView />} />
        <Route path="review" element={<ReviewView />} />
        <Route path="logbook" element={<LogbookView />} />
        <Route path="projects/:projectId" element={<ProjectView />} />
      </Route>
    </Routes>
  )
}

function App() {
  return (
    <VestaProvider>
      <AppRoutes />
    </VestaProvider>
  )
}

export default App
