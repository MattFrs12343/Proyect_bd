import { useMemo, useState } from 'react'
import { NODE_STATUS_META } from '../../data/nodes'
import { formatNumber } from '../../lib/format'
import type { NetworkNode, NodeId } from '../../types/network'

type DbTab = 'all' | NodeId

interface DatabaseViewerProps {
  nodes: NetworkNode[]
  mode: 'demo' | 'live'
}

function asText(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  return String(value)
}

function NodeDbCard({
  node,
  compact,
  mode,
}: {
  node: NetworkNode
  compact?: boolean
  mode: 'demo' | 'live'
}) {
  const meta = NODE_STATUS_META[node.status]
  const preview = node.dbPreview
  const offline = node.status === 'offline' || node.status === 'unknown'

  return (
    <article className={`db-card ${compact ? 'db-card--compact' : ''}`}>
      <header className="db-card__header">
        <div>
          <span className="panel__eyebrow">Nodo N{node.id} · {node.coverage}</span>
          <h3 className="db-card__title">{node.name}</h3>
        </div>
        <span className={`status-badge status-badge--${node.status}`}>{meta.label}</span>
      </header>

      {offline ? (
        <p className="db-card__empty">
          {node.status === 'unknown'
            ? 'Esperando datos del backend…'
            : `Base de datos no disponible. ${preview?.error ? '' : 'Nodo desconectado o sin conexión.'}`}
        </p>
      ) : (
        <>
          <div className="db-metrics">
            <div><span>Ventas (frag.)</span><strong>{formatNumber(preview?.ventas_total ?? null)}</strong></div>
            <div><span>Detalle venta</span><strong>{formatNumber(preview?.detalle_venta_total ?? null)}</strong></div>
            <div><span>Stock local</span><strong>{formatNumber(preview?.stock_total ?? null)}</strong></div>
            <div><span>Catálogo réplica</span><strong>{formatNumber(preview?.catalogo_total ?? null)}</strong></div>
            <div><span>Clientes públicos</span><strong>{formatNumber(preview?.clientes_publicos ?? null)}</strong></div>
            <div>
              <span>Financiero (N1)</span>
              <strong>{node.id === 1 ? formatNumber(preview?.clientes_financiero ?? null) : 'Solo N1'}</strong>
            </div>
          </div>

          <div className="db-section">
            <h4>Fragmentación horizontal por departamento (VENTAS)</h4>
            {preview?.ventas_por_departamento?.length ? (
              <div className="db-tags">
                {preview.ventas_por_departamento.map((row) => (
                  <span key={row.departamento_id} className="db-tag">
                    {row.departamento_id}: {formatNumber(row.ventas)} ventas
                  </span>
                ))}
              </div>
            ) : (
              <p className="db-muted">Sin datos.</p>
            )}
          </div>

          <div className="db-section">
            <h4>Fragmentación horizontal por departamento (DETALLE_VENTA)</h4>
            {preview?.detalle_por_departamento?.length ? (
              <div className="db-tags">
                {preview.detalle_por_departamento.map((row) => (
                  <span key={row.departamento_id} className="db-tag">
                    {row.departamento_id}: {formatNumber(row.detalles)} detalles
                  </span>
                ))}
              </div>
            ) : (
              <p className="db-muted">Sin datos.</p>
            )}
          </div>

          {!compact && (
            <>
              <div className="db-section">
                <h4>Últimas ventas</h4>
                {preview?.ultimas_ventas?.length ? (
                  <div className="db-table-wrap">
                    <table className="db-table">
                      <thead>
                        <tr><th>ID</th><th>Depto</th><th>Total Bs</th><th>Fecha</th></tr>
                      </thead>
                      <tbody>
                        {preview.ultimas_ventas.map((row, idx) => (
                          <tr key={`${row.id_venta ?? idx}`}>
                            <td>{asText(row.id_venta)}</td>
                            <td>{asText(row.departamento_id)}</td>
                            <td>{asText(row.total_bs)}</td>
                            <td className="db-cell-time">{asText(row.fecha_hora)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="db-muted">Sin datos.</p>
                )}
              </div>

              <div className="db-section">
                <h4>Inventario (top)</h4>
                {preview?.inventario_top?.length ? (
                  <div className="db-table-wrap">
                    <table className="db-table">
                      <thead>
                        <tr><th>Producto</th><th>Stock</th><th>Mín.</th></tr>
                      </thead>
                      <tbody>
                        {preview.inventario_top.map((row, idx) => (
                          <tr key={`${row.id_producto ?? idx}`}>
                            <td>{asText(row.id_producto)}</td>
                            <td>{asText(row.stock_actual)}</td>
                            <td>{asText(row.stock_minimo)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="db-muted">Sin datos.</p>
                )}
              </div>
            </>
          )}

          <footer className="db-card__footer">
            Actualizado: {asText(preview?.actualizado_en ?? node.lastSync)}
            {mode === 'demo' ? ' · DEMO' : ''}
          </footer>
        </>
      )}
    </article>
  )
}

export function DatabaseViewer({ nodes, mode }: DatabaseViewerProps) {
  const [tab, setTab] = useState<DbTab>('all')
  const selected = useMemo(
    () => (tab === 'all' ? null : nodes.find((node) => node.id === tab) ?? null),
    [nodes, tab],
  )

  return (
    <section className="panel db-viewer" aria-label="Bases de datos por nodo">
      <div className="panel__header db-viewer__header">
        <div>
          <span className="panel__eyebrow">Tiempo real</span>
          <h2 className="panel__title">Bases de datos por nodo</h2>
        </div>
        <div className="db-tabs" role="tablist" aria-label="Nodos de base de datos">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'all'}
            className={`feed-filter ${tab === 'all' ? 'is-active' : ''}`}
            onClick={() => setTab('all')}
          >
            Todas
          </button>
          {nodes.map((node) => (
            <button
              key={node.id}
              type="button"
              role="tab"
              aria-selected={tab === node.id}
              className={`feed-filter ${tab === node.id ? 'is-active' : ''}`}
              onClick={() => setTab(node.id)}
              title={node.name}
            >
              N{node.id}
            </button>
          ))}
        </div>
      </div>

      <p className="panel__intro">
        Vista en vivo desde WebSocket/snapshot. Evidencia por nodo: fragmentación horizontal de
        <strong> VENTAS/DETALLE_VENTA</strong> por <code>departamento_id</code>, inventario local,
        replicación de <strong>PRODUCTOS_CATALOGO</strong> y fragmentación vertical de clientes
        (<strong>financiero solo en N1</strong>). En nodos regionales (N4/N5/N6) se ven los
        departamentos cubiertos, p. ej. TJ/CH, OR/PO, BE/PA.
      </p>

      {tab === 'all' ? (
        <div className="db-grid">
          {nodes.map((node) => (
            <NodeDbCard key={node.id} node={node} compact mode={mode} />
          ))}
        </div>
      ) : selected ? (
        <div className="db-detail">
          <NodeDbCard node={selected} mode={mode} />
        </div>
      ) : null}
    </section>
  )
}
