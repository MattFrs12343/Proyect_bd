import http from 'node:http'
import { WebSocketServer } from 'ws'
import pg from 'pg'

const { Pool } = pg

const PORT = Number(process.env.PORT || 8080)
const NODES = [
  { id: 1, name: 'La Paz', host: 'db_n1', db: 'n1_lp', depts: ['LP'], role: 'coordinador' },
  { id: 2, name: 'Santa Cruz', host: 'db_n2', db: 'n2_sc', depts: ['SC'], role: 'alto volumen' },
  { id: 3, name: 'Cochabamba', host: 'db_n3', db: 'n3_cb', depts: ['CB'], role: 'hub' },
  { id: 4, name: 'Tarija', host: 'db_n4', db: 'n4_tj', depts: ['TJ', 'CH'], role: 'sur' },
  { id: 5, name: 'Oruro', host: 'db_n5', db: 'n5_or', depts: ['OR', 'PO'], role: 'occidente' },
  { id: 6, name: 'Beni', host: 'db_n6', db: 'n6_be', depts: ['BE', 'PA'], role: 'oriente' },
]

const pools = new Map()
for (const node of NODES) {
  pools.set(
    node.id,
    new Pool({
      host: node.host,
      port: 5432,
      user: process.env.POSTGRES_USER || 'bolivia',
      password: process.env.POSTGRES_PASSWORD || 'bolivia',
      database: node.db,
      connectionTimeoutMillis: 2500,
      idleTimeoutMillis: 10000,
      max: 4,
    }),
  )
}

const clients = new Set()
let operations = 0
let lastStatuses = new Map()
let activeTransfers = 0

