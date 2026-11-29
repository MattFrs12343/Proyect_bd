import type {
  ActivityEvent,
  EventType,
  NetworkNode,
  NodeId,
  Phase,
} from '../types/network'
import { NODES } from './nodes'

export const DEMO_INVENTORY: Record<NodeId, number> = {
  1: 96,
  2: 180,
  3: 140,
  4: 64,
  5: 52,
  6: 38,
}

export const DEMO_TOTAL_OPERATIONS = 3484

const now = Date.now()

function minutesAgo(minutes: number): string {
  return new Date(now - minutes * 60_000).toISOString()
}

export function createDemoNodes(): NetworkNode[] {
  const runtime: Record<
    NodeId,
    Pick<NetworkNode, 'status' | 'records' | 'operations' | 'latencyMs' | 'lastSync'>
  > = {
    1: {
      status: 'online',
      records: 12_840,
      operations: 428,
      latencyMs: 42,
      lastSync: minutesAgo(2),
    },
    2: {
      status: 'online',
      records: 48_210,
      operations: 1_640,
      latencyMs: 58,
      lastSync: minutesAgo(1),
    },
    3: {
      status: 'online',
      records: 23_180,
      operations: 812,
      latencyMs: 46,
      lastSync: minutesAgo(3),
    },
    4: {
      status: 'online',
      records: 9_640,
      operations: 264,
      latencyMs: 61,
      lastSync: minutesAgo(5),
    },
    5: {
      status: 'online',
      records: 7_820,
      operations: 198,
      latencyMs: 74,
      lastSync: minutesAgo(4),
    },
    6: {
      status: 'online',
      records: 5_410,
      operations: 142,
      latencyMs: 83,
      lastSync: minutesAgo(7),
    },
  }

  const deptos: Record<NodeId, Array<{ departamento_id: string; ventas: number; detalles: number }>> = {
    1: [{ departamento_id: 'LP', ventas: 9000, detalles: 9000 }],
    2: [{ departamento_id: 'SC', ventas: 18000, detalles: 18000 }],
    3: [{ departamento_id: 'CB', ventas: 9000, detalles: 9000 }],
    4: [{ departamento_id: 'TJ', ventas: 3000, detalles: 3000 }, { departamento_id: 'CH', ventas: 3000, detalles: 3000 }],
    5: [{ departamento_id: 'OR', ventas: 2500, detalles: 2500 }, { departamento_id: 'PO', ventas: 2500, detalles: 2500 }],
    6: [{ departamento_id: 'BE', ventas: 1500, detalles: 1500 }, { departamento_id: 'PA', ventas: 1500, detalles: 1500 }],
  }
  return NODES.map((node) => ({
    ...node,
    ...runtime[node.id],
    dbPreview: {
      ventas_total: deptos[node.id].reduce((a, r) => a + r.ventas, 0),
      detalle_venta_total: deptos[node.id].reduce((a, r) => a + r.detalles, 0),
      ventas_por_departamento: deptos[node.id].map(({ departamento_id, ventas }) => ({ departamento_id, ventas })),
      detalle_por_departamento: deptos[node.id].map(({ departamento_id, detalles }) => ({ departamento_id, detalles })),
      ultimas_ventas: [{ id_venta: 1, departamento_id: deptos[node.id][0].departamento_id, total_bs: 120.5, fecha_hora: 'DEMO' }],
      inventario_top: [{ id_producto: 1, stock_actual: 80, stock_minimo: 10 }],
      catalogo_total: 500,
      clientes_publicos: 1000,
      clientes_financiero: node.id === 1 ? 1200 : null,
      stock_total: 5000,
      actualizado_en: 'DEMO',
      error: null,
    },
  }))
}

export const DEMO_SEED_EVENTS: ActivityEvent[] = [
  {
    id: 'demo-seed-1',
    type: 'inventory_transfer',
    timestamp: minutesAgo(2),
    source: 2,
    destination: 6,
    phase: 'READY',
    status: 'READY',
    quantity: 24,
    message: 'Transferencia de inventario',
  },
  {
    id: 'demo-seed-2',
    type: 'catalog_sync',
    timestamp: minutesAgo(4),
    source: 1,
    destination: 2,
    status: 'OK',
    message: 'Sincronización de catálogo',
  },
  {
    id: 'demo-seed-3',
    type: 'distributed_query',
    timestamp: minutesAgo(6),
    source: 3,
    destination: 4,
    status: 'OK',
    message: 'Consulta distribuida',
  },
  {
    id: 'demo-seed-4',
    type: 'node_reconnect',
    timestamp: minutesAgo(9),
    source: 6,
    destination: null,
    status: 'ONLINE',
    message: 'Reconexión de nodo',
  },
]

export interface DemoAutoEvent {
  type: EventType
  source: NodeId
  destination: NodeId | null
  quantity?: number
  phase?: Phase
  status: string
  message: string
  duration: number
}

export const DEMO_AUTO_EVENTS: DemoAutoEvent[] = [
  {
    type: 'inventory_transfer',
    source: 2,
    destination: 6,
    quantity: 18,
    phase: 'PREPARE',
    status: 'READY',
    message: 'Transferencia de inventario',
    duration: 2800,
  },
  {
    type: 'catalog_sync',
    source: 1,
    destination: 2,
    status: 'OK',
    message: 'Sincronización de catálogo',
    duration: 1600,
  },
  {
    type: 'distributed_query',
    source: 3,
    destination: 4,
    status: 'OK',
    message: 'Consulta distribuida',
    duration: 900,
  },
  {
    type: 'inventory_transfer',
    source: 1,
    destination: 5,
    quantity: 12,
    phase: 'PREPARE',
    status: 'READY',
    message: 'Transferencia de inventario',
    duration: 2500,
  },
  {
    type: 'inventory_transfer',
    source: 3,
    destination: 6,
    quantity: 9,
    phase: 'PREPARE',
    status: 'READY',
    message: 'Transferencia de inventario',
    duration: 2300,
  },
  {
    type: 'catalog_sync',
    source: 2,
    destination: 3,
    status: 'OK',
    message: 'Sincronización de catálogo',
    duration: 1400,
  },
]
