# BoliviaDistribución · Centro de monitoreo distribuido

Dashboard interactivo para visualizar los seis nodos de la base de datos
distribuida de BoliviaDistribución sobre el mapa político de Bolivia. Incluye
estado de la red, conexiones animadas, historial de eventos, inspección por nodo
y un laboratorio didáctico de transacciones 2PC.

## Stack

- React 19 + TypeScript
- Vite 8
- Three.js + React Three Fiber
- CSS propio (sin framework de UI)
- WebSocket nativo para el modo LIVE

## Requisitos

- Node.js 20.19+ o 22.12+ (requerido por Vite 8)
- npm

## Inicio rápido

```bash
cd frontend
npm install
npm run dev
```

La app queda disponible en `http://localhost:5173`.

| Script | Descripción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo con HMR |
| `npm run build` | Type-check + build de producción en `dist/` |
| `npm run preview` | Sirve el build de producción |
| `npm run typecheck` | Solo verificación de TypeScript |

## Modos DEMO y LIVE

El modo se decide al cargar el módulo según `VITE_WS_URL`:

| `VITE_WS_URL` | Modo | Comportamiento |
| --- | --- | --- |
| Ausente o vacío | **DEMO** | Datos simulados locales, claramente etiquetados |
| Con URL | **LIVE** | Sin datos inventados: espera snapshot/eventos del backend |

Para LIVE:

```bash
cd frontend
cp .env.example .env.local
# editar .env.local
VITE_WS_URL=ws://localhost:8080/ws
npm run dev
```

> Vite solo expone variables con prefijo `VITE_`. Cambiar `VITE_WS_URL` requiere
> reiniciar el servidor de desarrollo.

### Qué hace DEMO

- Nodos iniciales con inventario, operaciones y latencia simulados.
- Eventos automáticos cada 11 segundos (transferencias, sincronizaciones,
  consultas distribuidas).
- Acciones de nodo: desconectar/reconectar y sincronizar.
- Laboratorio 2PC ejecutado localmente contra un inventario demo.
- Todo dato simulado se marca como DEMO en header, stats, detalle de nodo,
  historial y laboratorio. No se mezcla con métricas reales.

### Qué hace LIVE

- Abre la conexión WebSocket con reconexión exponencial (1.5 s → 30 s).
- Los nodos empiezan en `unknown` y muestran `—` / `Sin datos` hasta que llega
  un `snapshot`.
- Las acciones de demostración quedan deshabilitadas.
- El laboratorio 2PC solo envía la orden si el socket está abierto; luego espera
  las fases reales del backend. Si no hay conexión, muestra un error y **no**
  simula un commit.

## Mapa

El artefacto original `public/assets/Bolivia.png` (1344×768, sin canal alfa y
con fondo de tablero incluido en los píxeles) se conserva intacto. La UI usa
`public/assets/bolivia-map.png` (752×768), un recorte derivado con transparencia
real generado por color-key/flood-fill desde los bordes: se eliminó únicamente
el fondo, preservando trazos, etiquetas, colores departamentales y proporciones.

- No se genera ni sustituye el mapa por otra imagen.
- No se coloca un fondo artificial detrás del mapa; el contenedor solo aporta
  una retícula/atmósfera sutil.
- El mapa sigue siendo interactivo: los marcadores 3D y las etiquetas DOM
  seleccionan nodos; un clic en zona vacía deselecciona.
- Las posiciones de los nodos están normalizadas contra el recorte de 752×768
  en `src/data/nodes.ts`. Para recalibrar, basta editar `position.x` / `position.y`.

## Topología

| Nodo | Sede / cobertura | Función |
| --- | --- | --- |
| N1 | La Paz · Administración nacional | Coordinador central, consolidación y auditoría |
| N2 | Santa Cruz · Alto volumen | Agroindustria, retail, ventas e inventarios |
| N3 | Cochabamba · Eje logístico | Centro de distribución y transferencias |
| N4 | Tarija + Chuquisaca | Nodo regional sur |
| N5 | Oruro + Potosí | Nodo regional altiplano |
| N6 | Beni + Pando | Nodo regional amazonía |

Conexiones declaradas en `src/data/nodes.ts`:

```text
N1–N2  N1–N3  N1–N5  N1–N6
N2–N3  N2–N6
N3–N4  N3–N5
```

Las conexiones se dibujan como curvas. Permanecen tenues en reposo y se iluminan
solo cuando hay una transferencia activa; las partículas recorren la curva
durante la transferencia.

## Arquitectura

```text
src/
  components/
    Header.tsx
    map/
      MapStage.tsx        mide el contenedor, cámara ortográfica, etiquetas DOM
      MapScene.tsx        composición de capas y desplazamiento con el lab abierto
      MapPlane.tsx        textura del mapa
      ConnectionLayer.tsx curvas base y curvas activas
      NodeLayer.tsx       marcadores, halos, pulso y selección
      ParticleLayer.tsx   partículas de transferencia
    panels/
      StatsPanel.tsx      indicadores nacionales
      NodeList.tsx        listado de nodos
      NodeDetailPanel.tsx inspección, actividad y acciones
      ActivityFeed.tsx    historial con filtros
      TransactionLab.tsx  laboratorio 2PC
  data/
    nodes.ts              definiciones, topología, estados, fases 2PC
    demo.ts               nodos, eventos e inventario DEMO
  hooks/
    useNetworkMonitor.ts  estado central, motor DEMO, ingesta LIVE, proyección 2PC
    useElementSize.ts     medición del mapa
    useReducedMotion.ts   preferencia de movimiento reducido
  lib/
    geometry.ts           curvas de conexión
    format.ts             formato de números/fechas
    textures.ts           textura de glow compartida
  services/
    eventClient.ts        WebSocket, normalización y reconexión
  styles/global.css       sistema visual y responsive
  types/network.ts        contrato TypeScript
```

