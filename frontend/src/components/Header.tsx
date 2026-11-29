import { useClock } from '../hooks/useClock'
import { formatTime } from '../lib/format'
import type { MonitorMode, SocketState } from '../types/network'

interface HeaderProps {
  mode: MonitorMode
  connection: SocketState
  socketError: string | null
}

function connectionCopy(
  mode: MonitorMode,
  connection: SocketState,
): { label: string; tone: string } {
  if (mode === 'demo') return { label: 'Modo demostración', tone: 'amber' }
  if (connection === 'open') return { label: 'Conectado al backend', tone: 'green' }
  if (connection === 'connecting') return { label: 'Conectando…', tone: 'blue' }
  if (connection === 'error') return { label: 'Sin conexión al backend', tone: 'red' }
  return { label: 'Backend no conectado', tone: 'slate' }
}

export function Header({ mode, connection, socketError }: HeaderProps) {
  const now = useClock(1000)
  const copy = connectionCopy(mode, connection)

  return (
    <header className="header header--simple">
      <div className="brand">
        <svg className="brand__mark" viewBox="0 0 44 44" aria-hidden="true">
          <path
            d="M22 4 38 13v18L22 40 6 31V13Z"
            fill="rgba(56,189,248,0.08)"
            stroke="rgba(94,234,212,0.55)"
            strokeWidth="1.2"
          />
          <circle cx="22" cy="14" r="2.1" fill="#5eead4" />
          <circle cx="30" cy="19" r="1.6" fill="#38bdf8" />
          <circle cx="30" cy="26" r="1.6" fill="#38bdf8" />
          <circle cx="22" cy="31" r="1.6" fill="#38bdf8" />
          <circle cx="14" cy="26" r="1.6" fill="#38bdf8" />
          <circle cx="14" cy="19" r="1.6" fill="#38bdf8" />
        </svg>
        <div className="brand__copy">
          <h1>BoliviaDistribución</h1>
          <p>Monitoreo de la base de datos distribuida nacional</p>
        </div>
      </div>

      <div className="header__actions">
        <span className={`mode-badge mode-badge--${mode}`}>
          {mode === 'demo' ? 'DEMO' : 'LIVE'}
        </span>
        <div
          className={`conn-pill conn-pill--${copy.tone}`}
          title={socketError ?? undefined}
          aria-live="polite"
        >
          <span className="conn-pill__dot" />
          {copy.label}
        </div>
        <time className="header__time" dateTime={now.toISOString()}>
          {formatTime(now.toISOString())}
        </time>
      </div>
    </header>
  )
}