const now = () => new Date().toISOString()
const txId = (prefix = 'tx') => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`

function send(ws, payload) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(payload))
}
function broadcast(payload) {
  const data = JSON.stringify(payload)
  for (const ws of clients) if (ws.readyState === ws.OPEN) ws.send(data)
}

async function queryNode(nodeId, text, params) {
  const pool = pools.get(nodeId)
  return pool.query(text, params)
}

async function safeQuery(nodeId, text, params = []) {
  try {
    return await queryNode(nodeId, text, params)
  } catch {
    return { rows: [] }
  }
}

async function probeNode(node) {
  const started = Date.now()
  try {
    const [ventas, inventario, ops, lastSyncRes, ventasPorDepto, detalleTotal, detallePorDepto, ultimasVentas, inventarioTop, catalogo, clientesPub, clientesFin] =
      await Promise.all([
        queryNode(node.id, 'SELECT count(*)::int AS c FROM ventas'),
        queryNode(node.id, 'SELECT coalesce(sum(stock_actual),0)::int AS s FROM inventario'),
        safeQuery(node.id, 'SELECT count(*)::int AS c FROM operaciones_log'),
        queryNode(node.id, "SELECT to_char(now(), 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') AS ts"),
        safeQuery(node.id, 'SELECT departamento_id, count(*)::int AS ventas FROM ventas GROUP BY departamento_id ORDER BY departamento_id'),
        safeQuery(node.id, 'SELECT count(*)::int AS c FROM detalle_venta'),
        safeQuery(node.id, 'SELECT v.departamento_id, count(*)::int AS detalles FROM detalle_venta d JOIN ventas v ON v.id_venta = d.id_venta GROUP BY v.departamento_id ORDER BY v.departamento_id'),
        safeQuery(node.id, 'SELECT id_venta, departamento_id, total_bs, to_char(fecha_hora, \'YYYY-MM-DD HH24:MI:SS\') AS fecha_hora FROM ventas ORDER BY fecha_hora DESC LIMIT 5'),
        safeQuery(node.id, 'SELECT id_producto, stock_actual, stock_minimo FROM inventario ORDER BY stock_actual DESC, id_producto ASC LIMIT 5'),
        safeQuery(node.id, 'SELECT count(*)::int AS c FROM productos_catalogo'),
        safeQuery(node.id, 'SELECT count(*)::int AS c FROM clientes_datos_generales'),
        node.id === 1
          ? safeQuery(node.id, 'SELECT count(*)::int AS c FROM clientes_financiero')
          : Promise.resolve({ rows: [] }),
      ])
    const latency = Date.now() - started
    const ventasCount = Number(ventas.rows[0].c)
    const stockCount = Number(inventario.rows[0].s)
    return {
      node_id: node.id,
      status: 'online',
      records: ventasCount + stockCount,
      operations: Number(ops.rows[0]?.c ?? 0),
      latency_ms: latency,
      last_sync: lastSyncRes.rows[0].ts,
      ventas: ventasCount,
      stock: stockCount,
      db_preview: {
        ventas_total: ventasCount,
        detalle_venta_total: Number(detalleTotal.rows[0]?.c ?? 0),
        ventas_por_departamento: ventasPorDepto.rows,
        detalle_por_departamento: detallePorDepto.rows,
        ultimas_ventas: ultimasVentas.rows,
        inventario_top: inventarioTop.rows,
        catalogo_total: Number(catalogo.rows[0]?.c ?? 0),
        clientes_publicos: Number(clientesPub.rows[0]?.c ?? 0),
        clientes_financiero: node.id === 1 ? Number(clientesFin.rows[0]?.c ?? 0) : null,
        stock_total: stockCount,
        actualizado_en: lastSyncRes.rows[0].ts,
        error: null,
      },
    }
  } catch (error) {
    return {
      node_id: node.id,
      status: 'offline',
      records: null,
      operations: null,
      latency_ms: null,
      last_sync: null,
      error: error.message,
      db_preview: { error: error.message, actualizado_en: now() },
    }
  }
}

async function buildSnapshot() {
  const nodes = await Promise.all(NODES.map(probeNode))
  const online = nodes.filter((n) => n.status === 'online').length
  const disconnected = nodes.length - online
  const totalOps = nodes.reduce((acc, n) => acc + (n.operations || 0), 0) + operations

  for (const node of nodes) {
    const prev = lastStatuses.get(node.node_id)
    if (prev && prev !== node.status) {
      broadcast({
        event: node.status === 'offline' ? 'node_disconnect' : 'node_reconnect',
        source_node: node.node_id,
        status: node.status.toUpperCase(),
        timestamp: now(),
        message:
          node.status === 'offline'
            ? `Nodo ${node.node_id} sin conexión`
            : `Nodo ${node.node_id} reconectado`,
      })
    }
    lastStatuses.set(node.node_id, node.status)
  }

  return {
    event: 'snapshot',
    timestamp: now(),
    nodes: nodes.map(({ ventas, stock, error, ...rest }) => rest),
    stats: {
      total_nodes: NODES.length,
      available_nodes: online,
      disconnected_nodes: disconnected,
      active_transfers: activeTransfers,
      operations: totalOps,
    },
  }
}

async function emitSnapshot(target) {
  const snapshot = await buildSnapshot()
  if (target) send(target, snapshot)
  else broadcast(snapshot)
}

async function getAvailableProduct(pool, quantity) {
  const res = await pool.query(
    `SELECT id_producto, id_almacen, stock_actual
     FROM inventario
     WHERE stock_actual >= $1
     ORDER BY stock_actual DESC, id_producto ASC
     LIMIT 1`,
    [quantity],
  )
  return res.rows[0] || null
}

async function run2PC(sourceNodeId, destinationNodeId, quantity) {
  const transactionId = txId('2pc')
  const timestamp = now()
  const source = NODES.find((n) => n.id === sourceNodeId)
  const destination = NODES.find((n) => n.id === destinationNodeId)
  if (!source || !destination) throw new Error('Nodo inválido')
  if (sourceNodeId === destinationNodeId) throw new Error('Origen y destino iguales')

  activeTransfers += 1
  const emit = (payload) => broadcast({ transaction_id: transactionId, timestamp: now(), ...payload })

  emit({
    event: 'transaction_start',
    source_node: sourceNodeId,
    destination_node: destinationNodeId,
    phase: 'REQUEST',
    status: 'ACTIVE',
    quantity,
    message: `Solicitud de transferencia ${source.name} → ${destination.name}`,
  })

  const sourcePool = pools.get(sourceNodeId)
  const destPool = pools.get(destinationNodeId)
  const sourceClient = await sourcePool.connect()
  const destClient = await destPool.connect()
  const gidSource = `t${Date.now()}s${sourceNodeId}`.replace(/[^a-zA-Z0-9]/g, '').slice(0, 30)
  const gidDest = `t${Date.now()}d${destinationNodeId}`.replace(/[^a-zA-Z0-9]/g, '').slice(0, 30)
  let sourcePrepared = false
  let destPrepared = false

  const rollbackAll = async (reason, phase = 'ROLLBACK') => {
    try { if (sourcePrepared) await sourceClient.query(`ROLLBACK PREPARED '${gidSource}'`) } catch {}
    try { if (destPrepared) await destClient.query(`ROLLBACK PREPARED '${gidDest}'`) } catch {}
    try { await sourceClient.query('ROLLBACK') } catch {}
    try { await destClient.query('ROLLBACK') } catch {}
    emit({
      event: 'inventory_transfer',
      source_node: sourceNodeId,
      destination_node: destinationNodeId,
      phase: 'ABORT',
      status: 'ABORTED',
      quantity,
      message: reason,
    })
    emit({
      event: 'transaction_rollback',
      source_node: sourceNodeId,
      destination_node: destinationNodeId,
      phase,
      status: 'ROLLED_BACK',
      quantity,
      message: `ROLLBACK aplicado. ${reason}`,
    })
  }

  try {
    emit({ event: 'inventory_transfer', source_node: sourceNodeId, destination_node: destinationNodeId, phase: 'PREPARE', status: 'ACTIVE', quantity, message: 'PREPARE: preparando participantes' })

    await sourceClient.query('BEGIN')
    const product = await getAvailableProduct(sourceClient, quantity)
    if (!product) {
      await sourceClient.query('ROLLBACK')
      await rollbackAll('Stock insuficiente en el nodo origen', 'ABORT')
      return
    }
    await sourceClient.query(
      'UPDATE inventario SET stock_actual = stock_actual - $1 WHERE id_almacen=$2 AND id_producto=$3',
      [quantity, product.id_almacen, product.id_producto],
    )
    await sourceClient.query(
      'INSERT INTO operaciones_log(tipo, detalle) VALUES ($1,$2)',
      ['2PC_PREPARE_SOURCE', { transactionId, destinationNodeId, quantity, product: product.id_producto }],
    )

    emit({ event: 'inventory_transfer', source_node: sourceNodeId, destination_node: destinationNodeId, phase: 'VALIDATE', status: 'OK', quantity, message: 'Validación: stock disponible y bloqueo aplicado' })

    await destClient.query('BEGIN')
    await destClient.query(
      `INSERT INTO inventario (id_almacen, id_producto, stock_actual, stock_minimo)
       SELECT (SELECT id_almacen FROM almacenes ORDER BY id_almacen LIMIT 1), $1, 0, 10
       WHERE NOT EXISTS (
         SELECT 1 FROM inventario WHERE id_producto=$1 AND id_almacen=(SELECT id_almacen FROM almacenes ORDER BY id_almacen LIMIT 1)
       )`,
      [product.id_producto],
    )
    await destClient.query(
      `UPDATE inventario SET stock_actual = stock_actual + $1
       WHERE id_producto=$2 AND id_almacen=(SELECT id_almacen FROM almacenes ORDER BY id_almacen LIMIT 1)`,
      [quantity, product.id_producto],
    )
    await destClient.query(
      'INSERT INTO operaciones_log(tipo, detalle) VALUES ($1,$2)',
      ['2PC_PREPARE_DEST', { transactionId, sourceNodeId, quantity, product: product.id_producto }],
    )

    await sourceClient.query(`PREPARE TRANSACTION '${gidSource}'`)
    sourcePrepared = true
    await destClient.query(`PREPARE TRANSACTION '${gidDest}'`)
    destPrepared = true

    emit({ event: 'inventory_transfer', source_node: sourceNodeId, destination_node: destinationNodeId, phase: 'READY', status: 'READY', quantity, message: 'READY: participantes preparados (PREPARE TRANSACTION)' })

    await sourceClient.query(`COMMIT PREPARED '${gidSource}'`)
    sourcePrepared = false
    await destClient.query(`COMMIT PREPARED '${gidDest}'`)
    destPrepared = false

    operations += 1
    emit({ event: 'inventory_transfer', source_node: sourceNodeId, destination_node: destinationNodeId, phase: 'COMMIT', status: 'COMMITTED', quantity, message: 'COMMIT PREPARED aplicado en origen y destino' })
    emit({ event: 'transaction_commit', source_node: sourceNodeId, destination_node: destinationNodeId, phase: 'DONE', status: 'COMMITTED', quantity, message: 'Transacción distribuida confirmada' })
    await emitSnapshot()
  } catch (error) {
    await rollbackAll(error.message || 'Error en 2PC')
  } finally {
    activeTransfers = Math.max(0, activeTransfers - 1)
    sourceClient.release()
    destClient.release()
  }
}

const server = http.createServer(async (req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, time: now() }))
    return
  }
  res.writeHead(404)
  res.end()
})

const wss = new WebSocketServer({ server, path: '/ws' })
wss.on('connection', async (ws) => {
  clients.add(ws)
  try { await emitSnapshot(ws) } catch {}
  ws.on('message', async (raw) => {
    try {
      const msg = JSON.parse(String(raw))
      if (msg.action === 'start_transfer') {
        const source = Number(msg.source_node ?? msg.sourceNode)
        const destination = Number(msg.destination_node ?? msg.destinationNode)
        const quantity = Number(msg.quantity)
        if (!Number.isFinite(quantity) || quantity <= 0) throw new Error('Cantidad inválida')
        run2PC(source, destination, quantity).catch((e) =>
          broadcast({ event: 'transaction_rollback', status: 'ABORTED', message: e.message, timestamp: now() }),
        )
      }
    } catch (error) {
      send(ws, { event: 'node_status', status: 'ERROR', message: error.message, timestamp: now() })
    }
  })
  ws.on('close', () => clients.delete(ws))
})

setInterval(() => { emitSnapshot().catch(() => {}) }, 5000)

server.listen(PORT, () => {
  console.log(`backend listening on :${PORT}`)
  emitSnapshot().catch(() => {})
})