`useNetworkMonitor` es la única fuente de verdad. La UI no calcula estados de
red por su cuenta; recibe nodos, eventos, transferencias activas, estadísticas y
la transacción 2PC desde el hook.

## Contrato WebSocket

El cliente acepta:

- un objeto JSON,
- un array de eventos,
- o `{ "events": [ ... ] }`.

### Campos de evento

| Campo | Tipo | Notas |
| --- | --- | --- |
| `event` | string | Requerido. Ver tipos abajo |
| `event_id` | string | Opcional; también `eventId` o `id` |
| `node_id` | 1–6 | También `nodeId` o `node` |
| `source_node` | 1–6 | También `sourceNode` o `source` |
| `destination_node` | 1–6 | También `destinationNode` o `destination` |
| `phase` | string | `REQUEST`, `PREPARE`, `VALIDATE`, `READY`, `ABORT`, `COMMIT`, `ROLLBACK`, `DONE` |
| `status` | string | `OK`, `READY`, `COMMITTED`, `ABORTED`, `ROLLED_BACK`, `OFFLINE`, etc. |
| `quantity` | number | Unidades transferidas |
| `timestamp` | ISO string | Si falta, se usa la hora del cliente |
| `transaction_id` | string | También `transactionId` o `tx_id` |
| `message` | string | También `detail` |
| `nodes` | array | Solo en `snapshot` |
| `stats` | object | Solo en `snapshot` |

Tipos de evento aceptados:

```text
snapshot
node_status
node_disconnect
node_reconnect
inventory_transfer
catalog_sync
distributed_query
transaction_start
transaction_commit
transaction_rollback
```

### Snapshot inicial

```json
{
  "event": "snapshot",
  "timestamp": "2026-11-09T12:00:00.000Z",
  "nodes": [
    {
      "node_id": 1,
      "status": "online",
      "last_sync": "2026-11-09T11:59:40.000Z",
      "records": 1200,
      "operations": 340,
      "latency_ms": 42
    }
  ],
  "stats": {
    "total_nodes": 6,
    "available_nodes": 5,
    "disconnected_nodes": 1,
    "active_transfers": 0,
    "operations": 3494
  }
}
```

`status` de nodo: `online`, `syncing`, `offline`, `transfer`, `unknown`.

### Transferencia y transacción

```json
{
  "event": "inventory_transfer",
  "event_id": "evt-1001",
  "source_node": 2,
  "destination_node": 6,
  "phase": "PREPARE",
  "status": "READY",
  "quantity": 20,
  "transaction_id": "tx-77",
  "timestamp": "2026-11-09T12:00:03.000Z",
  "message": "PREPARE · validando disponibilidad"
}
```

```json
{
  "event": "transaction_commit",
  "transaction_id": "tx-77",
  "source_node": 2,
  "destination_node": 6,
  "phase": "DONE",
  "status": "COMMITTED",
  "timestamp": "2026-11-09T12:00:06.000Z"
}
```

Para abortar, el backend debe enviar `transaction_rollback` (o `phase: "ROLLBACK"`
/ `"ABORT"`). La UI marca las fases como fallidas y muestra el ROLLBACK; nunca
convierte un fallo en commit.

### Comando cliente → backend (LIVE)

Al pulsar **Ejecutar 2PC** en modo LIVE se envía:

```json
{
  "action": "start_transfer",
  "source_node": 2,
  "destination_node": 6,
  "quantity": 20,
  "timestamp": "2026-11-09T12:00:00.000Z"
}
```

Si el socket no está abierto, no se envía nada y se muestra
`El backend no está conectado. No se envió la transacción.`

## Laboratorio 2PC

Fases mostradas: **Solicitud → PREPARE → Validación → READY/ABORT →
COMMIT/ROLLBACK → Finalización**.

- Coordinador: N1 (La Paz). Origen y destino son participantes.
- DEMO: valida contra `DEMO_INVENTORY`; una cantidad superior al stock produce
  `ABORT` + `ROLLBACK aplicado` y fases rojas. Si hay stock, avanza a
  `COMMIT confirmado` y actualiza inventario/operaciones locales.
- LIVE: proyecta los eventos del backend sobre las mismas fases. Un
  `transaction_rollback` deja la transacción en `aborted`; no hay éxito
  sintético.
- El panel es un overlay dentro del mapa. Al abrirse, la escena 3D se desplaza
  para que los nodos sigan visibles.

## Responsive y rendimiento

- Escritorio: layout fijo de `100dvh` en tres columnas; los rieles hacen scroll
  interno y el mapa no crece con los paneles.
- ≤ 980 px: mapa primero y rieles en dos columnas.
- ≤ 760 px: una sola columna, mapa a 58vh y paneles a ancho completo.
- ≤ 480 px: mapa a 54vh, leyenda oculta y etiquetas compactas.
- Cámara ortográfica: 1 unidad de mundo = 1 px CSS, posiciones proporcionales.
- `dpr` limitado a `[1, 2]`; el render se pausa cuando la pestaña está oculta.
- La textura de glow se genera una vez y se comparte; R3F libera geometrías y
  materiales al desmontar; la textura del mapa queda cacheada por `useLoader`.
- `prefers-reduced-motion` desactiva animaciones y transiciones.

## Limitaciones conocidas

- Este repositorio contiene solo el frontend; no incluye backend ni base de
  datos. El contrato WebSocket es una propuesta de integración.
- El 2PC DEMO es una simulación didáctica, no una transacción distribuida real.
- No hay autenticación, persistencia ni historial del lado servidor.
- En LIVE, sin `snapshot` inicial la red se muestra como `Sin datos` a propósito.
