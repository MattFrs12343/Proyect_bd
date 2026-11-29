import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  createDemoNodes,
  DEMO_AUTO_EVENTS,
  DEMO_TOTAL_OPERATIONS,
  DEMO_INVENTORY,
  DEMO_SEED_EVENTS,
} from '../data/demo'
import {
  connectionKey,
  createTxPhases,
  getNodeDefinition,
  NODES,
  TX_PHASES,
} from '../data/nodes'
import { NetworkEventClient } from '../services/eventClient'
import type {
  ActivityEvent,
  ActiveTransfer,
  MonitorMode,
  NetworkEvent,
  NetworkNode,
  NetworkStats,
  NetworkStatsPayload,
  NodeId,
  NodeStatus,
  Phase,
  SocketState,
  StartTransactionResult,
  TransactionState,
  TxPhase,
  TxPhaseId,
  TxPhaseState,
} from '../types/network'

function resolveWsUrl(raw: string): string {
  if (!raw) return ''
  if (raw.startsWith('/') && typeof window !== 'undefined') {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${protocol}//${window.location.host}${raw}`
  }
  return raw
}

const WS_URL_RAW = (import.meta.env.VITE_WS_URL as string | undefined)?.trim() ?? ''
const MODE: MonitorMode = WS_URL_RAW ? 'live' : 'demo'
const WS_URL = resolveWsUrl(WS_URL_RAW)

const PHASE_TO_TX: Partial<Record<Phase, TxPhaseId>> = {
  REQUEST: 'request',
  PREPARE: 'prepare',
  VALIDATE: 'validate',
  READY: 'ready',
  ABORT: 'ready',
  COMMIT: 'commit',
  ROLLBACK: 'commit',
  DONE: 'done',
}

const PHASE_ORDER: TxPhaseId[] = TX_PHASES.map((phase) => phase.id)

function createInitialNodes(): NetworkNode[] {
  if (MODE === 'demo') return createDemoNodes()
  return NODES.map((node) => ({
    ...node,
    status: 'unknown',
    lastSync: null,
    records: null,
    operations: null,
    latencyMs: null,
    dbPreview: null,
  }))
}

function createInitialTransaction(): TransactionState {
  return {
    id: null,
    source: 2,
    destination: 6,
    quantity: 20,
    status: 'idle',
    phase: null,
    phases: createTxPhases(),
    coordinator: 1,
    startedAt: null,
    completedAt: null,
    message:
      MODE === 'demo'
        ? 'Listo para ejecutar una transferencia de demostración.'
        : 'Conecta el backend para iniciar una transacción real.',
    mode: MODE,
  }
}

function advancePhases(
  phases: TxPhase[],
  target: TxPhaseId,
  state: TxPhaseState,
): TxPhase[] {
  const targetIndex = PHASE_ORDER.indexOf(target)
  return phases.map((phase, index) => {
    if (index < targetIndex) {
      return phase.state === 'failed' ? phase : { ...phase, state: 'done' }
    }
    if (index === targetIndex) return { ...phase, state }
    return phase
  })
}

function failPhases(phases: TxPhase[], failedAt: TxPhaseId): TxPhase[] {
  const failedIndex = PHASE_ORDER.indexOf(failedAt)
  return phases.map((phase, index) => {
    if (index < failedIndex) {
      return phase.state === 'failed' ? phase : { ...phase, state: 'done' }
    }
    if (index === failedIndex) return { ...phase, state: 'failed' }
    if (phase.id === 'commit') return { ...phase, state: 'failed' }
    return { ...phase, state: 'pending' }
  })
}

function isNodeStatus(value: string | undefined): value is NodeStatus {
  return (
    value === 'online' ||
    value === 'syncing' ||
    value === 'offline' ||
    value === 'transfer' ||
    value === 'unknown'
  )
}

function isFailureStatus(status: string | undefined): boolean {
  if (!status) return false
  const normalized = status.toUpperCase()
  return (
    normalized.includes('ABORT') ||
    normalized.includes('ROLLBACK') ||
    normalized.includes('FAIL') ||
    normalized.includes('ERROR')
  )
}

function isCompletionStatus(status: string | undefined): boolean {
  if (!status) return false
  const normalized = status.toUpperCase()
  return (
    normalized === 'READY' ||
    normalized === 'COMMITTED' ||
    normalized === 'DONE' ||
    normalized === 'COMPLETED' ||
    normalized === 'OK' ||
    normalized === 'SUCCESS'
  )
}

