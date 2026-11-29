export type NodeId = 1 | 2 | 3 | 4 | 5 | 6

export type NodeStatus = 'online' | 'syncing' | 'offline' | 'transfer' | 'unknown'

export type Phase =
  | 'REQUEST'
  | 'PREPARE'
  | 'VALIDATE'
  | 'READY'
  | 'ABORT'
  | 'COMMIT'
  | 'ROLLBACK'
  | 'DONE'

export type EventType =
  | 'snapshot'
  | 'node_status'
  | 'node_disconnect'
  | 'node_reconnect'
  | 'inventory_transfer'
  | 'catalog_sync'
  | 'distributed_query'
  | 'transaction_start'
  | 'transaction_commit'
  | 'transaction_rollback'

export interface NodeDefinition {
  id: NodeId
  name: string
  shortName: string
  department: string
  coverage: string
  role: string
  description: string
  /** Normalized position inside the cropped Bolivia map (0..1). */
  position: { x: number; y: number }
  accent: string
  labelPlacement: 'top' | 'bottom' | 'left' | 'right'
}

export interface DbVentaRow {
  id_venta?: number
  departamento_id?: string
  total_bs?: number | string
  fecha_hora?: string
}

export interface DbInventarioRow {
  id_producto?: number
  stock_actual?: number
  stock_minimo?: number
}

export interface DbPreview {
  ventas_total?: number | null
  detalle_venta_total?: number | null
  ventas_por_departamento?: Array<{ departamento_id: string; ventas: number }>
  detalle_por_departamento?: Array<{ departamento_id: string; detalles: number }>
  ultimas_ventas?: DbVentaRow[]
  inventario_top?: DbInventarioRow[]
  catalogo_total?: number | null
  clientes_publicos?: number | null
  clientes_financiero?: number | null
  stock_total?: number | null
  actualizado_en?: string | null
  error?: string | null
}

export interface NodeSnapshot {
  node_id: NodeId
  status?: NodeStatus
  last_sync?: string | null
  records?: number | null
  operations?: number | null
  latency_ms?: number | null
  db_preview?: DbPreview | null
}

export interface NetworkStatsPayload {
  total_nodes?: number
  available_nodes?: number
  disconnected_nodes?: number
  active_transfers?: number
  operations?: number
}

export interface NetworkEvent {
  event: EventType
  event_id?: string
  node_id?: NodeId
  source_node?: NodeId
  destination_node?: NodeId
  phase?: Phase
  status?: string
  quantity?: number
  timestamp?: string
  transaction_id?: string
  message?: string
  nodes?: NodeSnapshot[]
  stats?: NetworkStatsPayload
}

export interface NetworkNode extends NodeDefinition {
  status: NodeStatus
  lastSync: string | null
  records: number | null
  operations: number | null
  latencyMs: number | null
  dbPreview: DbPreview | null
}

export interface ActivityEvent {
  id: string
  type: EventType
  timestamp: string
  source: NodeId | null
  destination: NodeId | null
  phase?: Phase
  status: string
  quantity?: number
  message?: string
  transactionId?: string
}

export interface ActiveTransfer {
  id: string
  source: NodeId
  destination: NodeId
  quantity?: number
  startedAt: number
  duration: number
  phase: Phase
  status: 'active' | 'aborted'
}

export type TxPhaseId = 'request' | 'prepare' | 'validate' | 'ready' | 'commit' | 'done'

export type TxPhaseState = 'pending' | 'active' | 'done' | 'failed'

export interface TxPhase {
  id: TxPhaseId
  label: string
  detail: string
  state: TxPhaseState
}

export type TransactionStatus = 'idle' | 'running' | 'waiting' | 'committed' | 'aborted'

export interface TransactionState {
  id: string | null
  source: NodeId
  destination: NodeId
  quantity: number
  status: TransactionStatus
  phase: TxPhaseId | null
  phases: TxPhase[]
  coordinator: NodeId
  startedAt: string | null
  completedAt: string | null
  message: string
  mode: 'demo' | 'live'
}

export type SocketState = 'idle' | 'connecting' | 'open' | 'closed' | 'error'
export type MonitorMode = 'demo' | 'live'

export interface NetworkStats {
  totalNodes: number
  availableNodes: number | null
  disconnectedNodes: number | null
  activeTransfers: number
  operations: number | null
}

export interface StartTransactionResult {
  ok: boolean
  error?: string
}
