import { NODE_STATUS_META } from '../../data/nodes'
import { useClock } from '../../hooks/useClock'
import { EVENT_META, getStatusLabel, getStatusTone } from '../../lib/eventMeta'
import { formatNumber, formatRelative, formatTime } from '../../lib/format'
import type { ActivityEvent, MonitorMode, NetworkNode } from '../../types/network'

interface NodeDetailPanelProps {
  node: NetworkNode | null
  events: ActivityEvent[]
  mode: MonitorMode
  onClose: () => void
  onDemoStatus: (id: NetworkNode['id'], status: 'online' | 'offline') => void
  onDemoSync: (id: NetworkNode['id']) => void
}

export function NodeDetailPanel({
  node,
  events,
  mode,
  onClose,
  onDemoStatus,
  onDemoSync,
}: NodeDetailPanelProps) {
  const now = useClock(5000)

  if (!node) {
    return (
      <section className="panel node-detail node-detail--empty" aria-label="Detalle del nodo">
        <div className="panel__header">
          <div>
            <span className="panel__eyebrow">Nodo</span>
            <h2 className="panel__title">Detalle del nodo</h2>
          </div>
        </div>
        <div className="empty-state">
          <h3>Haz clic en un nodo del mapa</h3>
          <p>
            Verás su estado, cobertura, última sincronización y actividad. En
            modo DEMO también podrás desconectarlo o resincronizarlo.
          </p>
        </div>
      </section>
    )
  }

  const meta = NODE_STATUS_META[node.status]
  const nodeEvents = events
    .filter((event) => event.source === node.id || event.destination === node.id)
    .slice(0, 4)

  return (
    <section className="panel node-detail" aria-label={`Detalle del nodo ${node.name}`}>
      <div className="node-detail__hero">
        <div>
          <span className="panel__eyebrow">Nodo N{node.id}</span>
          <h2 className="node-detail__name">{node.name}</h2>
          <p className="node-detail__dept">{node.coverage}</p>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
          ×
        </button>
      </div>

      <div className="node-detail__status">
        <span className="status-dot" style={{ backgroundColor: meta.color, color: meta.color }} />
        <span className={`status-badge status-badge--${node.status}`}>{meta.label}</span>
        <span className="node-detail__sync">
          {node.status === 'offline'
            ? 'Sin conexión activa'
            : `Última sync: ${formatRelative(node.lastSync, now.getTime())}`}
        </span>
      </div>

      <p className="node-detail__description">{node.description}</p>

      <dl className="detail-kv">
        <div><dt>Función</dt><dd>{node.role}</dd></div>
        <div><dt>Registros</dt><dd>{formatNumber(node.records)}</dd></div>
        <div><dt>Operaciones</dt><dd>{formatNumber(node.operations)}</dd></div>
        <div><dt>Latencia</dt><dd>{node.latencyMs === null ? '—' : `${node.latencyMs} ms`}</dd></div>
      </dl>

      {mode === 'demo' && (
        <div className="node-detail__actions">
          <span className="detail-label">Pruebas DEMO</span>
          <div className="button-row">
            <button
              type="button"
              className="btn btn--ghost btn--small"
              onClick={() => onDemoSync(node.id)}
              disabled={node.status === 'syncing' || node.status === 'transfer'}
            >
              {node.status === 'offline' ? 'Resincronizar' : 'Sincronizar'}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--small"
              onClick={() =>
                onDemoStatus(node.id, node.status === 'offline' ? 'online' : 'offline')
              }
              disabled={node.status === 'syncing' || node.status === 'transfer'}
            >
              {node.status === 'offline' ? 'Reconectar' : 'Desconectar'}
            </button>
          </div>
          <p className="node-detail__note">
            Desconectar simula una caída de red: las transferencias activas con
            este nodo se abortan (ROLLBACK) y los demás nodos siguen operando.
          </p>
        </div>
      )}

      <div className="node-detail__section">
        <div className="section-heading">
          <span>Actividad reciente</span>
        </div>
        {nodeEvents.length === 0 ? (
          <p className="node-detail__empty-activity">Sin actividad reciente.</p>
        ) : (
          <div className="mini-feed">
            {nodeEvents.map((event) => {
              const eventMeta = EVENT_META[event.type]
              const tone = getStatusTone(event.status)
              return (
                <div className="mini-feed__row" key={event.id}>
                  <time dateTime={event.timestamp}>{formatTime(event.timestamp)}</time>
                  <span className={`mini-feed__type feed-type--${eventMeta.tone}`}>
                    {event.message ?? eventMeta.short}
                  </span>
                  <span className={`status-badge status-badge--${tone}`}>
                    {getStatusLabel(event.status)}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
