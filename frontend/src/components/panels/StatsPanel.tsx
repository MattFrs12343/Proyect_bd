import { NODE_STATUS_META } from '../../data/nodes'
import { formatNumber } from '../../lib/format'
import type { MonitorMode, NetworkStats, NodeStatus } from '../../types/network'

interface StatsPanelProps {
  stats: NetworkStats
  statusCounts: Record<NodeStatus, number>
  mode: MonitorMode
}

function getNetworkState(stats: NetworkStats): {
  label: string
  tone: string
  detail: string
} {
  if (stats.availableNodes === null) {
    return {
      label: 'Sin datos',
      tone: 'slate',
      detail: 'Esperando información del backend.',
    }
  }
  if ((stats.disconnectedNodes ?? 0) > 0) {
    return {
      label: 'Degradada',
      tone: 'amber',
      detail: 'Hay nodos desconectados; los demás siguen operando localmente.',
    }
  }
  return {
    label: 'Operativa',
    tone: 'green',
    detail: 'Todos los nodos reportados están disponibles.',
  }
}

export function StatsPanel({ stats, mode }: StatsPanelProps) {
  const state = getNetworkState(stats)

  return (
    <section className="panel stats-panel stats-panel--simple" aria-label="Estado de la red">
      <div className="panel__header">
        <div>
          <span className="panel__eyebrow">Estado</span>
          <h2 className="panel__title">Red nacional</h2>
        </div>
        <span className={`soft-badge soft-badge--${state.tone}`}>{state.label}</span>
      </div>

      <p className="panel__intro">{state.detail}</p>

      <dl className="stats-list">
        <div className="stats-list__item">
          <dt>Disponibles</dt>
          <dd className="stats-list__value stats-list__value--green">
            {formatNumber(stats.availableNodes)} / {formatNumber(stats.totalNodes)}
          </dd>
        </div>
        <div className="stats-list__item">
          <dt>Desconectados</dt>
          <dd className="stats-list__value stats-list__value--red">
            {formatNumber(stats.disconnectedNodes)}
          </dd>
        </div>
        <div className="stats-list__item">
          <dt>Transferencias activas</dt>
          <dd className="stats-list__value stats-list__value--blue">
            {formatNumber(stats.activeTransfers)}
          </dd>
        </div>
        <div className="stats-list__item">
          <dt>Operaciones</dt>
          <dd className="stats-list__value">{formatNumber(stats.operations)}</dd>
        </div>
      </dl>

      <div className="status-key" aria-label="Significado de colores">
        {(['online', 'syncing', 'transfer', 'offline'] as NodeStatus[]).map((status) => (
          <span key={status} className="status-key__item">
            <span
              className="legend-dot"
              style={{ backgroundColor: NODE_STATUS_META[status].color }}
            />
            {NODE_STATUS_META[status].label}
          </span>
        ))}
      </div>

      {mode === 'demo' && (
        <p className="panel__footnote panel__footnote--demo">
          DEMO: cifras simuladas localmente para mostrar el comportamiento.
        </p>
      )}
    </section>
  )
}
