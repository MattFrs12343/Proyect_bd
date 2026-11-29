# Matriz de distribución de datos (CRUD por nodo)

Leyenda: **C**reate, **R**ead, **U**pdate, **D**elete. Alcance local = datos del propio nodo/departamento(s); global = mediante vistas FDW/consultas coordinadas.

| Tabla / Dato | N1 La Paz | N2 Santa Cruz | N3 Cochabamba | N4 Tarija/Chuquisaca | N5 Oruro/Potosí | N6 Beni/Pando | Observación |
|---|---:|---:|---:|---:|---:|---:|---|
| `productos_catalogo` | CRUD (fuente) | R + U por suscripción | R + U por suscripción | R + U por suscripción | R + U por suscripción | R + U por suscripción | Replicación total; actualizaciones se originan en N1 y se propagan por pub/sub asíncrona. |
| `clientes_datos_generales` (FC1) | CRUD local LP + R global | CRUD local SC + R global | CRUD local CB + R global | CRUD local TJ/CH + R global | CRUD local OR/PO + R global | CRUD local BE/PA + R global | Fragmentación horizontal por `departamento_id`. |
| `clientes_financiero` (FC2) | CRUD exclusivo | — | — | — | — | — | Centralizado en N1 por seguridad/auditoría. |
| `ventas` | CRUD local LP + R global | CRUD local SC + R global | CRUD local CB + R global | CRUD local TJ/CH + R global | CRUD local OR/PO + R global | CRUD local BE/PA + R global | Fragmentación horizontal por `departamento_id`. |
| `detalle_venta` | CRUD local LP + R global | CRUD local SC + R global | CRUD local CB + R global | CRUD local TJ/CH + R global | CRUD local OR/PO + R global | CRUD local BE/PA + R global | Co-localizado con ventas. |
| `almacenes` | CRUD local | CRUD local | CRUD local | CRUD local | CRUD local | CRUD local | Catálogo operativo local. |
| `inventario` | CRUD local | CRUD local | CRUD local | CRUD local | CRUD local | CRUD local | Stock físico local; traspasos inter-nodo usan 2PC. |
| `operaciones_log` | CR local | CR local | CR local | CR local | CR local | CR local | Auditoría/operación local. |
| `ventas_nacionales` (vista) | R global | — (consulta vía N1) | — | — | — | — | Transparencia de fragmentación en N1 (FDW). |
| `join_cliente_lapaz_ventas_tarija` (vista) | R global | — | — | — | — | — | JOIN distribuido de ejemplo. |

## Operación crítica: traspaso interdepartamental
| Paso | Nodo origen (ej. N2 SC) | Coordinador/Backend | Nodo destino (ej. N6 Beni) |
|---|---|---|---|
| PREPARE | Bloquea/descuenta stock tentativo + `PREPARE TRANSACTION` | Orquesta 2PC | Acredita stock tentativo + `PREPARE TRANSACTION` |
| COMMIT | `COMMIT PREPARED` | Confirma solo si todos READY | `COMMIT PREPARED` |
| Falla/ABORT | `ROLLBACK PREPARED` | Abort global | `ROLLBACK PREPARED` / sin efecto parcial |