export interface NetworkMonitor {
  mode: MonitorMode
  connection: SocketState
  socketError: string | null
  nodes: NetworkNode[]
  events: ActivityEvent[]
  activeTransfers: ActiveTransfer[]
  activeConnectionKeys: Set<string>
  stats: NetworkStats
  statusCounts: Record<NodeStatus, number>
  transaction: TransactionState
  startTransaction: (
    source: NodeId,
    destination: NodeId,
    quantity: number,
  ) => StartTransactionResult
  setDemoNodeStatus: (id: NodeId, status: 'online' | 'offline') => void
  syncDemoNode: (id: NodeId) => void
}

export function useNetworkMonitor(): NetworkMonitor {
  const [nodes, setNodes] = useState<NetworkNode[]>(createInitialNodes)
  const [events, setEvents] = useState<ActivityEvent[]>(() =>
    MODE === 'demo' ? DEMO_SEED_EVENTS : [],
  )
  const [activeTransfers, setActiveTransfers] = useState<ActiveTransfer[]>([])
  const [connection, setConnection] = useState<SocketState>(
    MODE === 'demo' ? 'closed' : 'idle',
  )
  const [socketError, setSocketError] = useState<string | null>(null)
  const [statsPayload, setStatsPayload] = useState<NetworkStatsPayload | null>(
    null,
  )
  const [operations, setOperations] = useState<number | null>(
    MODE === 'demo' ? DEMO_TOTAL_OPERATIONS : null,
  )
  const [transaction, setTransaction] = useState<TransactionState>(
    createInitialTransaction,
  )

  const timeoutsRef = useRef<number[]>([])
  const autoIndexRef = useRef(0)
  const demoInventoryRef = useRef({ ...DEMO_INVENTORY })
  const statusBeforeActivityRef = useRef(new Map<NodeId, NodeStatus>())
  const transactionRef = useRef(transaction)
  const clientRef = useRef<NetworkEventClient | null>(null)
  const nodesRef = useRef(nodes)
  const activeTransfersRef = useRef(activeTransfers)
  const abortedTransferIdsRef = useRef(new Set<string>())

  useEffect(() => {
    nodesRef.current = nodes
  }, [nodes])

  useEffect(() => {
    activeTransfersRef.current = activeTransfers
  }, [activeTransfers])

  const setTx = useCallback(
    (updater: (previous: TransactionState) => TransactionState) => {
      setTransaction((previous) => {
        const next = updater(previous)
        transactionRef.current = next
        return next
      })
    },
    [],
  )

  const schedule = useCallback((callback: () => void, delay: number) => {
    const id = window.setTimeout(() => {
      timeoutsRef.current = timeoutsRef.current.filter((timer) => timer !== id)
      callback()
    }, delay)
    timeoutsRef.current.push(id)
  }, [])

  const updateNode = useCallback(
    (id: NodeId | undefined, patch: Partial<NetworkNode>) => {
      if (!id) return
      setNodes((previous) =>
        previous.map((node) => (node.id === id ? { ...node, ...patch } : node)),
      )
    },
    [],
  )

  const recordEvent = useCallback((event: ActivityEvent) => {
    setEvents((previous) => [event, ...previous].slice(0, 100))
    if (MODE === 'demo') {
      setOperations((previous) => (previous ?? 0) + 1)
    }
  }, [])

  const setActivityStatus = useCallback((id: NodeId, status: NodeStatus) => {
    setNodes((previous) =>
      previous.map((node) => {
        if (node.id !== id) return node
        if (!statusBeforeActivityRef.current.has(id)) {
          statusBeforeActivityRef.current.set(id, node.status)
        }
        return { ...node, status }
      }),
    )
  }, [])

  const restoreActivityStatus = useCallback((id: NodeId) => {
    const previous = statusBeforeActivityRef.current.get(id)
    statusBeforeActivityRef.current.delete(id)
    if (previous === undefined) return
    setNodes((current) =>
      current.map((node) =>
        node.id === id &&
        (node.status === 'transfer' || node.status === 'syncing')
          ? { ...node, status: previous }
          : node,
      ),
    )
  }, [])

  const clearActivityStatus = useCallback((id: NodeId) => {
    statusBeforeActivityRef.current.delete(id)
  }, [])

  const abortTransfer = useCallback(
    (
      transfer: ActiveTransfer,
      reason: string,
      disconnectedId?: NodeId,
    ) => {
      if (abortedTransferIdsRef.current.has(transfer.id)) return
      abortedTransferIdsRef.current.add(transfer.id)

      setActiveTransfers((previous) =>
        previous.filter((item) => item.id !== transfer.id),
      )

      if (disconnectedId) {
        clearActivityStatus(disconnectedId)
        const other =
          transfer.source === disconnectedId
            ? transfer.destination
            : transfer.source
        restoreActivityStatus(other)
      } else {
        restoreActivityStatus(transfer.source)
        restoreActivityStatus(transfer.destination)
      }

      const sourceName = getNodeDefinition(transfer.source).shortName
      const destinationName = getNodeDefinition(transfer.destination).shortName
      const timestamp = new Date().toISOString()

      recordEvent({
        id: `${transfer.id}-abort`,
        type: 'inventory_transfer',
        timestamp,
        source: transfer.source,
        destination: transfer.destination,
        phase: 'ABORT',
        status: 'ABORTED',
        quantity: transfer.quantity,
        message: `ABORT automático · ${reason}`,
        transactionId: transfer.id,
      })

      recordEvent({
        id: `${transfer.id}-rollback`,
        type: 'transaction_rollback',
        timestamp,
        source: transfer.source,
        destination: transfer.destination,
        phase: 'ROLLBACK',
        status: 'ROLLED_BACK',
        quantity: transfer.quantity,
        message: `ROLLBACK aplicado en ${sourceName} por pérdida de conexión con ${destinationName}.`,
        transactionId: transfer.id,
      })
    },
    [clearActivityStatus, recordEvent, restoreActivityStatus],
  )

  const endTransfer = useCallback(
    (transferId: string, source: NodeId, destination: NodeId) => {
      setActiveTransfers((previous) =>
        previous.filter((transfer) => transfer.id !== transferId),
      )
      restoreActivityStatus(source)
      restoreActivityStatus(destination)
    },
    [restoreActivityStatus],
  )

  const startTransferVisual = useCallback(
    (
      id: string,
      source: NodeId,
      destination: NodeId,
      quantity: number | undefined,
      duration: number,
      phase: Phase = 'PREPARE',
    ) => {
      setActiveTransfers((previous) => {
        if (previous.some((transfer) => transfer.id === id)) return previous
        return [
          ...previous,
          {
            id,
            source,
            destination,
            quantity,
            startedAt: performance.now(),
            duration,
            phase,
            status: 'active',
          },
        ]
      })
      setActivityStatus(source, 'transfer')
      setActivityStatus(destination, 'transfer')
      schedule(() => endTransfer(id, source, destination), duration + 450)
    },
    [endTransfer, schedule, setActivityStatus],
  )

  /* ------------------------------------------------------------------ */
  /* Demo engine                                                         */
  /* ------------------------------------------------------------------ */

  const runDemoAutoEvent = useCallback(() => {
    if (MODE !== 'demo') return
    if (
      transactionRef.current.status === 'running' ||
      transactionRef.current.status === 'waiting'
    ) {
      return
    }

    const template =
      DEMO_AUTO_EVENTS[autoIndexRef.current % DEMO_AUTO_EVENTS.length]
    autoIndexRef.current += 1

    const statusOf = (nodeId: NodeId) =>
      nodesRef.current.find((node) => node.id === nodeId)?.status
    const sourceStatus = statusOf(template.source)
    const destinationStatus = template.destination
      ? statusOf(template.destination)
      : undefined
    const coordinatorStatus = statusOf(1)

    // Un nodo desconectado no participa en nuevas operaciones. Los demás
    // nodos siguen operando con autonomía local.
    if (sourceStatus === 'offline' || destinationStatus === 'offline') return
    if (sourceStatus === 'syncing' || destinationStatus === 'syncing') return
    if (
      template.type === 'inventory_transfer' &&
      (coordinatorStatus === 'offline' || coordinatorStatus === 'syncing')
    ) {
      return
    }

    const id = `demo-auto-${Date.now()}`
    const timestamp = new Date().toISOString()
    const destination = template.destination

    recordEvent({
      id: `${id}-start`,
      type: template.type,
      timestamp,
      source: template.source,
      destination,
      phase: template.phase,
      status: template.status,
      quantity: template.quantity,
      message: template.message,
    })

    if (template.type === 'inventory_transfer' && destination) {
      startTransferVisual(
        id,
        template.source,
        destination,
        template.quantity,
        template.duration,
      )
      schedule(() => {
        if (abortedTransferIdsRef.current.has(id)) return
        const sourceStatusNow = nodesRef.current.find((node) => node.id === template.source)?.status
        const destinationStatusNow = nodesRef.current.find(
          (node) => node.id === destination,
        )?.status
        if (sourceStatusNow === 'offline' || destinationStatusNow === 'offline') {
          const current = activeTransfersRef.current.find((item) => item.id === id)
          if (current) {
            abortTransfer(
              current,
              'el nodo participante quedó desconectado',
              sourceStatusNow === 'offline' ? template.source : destination,
            )
          }
          return
        }

        recordEvent({
          id: `${id}-commit`,
          type: 'inventory_transfer',
          timestamp: new Date().toISOString(),
          source: template.source,
          destination,
          phase: 'COMMIT',
          status: 'COMMITTED',
          quantity: template.quantity,
          message: 'Transferencia completada',
        })
        endTransfer(id, template.source, destination)
      }, template.duration)
      return
    }

    if (template.type === 'catalog_sync' && destination) {
      setActivityStatus(template.source, 'syncing')
      setActivityStatus(destination, 'syncing')
      schedule(() => {
        restoreActivityStatus(template.source)
        restoreActivityStatus(destination)
        updateNode(template.source, { lastSync: new Date().toISOString() })
        updateNode(destination, { lastSync: new Date().toISOString() })
      }, template.duration)
    }
  }, [
    abortTransfer,
    endTransfer,
    recordEvent,
    restoreActivityStatus,
    schedule,
    setActivityStatus,
    startTransferVisual,
    updateNode,
  ])

  const runDemoTransaction = useCallback(
    (
      source: NodeId,
      destination: NodeId,
      quantity: number,
    ): StartTransactionResult => {
      if (source === destination) {
        return { ok: false, error: 'El origen y el destino deben ser distintos.' }
      }
      if (!Number.isFinite(quantity) || quantity <= 0) {
        return { ok: false, error: 'La cantidad debe ser mayor que cero.' }
      }
      const current = transactionRef.current
      if (current.status === 'running' || current.status === 'waiting') {
        return { ok: false, error: 'Ya hay una transacción en curso.' }
      }

      const sourceNode = nodesRef.current.find((node) => node.id === source)
      const destinationNode = nodesRef.current.find((node) => node.id === destination)
      const coordinatorNode = nodesRef.current.find((node) => node.id === 1)
      if (!sourceNode || sourceNode.status === 'offline') {
        return { ok: false, error: 'El nodo origen está desconectado. No se puede iniciar.' }
      }
      if (!destinationNode || destinationNode.status === 'offline') {
        return { ok: false, error: 'El nodo destino está desconectado. No se puede iniciar.' }
      }
      if (!coordinatorNode || coordinatorNode.status === 'offline') {
        return { ok: false, error: 'El coordinador N1 está desconectado. No se puede iniciar.' }
      }

      const id = `demo-tx-${Date.now()}`
      const transferId = `${id}-flow`
      const startedAt = new Date().toISOString()
      const availableStock = demoInventoryRef.current[source]

      setTx(() => ({
        id,
        source,
        destination,
        quantity,
        status: 'running',
        phase: 'request',
        phases: advancePhases(createTxPhases(), 'request', 'active'),
        coordinator: 1,
        startedAt,
        completedAt: null,
        message: 'Solicitud enviada al coordinador N1.',
        mode: 'demo',
      }))

      recordEvent({
        id: `${id}-request`,
        type: 'transaction_start',
        timestamp: startedAt,
        source,
        destination,
        phase: 'REQUEST',
        status: 'ACTIVE',
        quantity,
        message: 'Inicio de transacción 2PC',
        transactionId: id,
      })

      setActivityStatus(source, 'syncing')
      setActivityStatus(destination, 'syncing')

      const abortTx = (reason: string, at: TxPhaseId = 'ready') => {
        if (transactionRef.current.id !== id) return
        setTx((previous) => ({
          ...previous,
          status: 'aborted',
          phase: at,
          phases: failPhases(previous.phases, at),
          completedAt: new Date().toISOString(),
          message: `${reason} ROLLBACK aplicado.`,
        }))
        recordEvent({
          id: `${id}-abort`,
          type: 'inventory_transfer',
          timestamp: new Date().toISOString(),
          source,
          destination,
          phase: 'ABORT',
          status: 'ABORTED',
          quantity,
          message: `ABORT · ${reason.replace(/^ABORT:\s*/i, '')}`,
          transactionId: id,
        })
        recordEvent({
          id: `${id}-rollback`,
          type: 'transaction_rollback',
          timestamp: new Date().toISOString(),
          source,
          destination,
          phase: 'ROLLBACK',
          status: 'ROLLED_BACK',
          quantity,
          message: `ROLLBACK aplicado en ${getNodeDefinition(source).shortName}.`,
          transactionId: id,
        })
        abortedTransferIdsRef.current.add(transferId)
        endTransfer(transferId, source, destination)
      }

      const ensureParticipants = (at: TxPhaseId) => {
        const sourceStatus = nodesRef.current.find((node) => node.id === source)?.status
        const destinationStatus = nodesRef.current.find(
          (node) => node.id === destination,
        )?.status
        const coordinatorStatus = nodesRef.current.find((node) => node.id === 1)?.status
        if (coordinatorStatus === 'offline') {
          abortTx('ABORT: el coordinador N1 perdió conexión.', at)
          return false
        }
        if (sourceStatus === 'offline') {
          abortTx(`ABORT: ${getNodeDefinition(source).shortName} perdió conexión.`, at)
          return false
        }
        if (destinationStatus === 'offline') {
          abortTx(`ABORT: ${getNodeDefinition(destination).shortName} perdió conexión.`, at)
          return false
        }
        return true
      }

      schedule(() => {
        if (transactionRef.current.id !== id || transactionRef.current.status === 'aborted') return
        if (!ensureParticipants('prepare')) return
        setTx((previous) => ({
          ...previous,
          phase: 'prepare',
          phases: advancePhases(previous.phases, 'prepare', 'active'),
          message: 'PREPARE enviado a los participantes.',
        }))
        recordEvent({
          id: `${id}-prepare`,
          type: 'inventory_transfer',
          timestamp: new Date().toISOString(),
          source,
          destination,
          phase: 'PREPARE',
          status: 'READY',
          quantity,
          message: 'PREPARE · validando disponibilidad',
          transactionId: id,
        })
        startTransferVisual(
          transferId,
          source,
          destination,
          quantity,
          3200,
          'PREPARE',
        )
      }, 700)

      schedule(() => {
        if (transactionRef.current.id !== id || transactionRef.current.status === 'aborted') return
        if (!ensureParticipants('validate')) return
        setTx((previous) => ({
          ...previous,
          phase: 'validate',
          phases: advancePhases(previous.phases, 'validate', 'active'),
          message: 'Validando stock y bloqueos...',
        }))
        recordEvent({
          id: `${id}-validate`,
          type: 'inventory_transfer',
          timestamp: new Date().toISOString(),
          source,
          destination,
          phase: 'VALIDATE',
          status: 'OK',
          quantity,
          message: 'Validación de disponibilidad',
          transactionId: id,
        })
      }, 1600)

      schedule(() => {
        if (transactionRef.current.id !== id || transactionRef.current.status === 'aborted') return
        if (!ensureParticipants('ready')) return
        if (availableStock < quantity) {
          abortTx('ABORT por stock insuficiente.', 'ready')
          return
        }

        setTx((previous) => ({
          ...previous,
          phase: 'ready',
          phases: advancePhases(previous.phases, 'ready', 'done'),
          message: 'READY en todos los participantes.',
        }))
        recordEvent({
          id: `${id}-ready`,
          type: 'inventory_transfer',
          timestamp: new Date().toISOString(),
          source,
          destination,
          phase: 'READY',
          status: 'READY',
          quantity,
          message: 'READY · participantes preparados',
          transactionId: id,
        })
      }, 2500)

      schedule(() => {
        if (transactionRef.current.id !== id || transactionRef.current.status === 'aborted') return
        if (!ensureParticipants('commit')) return

        demoInventoryRef.current[source] -= quantity
        demoInventoryRef.current[destination] += quantity

        setNodes((previous) =>
          previous.map((node) => {
            if (node.id === source) {
              return {
                ...node,
                records:
                  node.records !== null ? node.records - quantity : null,
                operations:
                  node.operations !== null ? node.operations + 1 : null,
                lastSync: new Date().toISOString(),
              }
            }
            if (node.id === destination) {
              return {
                ...node,
                records:
                  node.records !== null ? node.records + quantity : null,
                operations:
                  node.operations !== null ? node.operations + 1 : null,
                lastSync: new Date().toISOString(),
              }
            }
            return node
          }),
        )

        setTx((previous) => ({
          ...previous,
          phase: 'commit',
          phases: advancePhases(previous.phases, 'commit', 'active'),
          message: 'COMMIT enviado. Confirmando transacción...',
        }))
        recordEvent({
          id: `${id}-commit`,
          type: 'inventory_transfer',
          timestamp: new Date().toISOString(),
          source,
          destination,
          phase: 'COMMIT',
          status: 'COMMITTING',
          quantity,
          message: 'COMMIT · confirmación atómica',
          transactionId: id,
        })
      }, 3400)

      schedule(() => {
        if (transactionRef.current.id !== id || transactionRef.current.status === 'aborted') return
        if (abortedTransferIdsRef.current.has(transferId)) return
        setTx((previous) => ({
          ...previous,
          status: 'committed',
          phase: 'done',
          phases: advancePhases(previous.phases, 'done', 'done'),
          completedAt: new Date().toISOString(),
          message: 'COMMIT confirmado. Transacción finalizada.',
        }))
        recordEvent({
          id: `${id}-done`,
          type: 'transaction_commit',
          timestamp: new Date().toISOString(),
          source,
          destination,
          phase: 'DONE',
          status: 'COMMITTED',
          quantity,
          message: 'COMMIT confirmado',
          transactionId: id,
        })
        endTransfer(transferId, source, destination)
      }, 4300)

      return { ok: true }
    },
    [endTransfer, recordEvent, schedule, setActivityStatus, setTx],
  )

  const startTransaction = useCallback(
    (
      source: NodeId,
      destination: NodeId,
      quantity: number,
    ): StartTransactionResult => {
      if (MODE === 'demo') return runDemoTransaction(source, destination, quantity)

      const current = transactionRef.current
      if (current.status === 'running' || current.status === 'waiting') {
        return { ok: false, error: 'Ya hay una transacción en curso.' }
      }
      if (source === destination) {
        return { ok: false, error: 'El origen y el destino deben ser distintos.' }
      }
      if (!Number.isFinite(quantity) || quantity <= 0) {
        return { ok: false, error: 'La cantidad debe ser mayor que cero.' }
      }

      const sent =
        clientRef.current?.send({
          action: 'start_transfer',
          source_node: source,
          destination_node: destination,
          quantity,
          timestamp: new Date().toISOString(),
        }) ?? false

      if (!sent) {
        return {
          ok: false,
          error: 'El backend no está conectado. No se envió la transacción.',
        }
      }

      const id = `live-tx-${Date.now()}`
      setTx(() => ({
        id,
        source,
        destination,
        quantity,
        status: 'waiting',
        phase: 'request',
        phases: advancePhases(createTxPhases(), 'request', 'active'),
        coordinator: 1,
        startedAt: new Date().toISOString(),
        completedAt: null,
        message: 'Comando enviado. Esperando fases del backend...',
        mode: 'live',
      }))
      return { ok: true }
    },
    [runDemoTransaction, setTx],
  )

  const setDemoNodeStatus = useCallback(
    (id: NodeId, status: 'online' | 'offline') => {
      if (MODE !== 'demo') return

      if (status === 'offline') {
        // Cancelar cualquier operación en curso con este nodo: autonomy local.
        clearActivityStatus(id)
        const affected = activeTransfersRef.current.filter(
          (transfer) => transfer.source === id || transfer.destination === id,
        )
        for (const transfer of affected) {
          abortTransfer(
            transfer,
            'el nodo participante se desconectó',
            id,
          )
        }
        updateNode(id, { status: 'offline' })
      } else {
        updateNode(id, { status: 'online', lastSync: new Date().toISOString() })
      }

      recordEvent({
        id: `demo-status-${id}-${Date.now()}`,
        type: status === 'offline' ? 'node_disconnect' : 'node_reconnect',
        timestamp: new Date().toISOString(),
        source: id,
        destination: null,
        status: status === 'offline' ? 'OFFLINE' : 'ONLINE',
        message:
          status === 'offline'
            ? 'Desconexión de nodo (DEMO) · transferencias activas abortadas'
            : 'Reconexión de nodo (DEMO)',
      })
    },
    [abortTransfer, clearActivityStatus, recordEvent, updateNode],
  )

  const syncDemoNode = useCallback(
    (id: NodeId) => {
      if (MODE !== 'demo') return
      const current = nodesRef.current.find((node) => node.id === id)
      if (!current) return
      if (current.status === 'syncing' || current.status === 'transfer') return

      const wasOffline = current.status === 'offline'
      clearActivityStatus(id)
      updateNode(id, { status: 'syncing' })

      recordEvent({
        id: `demo-sync-${id}-${Date.now()}`,
        type: 'catalog_sync',
        timestamp: new Date().toISOString(),
        source: id,
        destination: 1,
        status: 'SYNCING',
        message: wasOffline
          ? 'Intentando resincronizar nodo desconectado (DEMO)'
          : 'Sincronización de catálogo con N1 (DEMO)',
      })

      schedule(() => {
        const latest = nodesRef.current.find((node) => node.id === id)
        if (latest && latest.status !== 'syncing') return
        const syncedAt = new Date().toISOString()
        updateNode(id, { status: 'online', lastSync: syncedAt })
        recordEvent({
          id: `demo-sync-done-${id}-${Date.now()}`,
          type: wasOffline ? 'node_reconnect' : 'catalog_sync',
          timestamp: syncedAt,
          source: id,
          destination: wasOffline ? null : 1,
          status: 'OK',
          message: wasOffline
            ? 'Nodo resincronizado y reconectado (DEMO)'
            : 'Catálogo sincronizado con N1 (DEMO)',
        })
      }, 1800)
    },
    [clearActivityStatus, recordEvent, schedule, updateNode],
  )

  /* ------------------------------------------------------------------ */
  /* Live backend ingestion                                              */
  /* ------------------------------------------------------------------ */

  const ingestEvent = useCallback(
    (event: NetworkEvent) => {
      const timestamp = event.timestamp ?? new Date().toISOString()

      if (event.event === 'snapshot') {
        if (event.nodes) {
          setNodes((previous) =>
            previous.map((node) => {
              const snapshot = event.nodes?.find(
                (item) => item.node_id === node.id,
              )
              if (!snapshot) return node
              return {
                ...node,
                status: snapshot.status ?? node.status,
                lastSync: snapshot.last_sync ?? node.lastSync,
                records: snapshot.records ?? node.records,
                operations: snapshot.operations ?? node.operations,
                latencyMs: snapshot.latency_ms ?? node.latencyMs,
                dbPreview:
                  snapshot.db_preview !== undefined
                    ? (snapshot.db_preview ?? null)
                    : node.dbPreview,
              }
            }),
          )
        }
        if (event.stats) {
          setStatsPayload(event.stats)
          if (event.stats.operations !== undefined) {
            setOperations(event.stats.operations)
          }
        }
        return
      }

      if (event.event === 'node_status') {
        if (event.node_id) {
          updateNode(event.node_id, {
            ...(isNodeStatus(event.status) ? { status: event.status } : {}),
            ...(event.phase === 'DONE' ? { lastSync: timestamp } : {}),
          })
        }
        return
      }

      if (event.event === 'node_disconnect' || event.event === 'node_reconnect') {
        const id = event.source_node ?? event.node_id
        if (id) {
          updateNode(id, {
            status: event.event === 'node_disconnect' ? 'offline' : 'online',
            ...(event.event === 'node_reconnect'
              ? { lastSync: timestamp }
              : {}),
          })
        }
      }

      recordEvent({
        id:
          event.event_id ??
          `${event.event}-${event.source_node ?? 0}-${Date.now()}`,
        type: event.event,
        timestamp,
        source: event.source_node ?? null,
        destination: event.destination_node ?? null,
        phase: event.phase,
        status: event.status ?? 'INFO',
        quantity: event.quantity,
        message: event.message,
        transactionId: event.transaction_id,
      })

      const source = event.source_node
      const destination = event.destination_node
      const isTransferEvent =
        event.event === 'inventory_transfer' ||
        event.event === 'transaction_start'
      const isTerminal =
        event.event === 'transaction_commit' ||
        event.event === 'transaction_rollback' ||
        event.phase === 'COMMIT' ||
        event.phase === 'ROLLBACK' ||
        event.phase === 'DONE' ||
        event.phase === 'ABORT' ||
        isFailureStatus(event.status)

      if (source && destination && isTransferEvent && !isTerminal) {
        const transferId =
          event.transaction_id ?? `live-${source}-${destination}`
        startTransferVisual(
          transferId,
          source,
          destination,
          event.quantity,
          3200,
          event.phase ?? 'PREPARE',
        )
      }

      if (source && destination && isTerminal) {
        const transferId =
          event.transaction_id ?? `live-${source}-${destination}`
        endTransfer(transferId, source, destination)
      }

      /* 2PC transaction projection */
      const canAdoptTxId = (current: TransactionState) =>
        !!event.transaction_id &&
        (current.id === event.transaction_id ||
          current.id?.startsWith('live-tx-') ||
          !current.id)

      if (event.event === 'transaction_start') {
        const current = transactionRef.current
        if (current.status !== 'running' && current.status !== 'waiting') {
          setTx(() => ({
            id: event.transaction_id ?? `live-tx-${Date.now()}`,
            source: event.source_node ?? current.source,
            destination: event.destination_node ?? current.destination,
            quantity: event.quantity ?? current.quantity,
            status: 'running',
            phase: 'request',
            phases: advancePhases(createTxPhases(), 'request', 'active'),
            coordinator: 1,
            startedAt: timestamp,
            completedAt: null,
            message: event.message ?? 'Transacción iniciada por el backend.',
            mode: 'live',
          }))
        } else if (canAdoptTxId(current)) {
          setTx((previous) => ({
            ...previous,
            id: event.transaction_id ?? previous.id,
            source: event.source_node ?? previous.source,
            destination: event.destination_node ?? previous.destination,
            quantity: event.quantity ?? previous.quantity,
            status: 'running',
            phase: 'request',
            phases: advancePhases(previous.phases, 'request', 'active'),
            message: event.message ?? previous.message,
          }))
        }
        return
      }

      if (event.event === 'transaction_commit' || event.event === 'transaction_rollback') {
        const current = transactionRef.current
        if (!current.id) return
        if (event.transaction_id && !canAdoptTxId(current)) return
        if (event.transaction_id && event.transaction_id !== current.id && !current.id.startsWith('live-tx-')) return
        const failed = event.event === 'transaction_rollback'
        setTx((previous) => ({
          ...previous,
          id: event.transaction_id ?? previous.id,
          status: failed ? 'aborted' : 'committed',
          phase: 'done',
          phases: failed
            ? failPhases(previous.phases, 'commit')
            : advancePhases(previous.phases, 'done', 'done'),
          completedAt: timestamp,
          message:
            event.message ??
            (failed
              ? 'ROLLBACK confirmado por el backend.'
              : 'COMMIT confirmado por el backend.'),
        }))
        return
      }

      if (event.phase) {
        const current = transactionRef.current
        if (!current.id) return
        if (event.transaction_id && !canAdoptTxId(current)) return
        if (event.transaction_id && event.transaction_id !== current.id && !current.id.startsWith('live-tx-')) return
        if (current.status === 'committed' || current.status === 'aborted') return

        const target = PHASE_TO_TX[event.phase]
        if (!target) return

        const failed = event.phase === 'ABORT' || event.phase === 'ROLLBACK'
        const completed = isCompletionStatus(event.status)
        const phaseState: TxPhaseState = failed
          ? 'failed'
          : completed
            ? 'done'
            : 'active'

        setTx((previous) => ({
          ...previous,
          id: event.transaction_id ?? previous.id,
          status: failed ? 'aborted' : 'running',
          phase: target,
          phases: failed
            ? failPhases(previous.phases, target)
            : advancePhases(previous.phases, target, phaseState),
          completedAt: failed ? timestamp : previous.completedAt,
          message:
            event.message ??
            `${event.phase} · ${event.status ?? 'en proceso'}`,
        }))
      }
    },
    [
      endTransfer,
      recordEvent,
      setTx,
      startTransferVisual,
      updateNode,
    ],
  )

  /* ------------------------------------------------------------------ */
  /* Effects                                                             */
  /* ------------------------------------------------------------------ */

  useEffect(() => {
    if (MODE !== 'demo') return
    const interval = window.setInterval(runDemoAutoEvent, 11_000)
    return () => window.clearInterval(interval)
  }, [runDemoAutoEvent])

  useEffect(() => {
    if (MODE !== 'live') return

    const client = new NetworkEventClient({
      url: WS_URL,
      onEvent: ingestEvent,
      onState: (state) => {
        setConnection(state)
        if (state === 'open') setSocketError(null)
      },
      onError: setSocketError,
    })
    clientRef.current = client
    client.connect()

    return () => {
      client.disconnect()
      clientRef.current = null
    }
  }, [ingestEvent])

  useEffect(() => {
    return () => {
      for (const timer of timeoutsRef.current) window.clearTimeout(timer)
      timeoutsRef.current = []
    }
  }, [])

  const stats = useMemo<NetworkStats>(() => {
    const hasKnownNodes = nodes.some((node) => node.status !== 'unknown')
    const available = hasKnownNodes
      ? nodes.filter(
          (node) =>
            node.status === 'online' ||
            node.status === 'syncing' ||
            node.status === 'transfer',
        ).length
      : null
    const disconnected = hasKnownNodes
      ? nodes.filter((node) => node.status === 'offline').length
      : null

    return {
      totalNodes: statsPayload?.total_nodes ?? nodes.length,
      availableNodes: statsPayload?.available_nodes ?? available,
      disconnectedNodes: statsPayload?.disconnected_nodes ?? disconnected,
      activeTransfers:
        activeTransfers.length > 0
          ? activeTransfers.length
          : (statsPayload?.active_transfers ?? 0),
      operations: operations ?? statsPayload?.operations ?? null,
    }
  }, [activeTransfers.length, nodes, operations, statsPayload])

  const statusCounts = useMemo<Record<NodeStatus, number>>(() => {
    const counts: Record<NodeStatus, number> = {
      online: 0,
      syncing: 0,
      offline: 0,
      transfer: 0,
      unknown: 0,
    }
    for (const node of nodes) counts[node.status] += 1
    return counts
  }, [nodes])

  const activeConnectionKeys = useMemo(
    () =>
      new Set(
        activeTransfers.map((transfer) =>
          connectionKey(transfer.source, transfer.destination),
        ),
      ),
    [activeTransfers],
  )

  return {
    mode: MODE,
    connection,
    socketError,
    nodes,
    events,
    activeTransfers,
    activeConnectionKeys,
    stats,
    statusCounts,
    transaction,
    startTransaction,
    setDemoNodeStatus,
    syncDemoNode,
  }
}
