import type {
  EventType,
  NetworkEvent,
  NodeId,
  NodeSnapshot,
  NodeStatus,
  Phase,
  SocketState,
} from '../types/network'

const EVENT_TYPES: EventType[] = [
  'snapshot',
  'node_status',
  'node_disconnect',
  'node_reconnect',
  'inventory_transfer',
  'catalog_sync',
  'distributed_query',
  'transaction_start',
  'transaction_commit',
  'transaction_rollback',
]

const NODE_IDS: NodeId[] = [1, 2, 3, 4, 5, 6]
const NODE_STATUSES: NodeStatus[] = [
  'online',
  'syncing',
  'offline',
  'transfer',
  'unknown',
]
const PHASES: Phase[] = [
  'REQUEST',
  'PREPARE',
  'VALIDATE',
  'READY',
  'ABORT',
  'COMMIT',
  'ROLLBACK',
  'DONE',
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asNodeId(value: unknown): NodeId | undefined {
  const parsed = typeof value === 'string' ? Number(value) : value
  return typeof parsed === 'number' && NODE_IDS.includes(parsed as NodeId)
    ? (parsed as NodeId)
    : undefined
}

function asStatus(value: unknown): NodeStatus | undefined {
  return typeof value === 'string' && NODE_STATUSES.includes(value as NodeStatus)
    ? (value as NodeStatus)
    : undefined
}

function asPhase(value: unknown): Phase | undefined {
  if (typeof value !== 'string') return undefined
  const upper = value.toUpperCase() as Phase
  return PHASES.includes(upper) ? upper : undefined
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : undefined
  }
  return undefined
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined
}

function normalizeSnapshot(value: unknown): NodeSnapshot | null {
  if (!isRecord(value)) return null
  const nodeId = asNodeId(value.node_id ?? value.nodeId ?? value.id)
  if (!nodeId) return null
  const rawPreview = value.db_preview ?? value.dbPreview
  return {
    node_id: nodeId,
    status: asStatus(value.status),
    last_sync: asString(value.last_sync ?? value.lastSync) ?? null,
    records: asNumber(value.records) ?? null,
    operations: asNumber(value.operations) ?? null,
    latency_ms: asNumber(value.latency_ms ?? value.latencyMs) ?? null,
    db_preview: isRecord(rawPreview) ? (rawPreview as NodeSnapshot['db_preview']) : undefined,
  }
}

/**
 * Accepts the documented contract and the most common snake_case/camelCase
 * variants, so a future backend can be connected without rewriting the UI.
 */
export function normalizeEvent(input: unknown): NetworkEvent | null {
  if (!isRecord(input)) return null

  const rawType = asString(input.event ?? input.type)
  if (!rawType || !EVENT_TYPES.includes(rawType as EventType)) return null

  const rawNodes = input.nodes
  const nodes = Array.isArray(rawNodes)
    ? rawNodes.map(normalizeSnapshot).filter((node): node is NodeSnapshot => node !== null)
    : undefined

  const rawStats = input.stats
  const stats = isRecord(rawStats)
    ? {
        total_nodes: asNumber(rawStats.total_nodes ?? rawStats.totalNodes),
        available_nodes: asNumber(rawStats.available_nodes ?? rawStats.availableNodes),
        disconnected_nodes: asNumber(
          rawStats.disconnected_nodes ?? rawStats.disconnectedNodes,
        ),
        active_transfers: asNumber(
          rawStats.active_transfers ?? rawStats.activeTransfers,
        ),
        operations: asNumber(rawStats.operations),
      }
    : undefined

  return {
    event: rawType as EventType,
    event_id: asString(input.event_id ?? input.eventId ?? input.id),
    node_id: asNodeId(input.node_id ?? input.nodeId ?? input.node),
    source_node: asNodeId(input.source_node ?? input.sourceNode ?? input.source),
    destination_node: asNodeId(
      input.destination_node ?? input.destinationNode ?? input.destination,
    ),
    phase: asPhase(input.phase),
    status: asString(input.status),
    quantity: asNumber(input.quantity),
    timestamp: asString(input.timestamp) ?? new Date().toISOString(),
    transaction_id: asString(
      input.transaction_id ?? input.transactionId ?? input.tx_id,
    ),
    message: asString(input.message ?? input.detail),
    nodes: nodes?.length ? nodes : undefined,
    stats,
  }
}

interface NetworkEventClientOptions {
  url: string
  onEvent: (event: NetworkEvent) => void
  onState: (state: SocketState) => void
  onError?: (message: string) => void
}

export class NetworkEventClient {
  private socket: WebSocket | null = null
  private reconnectTimer: number | null = null
  private reconnectAttempts = 0
  private manuallyClosed = false

  constructor(private readonly options: NetworkEventClientOptions) {}

  connect(): void {
    this.manuallyClosed = false
    this.clearReconnect()
    this.options.onState('connecting')

    try {
      this.socket = new WebSocket(this.options.url)
    } catch {
      this.options.onState('error')
      this.scheduleReconnect()
      return
    }

    this.socket.onopen = () => {
      this.reconnectAttempts = 0
      this.options.onState('open')
    }

    this.socket.onmessage = (message) => {
      this.handleMessage(message.data)
    }

    this.socket.onerror = () => {
      this.options.onError?.('No fue posible mantener la conexión WebSocket.')
    }

    this.socket.onclose = () => {
      this.options.onState(this.manuallyClosed ? 'closed' : 'error')
      if (!this.manuallyClosed) this.scheduleReconnect()
    }
  }

  send(payload: unknown): boolean {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return false
    try {
      this.socket.send(JSON.stringify(payload))
      return true
    } catch {
      return false
    }
  }

  disconnect(): void {
    this.manuallyClosed = true
    this.clearReconnect()
    if (this.socket) {
      this.socket.onclose = null
      this.socket.close()
      this.socket = null
    }
    this.options.onState('closed')
  }

  private handleMessage(raw: unknown): void {
    if (typeof raw !== 'string') return

    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      this.options.onError?.('El backend envió un mensaje que no es JSON válido.')
      return
    }

    const candidates = Array.isArray(parsed)
      ? parsed
      : isRecord(parsed) && Array.isArray(parsed.events)
        ? parsed.events
        : [parsed]

    for (const candidate of candidates) {
      const event = normalizeEvent(candidate)
      if (event) this.options.onEvent(event)
    }
  }

  private scheduleReconnect(): void {
    if (this.manuallyClosed || this.reconnectTimer !== null) return
    const delay = Math.min(30_000, 1_500 * 2 ** this.reconnectAttempts)
    this.reconnectAttempts += 1
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null
      this.connect()
    }, delay)
  }

  private clearReconnect(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
  }
}
