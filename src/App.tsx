import { HashRouter, Navigate, NavLink, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { SessionProvider, useSession } from './lib/session'
import { EventProvider } from './lib/event'
import LoginPage from './pages/Login'
import HomePage from './pages/Home'
import JoinPage from './pages/Join'
import OverviewPage from './pages/Overview'
import IdeasPage from './pages/Ideas'
import PollsPage from './pages/Polls'
import AgendaPage from './pages/Agenda'
import TasksPage from './pages/Tasks'
import ExpensesPage from './pages/Expenses'
import PrivacyPage from './pages/Privacy'
import { Empty } from './ui'
import { PinGate } from './PinGate'
import { OfflineBanner } from './OfflineBanner'

function RequireAuth() {
  const { session, ready } = useSession()
  const location = useLocation()
  if (!ready) return <Loading />
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />
  return <><Outlet /><PinGate /></>
}

function Loading() {
  return <div className="flex min-h-screen items-center justify-center text-baby-400">Lädt …</div>
}

const TABS = [
  { to: '', label: 'Start', icon: '🏠', end: true },
  { to: 'ideen', label: 'Ideen', icon: '💡' },
  { to: 'umfragen', label: 'Abstimmen', icon: '🗳️' },
  { to: 'ablauf', label: 'Ablauf', icon: '📅' },
  { to: 'aufgaben', label: 'Aufgaben', icon: '✅' },
  { to: 'kosten', label: 'Kosten', icon: '💶' },
]

function EventLayout() {
  const { eventId = '' } = useParams()
  return (
    <EventProvider
      eventId={eventId}
      fallback={(s) => s === 'loading' ? <Loading /> : (
        <div className="mx-auto max-w-lg p-4 pt-10">
          <Empty>Diese Planung gibt es nicht oder du bist (noch) kein Mitglied.<br /><a className="mt-3 inline-block text-baby-700 underline" href="#/">Zur Übersicht</a></Empty>
        </div>
      )}
    >
      <div className="mx-auto min-h-screen max-w-lg px-4 pb-28 pt-4">
        <Outlet />
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-baby-200 bg-white/95 shadow-[0_-2px_10px_rgba(0,0,0,0.04)] pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex max-w-lg">
          {TABS.map((t) => (
            <NavLink key={t.to} to={t.to} end={t.end} className="flex flex-1 justify-center px-0.5 py-1.5">
              {({ isActive }) => (
                <span className={`relative flex w-full flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] transition ${isActive ? 'bg-baby-200 font-bold text-baby-900' : 'font-medium text-gray-500'}`}>
                  {isActive && <span className="absolute -top-1.5 h-1 w-8 rounded-full bg-baby-600" />}
                  <span className={`text-xl leading-none ${isActive ? '' : 'opacity-60 grayscale'}`}>{t.icon}</span>
                  {t.label}
                </span>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </EventProvider>
  )
}

export default function App() {
  return (
    <SessionProvider>
      <OfflineBanner />
      <HashRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/datenschutz" element={<PrivacyPage />} />
          <Route element={<RequireAuth />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/einladung/:token" element={<JoinPage />} />
            <Route path="/e/:eventId" element={<EventLayout />}>
              <Route index element={<OverviewPage />} />
              <Route path="ideen" element={<IdeasPage />} />
              <Route path="umfragen" element={<PollsPage />} />
              <Route path="ablauf" element={<AgendaPage />} />
              <Route path="aufgaben" element={<TasksPage />} />
              <Route path="kosten" element={<ExpensesPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </SessionProvider>
  )
}
