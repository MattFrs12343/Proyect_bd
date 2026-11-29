import type {
  NodeDefinition,
  NodeId,
  NodeStatus,
  TxPhase,
} from '../types/network'

export const MAP_ASPECT = 752 / 768

export const NODE_IDS: NodeId[] = [1, 2, 3, 4, 5, 6]

export const NODES: NodeDefinition[] = [
  {
    id: 1,
    name: 'La Paz',
    shortName: 'La Paz',
    department: 'La Paz',
    coverage: 'La Paz · Administración nacional',
    role: 'Coordinador central',
    description:
      'Administración central, consolidación, auditorías y facturación central. Actúa como coordinador de las transacciones distribuidas.',
    position: { x: 78 / 752, y: 365 / 768 },
    accent: '#4f8fd6',
    labelPlacement: 'right',
  },
  {
    id: 2,
    name: 'Santa Cruz',
    shortName: 'Santa Cruz',
    department: 'Santa Cruz',
    coverage: 'Santa Cruz · Alto volumen',
    role: 'Agroindustria y retail',
    description:
      'Agroindustria, retail, ventas e inventarios de alto volumen. Concentra el mayor movimiento de inventario del país.',
    position: { x: 535 / 752, y: 500 / 768 },
    accent: '#63a85a',
    labelPlacement: 'right',
  },
  {
    id: 3,
    name: 'Cochabamba',
    shortName: 'Cochabamba',
    department: 'Cochabamba',
    coverage: 'Cochabamba · Eje logístico',
    role: 'Centro de distribución',
    description:
      'Centro de distribución y transferencias interdepartamentales. Articula el tráfico entre el occidente y el oriente.',
    position: { x: 290 / 752, y: 448 / 768 },
    accent: '#f0932b',
    labelPlacement: 'left',
  },
  {
    id: 4,
    name: 'Tarija',
    shortName: 'Tarija',
    department: 'Tarija',
    coverage: 'Tarija y Chuquisaca',
    role: 'Nodo regional sur',
    description:
      'Cobertura de Tarija y Chuquisaca. Gestiona inventario regional, ventas y sincronización con el nodo central.',
    position: { x: 430 / 752, y: 675 / 768 },
    accent: '#2f8b91',
    labelPlacement: 'right',
  },
  {
    id: 5,
    name: 'Oruro',
    shortName: 'Oruro',
    department: 'Oruro',
    coverage: 'Oruro y Potosí',
    role: 'Nodo regional altiplano',
    description:
      'Cobertura de Oruro y Potosí. Atiende operaciones mineras, abastecimiento regional y réplicas de consulta.',
    position: { x: 112 / 752, y: 515 / 768 },
    accent: '#dfa92f',
    labelPlacement: 'left',
  },
  {
    id: 6,
    name: 'Beni',
    shortName: 'Beni',
    department: 'Beni',
    coverage: 'Beni y Pando',
    role: 'Nodo regional amazonía',
    description:
      'Cobertura de Beni y Pando. Coordina inventario de la amazonía y transferencias desde los nodos de alto volumen.',
    position: { x: 360 / 752, y: 305 / 768 },
    accent: '#3fa79c',
    labelPlacement: 'right',
  },
]

export const NODE_STATUS_META: Record<
  NodeStatus,
  { label: string; color: string; description: string }
> = {
  online: {
    label: 'Conectado',
    color: '#34d399',
    description: 'Nodo disponible y operativo.',
  },
  syncing: {
    label: 'Sincronizando',
    color: '#fbbf24',
    description: 'Nodo procesando o replicando datos.',
  },
  transfer: {
    label: 'Transfiriendo',
    color: '#60a5fa',
    description: 'Nodo participando en una transferencia.',
  },
  offline: {
    label: 'Desconectado',
    color: '#f87171',
    description: 'Nodo sin conexión o con error.',
  },
  unknown: {
    label: 'Sin datos',
    color: '#64748b',
    description: 'El backend aún no ha reportado este nodo.',
  },
}

export const LEGEND_STATUSES: NodeStatus[] = [
  'online',
  'syncing',
  'transfer',
  'offline',
]

export interface ConnectionDefinition {
  source: NodeId
  destination: NodeId
  bend: number
}

export const CONNECTIONS: ConnectionDefinition[] = [
  { source: 1, destination: 2, bend: 0.16 },
  { source: 1, destination: 3, bend: 0.13 },
  { source: 1, destination: 5, bend: 0.12 },
  { source: 1, destination: 6, bend: -0.15 },
  { source: 2, destination: 3, bend: -0.16 },
  { source: 2, destination: 6, bend: 0.12 },
  { source: 3, destination: 4, bend: 0.14 },
  { source: 3, destination: 5, bend: -0.14 },
]

export function getNodeDefinition(id: NodeId): NodeDefinition {
  const node = NODES.find((item) => item.id === id)
  if (!node) throw new Error(`Nodo desconocido: ${id}`)
  return node
}

export function getNodeStatusMeta(status: NodeStatus) {
  return NODE_STATUS_META[status]
}

export function getNodeWorldPosition(
  id: NodeId,
  mapWidth: number,
  mapHeight: number,
): [number, number] {
  const { position } = getNodeDefinition(id)
  return [(position.x - 0.5) * mapWidth, (0.5 - position.y) * mapHeight]
}

export function connectionKey(a: NodeId, b: NodeId): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`
}

export const TX_PHASES: TxPhase[] = [
  {
    id: 'request',
    label: 'Solicitud',
    detail: 'El nodo origen inicia la transferencia.',
    state: 'pending',
  },
  {
    id: 'prepare',
    label: 'PREPARE',
    detail: 'El coordinador consulta a los participantes.',
    state: 'pending',
  },
  {
    id: 'validate',
    label: 'Validación',
    detail: 'Se verifica disponibilidad y bloqueos.',
    state: 'pending',
  },
  {
    id: 'ready',
    label: 'READY / ABORT',
    detail: 'Todos listos, o abortar la operación.',
    state: 'pending',
  },
  {
    id: 'commit',
    label: 'COMMIT / ROLLBACK',
    detail: 'Confirmación atómica o reversión.',
    state: 'pending',
  },
  {
    id: 'done',
    label: 'Finalización',
    detail: 'Se liberan recursos y se notifica.',
    state: 'pending',
  },
]

export function createTxPhases(): TxPhase[] {
  return TX_PHASES.map((phase) => ({ ...phase }))
}
