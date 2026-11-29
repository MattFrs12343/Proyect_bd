import type { EventType } from '../types/network'

export type Tone = 'green' | 'amber' | 'red' | 'blue' | 'teal' | 'violet' | 'slate'

export const EVENT_META: Record<
  EventType,
  { label: string; short: string; tone: Tone }
> = {
  snapshot: { label: 'Snapshot de red', short: 'Snapshot', tone: 'slate' },
  node_status: { label: 'Estado de nodo', short: 'Estado', tone: 'slate' },
  node_disconnect: {
    label: 'Desconexión de nodo',
    short: 'Desconexión',
    tone: 'red',
  },
  node_reconnect: {
    label: 'Reconexión de nodo',
    short: 'Reconexión',
    tone: 'green',
  },
  inventory_transfer: {
    label: 'Transferencia de inventario',
    short: 'Transferencia',
    tone: 'blue',
  },
  catalog_sync: {
    label: 'Sincronización de catálogo',
    short: 'Catálogo',
    tone: 'teal',
  },
  distributed_query: {
    label: 'Consulta distribuida',
    short: 'Consulta',
    tone: 'violet',
  },
  transaction_start: {
    label: 'Inicio de transacción',
    short: 'Inicio 2PC',
    tone: 'amber',
  },
  transaction_commit: {
    label: 'Confirmación de transacción',
    short: 'Commit',
    tone: 'green',
  },
  transaction_rollback: {
    label: 'Rollback de transacción',
    short: 'Rollback',
    tone: 'red',
  },
}

export function getStatusTone(status: string): Tone {
  const normalized = status.toUpperCase()
  if (
    normalized.includes('ABORT') ||
    normalized.includes('ROLLBACK') ||
    normalized.includes('FAIL') ||
    normalized.includes('OFFLINE') ||
    normalized.includes('ERROR')
  ) {
    return 'red'
  }
  if (normalized.includes('COMMITTING')) return 'amber'
  if (
    normalized.includes('COMMIT') ||
    normalized.includes('READY') ||
    normalized.includes('DONE') ||
    normalized === 'OK' ||
    normalized === 'ONLINE' ||
    normalized === 'SUCCESS'
  ) {
    return 'green'
  }
  if (
    normalized.includes('PREPARE') ||
    normalized.includes('VALIDATE') ||
    normalized.includes('PENDING') ||
    normalized.includes('SYNC') ||
    normalized.includes('ACTIVE')
  ) {
    return 'amber'
  }
  return 'slate'
}

const STATUS_LABELS: Record<string, string> = {
  READY: 'READY',
  COMMITTED: 'COMMIT',
  COMMITTING: 'COMMIT…',
  ROLLED_BACK: 'ROLLBACK',
  ABORTED: 'ABORT',
  ACTIVE: 'ACTIVO',
  PENDING: 'PENDIENTE',
  ONLINE: 'ONLINE',
  OFFLINE: 'OFFLINE',
  SYNCING: 'SYNC',
  OK: 'OK',
  INFO: 'INFO',
}

export function getStatusLabel(status: string): string {
  return STATUS_LABELS[status.toUpperCase()] ?? status.toUpperCase()
}
