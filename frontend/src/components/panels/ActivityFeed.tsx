import { useMemo, useState } from 'react'
import { getNodeDefinition } from '../../data/nodes'
import { EVENT_META, getStatusLabel, getStatusTone } from '../../lib/eventMeta'
import { formatTime } from '../../lib/format'
import type { ActivityEvent, NodeId, SocketState } from '../../types/network'

type FeedFilter = 'all' | 'transactions'

interface ActivityFeedProps {
  events: ActivityEvent[]
  mode: 'demo' | 'live'
  connection: SocketState
}

function nodeName(id: NodeId | null): string {
  if (!id) return ''
  return getNodeDefinition(id).shortName
}

export function ActivityFeed({ events, mode, connection }: ActivityFeedProps) {
  const [filter, setFilter] = useState<FeedFilter>('all')
  const filtered = useMemo(() => {
    const source =
      filter === 'transactions'
        ? events.filter(
            (event) =>
              event.type === 'transaction_start' ||
              event.type === 'transaction_commit' ||
              event.type === 'transaction_rollback' ||
              event.phase !== undefined,
          )
        : events
    return source.slice(0, 20)
  }, [events, filter])

  return (
    <section className="panel feed-panel feed-panel--simple" aria-label="Actividad reciente">
      <div className="panel__header">
        <div>
          <span className="panel__eyebrow">Actividad</span>
          <h2 className="panel__title">Eventos recientes</h2>
        </div>
        <div className="feed-filters">
          <button
            type="button"
            className={`feed-filter ${filter === 'all' ? 'is-active' : ''}`}
            onClick={() => setFilter('all')}
          >
            Todo
          </button>
          <button
            type="button"
            className={`feed-filter ${filter === 'transactions' ? 'is-active' : ''}`}
            onClick={() => setFilter('transactions')}
          >
            Solo 2PC
          </button>
        </div>
      </div>

      <div className="feed-list">
        {filtered.length === 0 ? (
          <p className="feed-empty-simple">
            {mode === 'demo'
              ? 'Aún no hay eventos. En DEMO aparecerán automáticamente.'
              : connection === 'open'
                ? 'Conectado al backend. Aún no hay transferencias o transacciones registradas.'
                : connection === 'connecting'
                  ? 'Conectando al backend…'
                  : 'No hay conexión con el backend. Verifica que el servicio esté activo.'}
          </p>
        ) : (
          filtered.map((event) => {
            const meta = EVENT_META[event.type]
            const tone = getStatusTone(event.status)
            const source = nodeName(event.source)
            const destination = nodeName(event.destination)
            const route = source ? (destination ? `${source} → ${destination}` : source) : null
            return (
              <article key={event.id} className="feed-row feed-row--simple">
                <time className="feed-time" dateTime={event.timestamp}>
                  {formatTime(event.timestamp)}
                </time>
                <div className="feed-body">
                  <p className="feed-message">
                    <strong className={`feed-type--${meta.tone}`}>{meta.short}</strong>
                    {route ? ` · ${route}` : ''}
                    {event.quantity !== undefined ? ` · ${event.quantity} u.` : ''}
                    {' — '}
                    {event.message ?? meta.label}
                  </p>
                </div>
                <span className={`status-badge status-badge--${tone}`}>
                  {getStatusLabel(event.status)}
                </span>
              </article>
            )
          })
        )}
      </div>
    </section>
  )
}
