import { useEffect, useState, type FormEvent } from 'react'
import { formatTime } from '../../lib/format'
import type {
  MonitorMode,
  NetworkNode,
  NodeId,
  SocketState,
  StartTransactionResult,
  TransactionState,
} from '../../types/network'

interface TransactionLabProps {
  open: boolean
  onToggle: () => void
  transaction: TransactionState
  nodes: NetworkNode[]
  mode: MonitorMode
  connection: SocketState
  onStart: (
    source: NodeId,
    destination: NodeId,
    quantity: number,
  ) => StartTransactionResult
}

function transactionTone(status: TransactionState['status']): string {
  if (status === 'committed') return 'green'
  if (status === 'aborted') return 'red'
  if (status === 'running' || status === 'waiting') return 'blue'
  return 'slate'
}

function transactionLabel(status: TransactionState['status']): string {
  if (status === 'committed') return 'COMMIT confirmado'
  if (status === 'aborted') return 'ROLLBACK aplicado'
  if (status === 'running') return 'Ejecutando 2PC'
  if (status === 'waiting') return 'Esperando backend'
  return 'En espera'
}

export function TransactionLab({
  open,
  onToggle,
  transaction,
  nodes,
  mode,
  connection,
  onStart,
}: TransactionLabProps) {
  const [source, setSource] = useState<NodeId>(transaction.source)
  const [destination, setDestination] = useState<NodeId>(
    transaction.destination,
  )
  const [quantity, setQuantity] = useState(transaction.quantity)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!transaction.id) return
    setSource(transaction.source)
    setDestination(transaction.destination)
    setQuantity(transaction.quantity)
  }, [
    transaction.destination,
    transaction.id,
    transaction.quantity,
    transaction.source,
  ])

  const running =
    transaction.status === 'running' || transaction.status === 'waiting'
  const canSend = !running && (mode === 'demo' || connection === 'open')
  const tone = transactionTone(transaction.status)
  const label = transactionLabel(transaction.status)
  const donePhases = transaction.phases.filter(
    (phase) => phase.state === 'done',
  ).length
  const progress = Math.round((donePhases / transaction.phases.length) * 100)

  const sourceName =
    nodes.find((node) => node.id === source)?.shortName ?? '—'
  const destinationName =
    nodes.find((node) => node.id === destination)?.shortName ?? '—'

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (source === destination) {
      setError('El origen y el destino deben ser distintos.')
      return
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setError('La cantidad debe ser mayor que cero.')
      return
    }
    const result = onStart(source, destination, quantity)
    setError(result.ok ? null : (result.error ?? 'No fue posible iniciar.'))
  }

  if (!open) {
    return (
      <button
        type="button"
        className={`lab-toggle ${running ? 'is-running' : ''}`}
        onClick={onToggle}
        aria-expanded={false}
      >
        <span className="lab-toggle__icon" aria-hidden="true">
          ⇄
        </span>
        <span className="lab-toggle__copy">
          <strong>Probar transferencia (2PC)</strong>
          <small>
            {running
              ? `${sourceName} → ${destinationName} · en curso`
              : 'Mueve inventario entre nodos con confirmación distribuida'}
          </small>
        </span>
        <span className={`lab-toggle__dot lab-toggle__dot--${tone}`} />
      </button>
    )
  }

  return (
    <section
      className="lab-panel"
      aria-label="Laboratorio de transacciones distribuidas"
    >
      <div className="lab-panel__header">
        <div>
          <span className="panel__eyebrow">Prueba guiada</span>
          <h2 className="lab-panel__title">Transferencia con 2PC</h2>
        </div>
        <div className="lab-panel__badges">
          <span className={`mode-badge mode-badge--${mode}`}>
            {mode === 'demo' ? 'DEMO' : 'LIVE'}
          </span>
          <span className="topology-chip">2PC</span>
          <span className="topology-chip">Coordinador N1</span>
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={onToggle}
          aria-label="Cerrar laboratorio de transacciones"
        >
          ×
        </button>
      </div>

      <div className="lab-panel__body">
        <form className="lab-controls" onSubmit={handleSubmit}>
          <div className="lab-controls__row">
            <label className="field">
              <span>Origen</span>
              <select
                value={source}
                onChange={(event) => setSource(Number(event.target.value) as NodeId)}
                disabled={running}
              >
                {nodes.map((node) => (
                  <option key={node.id} value={node.id}>
                    N{node.id} · {node.shortName}
                  </option>
                ))}
              </select>
            </label>
            <span className="lab-arrow" aria-hidden="true">
              →
            </span>
            <label className="field">
              <span>Destino</span>
              <select
                value={destination}
                onChange={(event) =>
                  setDestination(Number(event.target.value) as NodeId)
                }
                disabled={running}
              >
                {nodes.map((node) => (
                  <option key={node.id} value={node.id}>
                    N{node.id} · {node.shortName}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="lab-controls__row lab-controls__row--bottom">
            <label className="field field--qty">
              <span>Cantidad</span>
              <input
                type="number"
                min={1}
                step={1}
                value={quantity}
                onChange={(event) => setQuantity(Number(event.target.value))}
                disabled={running}
              />
            </label>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={!canSend}
            >
              {mode === 'demo' ? 'Ejecutar 2PC demo' : 'Enviar al backend'}
            </button>
          </div>

          {error && <p className="form-error">{error}</p>}
          {!canSend && mode === 'live' && (
            <p className="form-hint">
              Requiere WebSocket conectado. No se simula la transacción.
            </p>
          )}
          {mode === 'demo' && (
            <p className="form-hint">
              DEMO: prueba una cantidad alta para ver ABORT/ROLLBACK.
            </p>
          )}
        </form>

        <div className="lab-phases">
          <div className="tx-phase-list">
            {transaction.phases.map((phase, index) => (
              <div
                key={phase.id}
                className={`tx-phase tx-phase--${phase.state}`}
              >
                <span className="tx-phase__dot" aria-hidden="true">
                  {phase.state === 'done'
                    ? '✓'
                    : phase.state === 'failed'
                      ? '×'
                      : index + 1}
                </span>
                <span className="tx-phase__label">{phase.label}</span>
                <span className="tx-phase__detail">{phase.detail}</span>
              </div>
            ))}
          </div>
          <div className="tx-progress" aria-hidden="true">
            <span
              className={`tx-progress__fill tx-progress__fill--${tone}`}
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="tx-message">{transaction.message}</p>
        </div>

        <aside className="lab-summary">
          <span className={`status-badge status-badge--${tone}`}>
            {label}
          </span>
          <dl className="lab-summary__list">
            <div>
              <dt>Transacción</dt>
              <dd title={transaction.id ?? undefined}>
                {transaction.id ?? '—'}
              </dd>
            </div>
            <div>
              <dt>Participantes</dt>
              <dd>
                {sourceName} → {destinationName}
              </dd>
            </div>
            <div>
              <dt>Cantidad</dt>
              <dd>{quantity} u.</dd>
            </div>
            <div>
              <dt>Coordinador</dt>
              <dd>N1 · La Paz</dd>
            </div>
            <div>
              <dt>Inicio</dt>
              <dd>{formatTime(transaction.startedAt)}</dd>
            </div>
            <div>
              <dt>Fin</dt>
              <dd>{formatTime(transaction.completedAt)}</dd>
            </div>
          </dl>
          <p className="lab-summary__note">
            {mode === 'demo'
              ? 'Fases simuladas localmente. No representan una transacción real.'
              : 'Las fases reflejan los eventos recibidos por WebSocket.'}
          </p>
        </aside>
      </div>
    </section>
  )
}
