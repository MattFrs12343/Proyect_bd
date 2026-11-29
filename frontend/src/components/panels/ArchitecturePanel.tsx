import { useState } from 'react'
import type { MonitorMode } from '../../types/network'

interface ArchitecturePanelProps {
  mode: MonitorMode
}

const ITEMS = [
  {
    req: '6 nodos y distribución geográfica (La Paz coordinador; SC, CB, Tarija+CH, Oruro+Potosí, Beni+Pando)',
    impl: 'Representado en el mapa, la topología y la configuración de nodos.',
    status: 'ok',
  },
  {
    req: 'Fragmentación horizontal: Ventas/DetalleVenta por departamento_id',
    impl: 'Implementada en Docker: cada nodo tiene su fragmento con CHECK por departamento (≈50.000 ventas distribuidas). El dashboard muestra la operación por nodo.',
    status: 'ok',
  },
  {
    req: 'Fragmentación vertical: Clientes (datos públicos locales; financiero en N1 La Paz)',
    impl: 'Implementada en Docker: clientes_datos_generales en nodos locales y clientes_financiero solo en N1.',
    status: 'ok',
  },
  {
    req: 'Replicación de Productos_Catálogo en todos los nodos',
    impl: 'Implementada en Docker: el catálogo se carga en los 6 nodos para lectura local. La sincronización en tiempo real puede ampliarse con replicación lógica.',
    status: 'ok',
  },
  {
    req: 'Transparencia de localización/fragmentación (consultas globales)',
    impl: 'Parcial: el backend consolida snapshots/eventos; una vista distribuida completa (FDW/procedimientos) puede agregarse como extensión.',
    status: 'partial',
  },
  {
    req: '2PC/ACID en traspaso interdepartamental; rollback si un nodo pierde conexión',
    impl: 'Implementado en Docker con PREPARE/COMMIT/ROLLBACK PREPARED entre nodos PostgreSQL. El dashboard muestra fases y abortos.',
    status: 'ok',
  },
  {
    req: 'Autonomía local ante caídas de red',
    impl: 'Demostrable con docker stop/start de un nodo: el sistema lo detecta, las transferencias fallan con rollback y los demás nodos siguen operativos.',
    status: 'ok',
  },
] as const

export function ArchitecturePanel({ mode }: ArchitecturePanelProps) {
  const [open, setOpen] = useState(false)

  return (
    <section className="panel arch-panel" aria-label="Requisitos del proyecto">
      <button
        type="button"
        className="panel__header panel__header--button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <div>
          <span className="panel__eyebrow">Proyecto</span>
          <h2 className="panel__title">Requisitos del PDF</h2>
        </div>
        <span className="soft-badge soft-badge--slate">{open ? 'Ocultar' : 'Ver'}</span>
      </button>

      {open && (
        <div className="arch-list">
          <p className="panel__intro">
            Mapa rápido de cumplimiento. Con Docker se levantan 6 nodos PostgreSQL,
            esquemas fragmentados/replicados, Adminer y un backend que coordina 2PC.
          </p>
          {ITEMS.map((item) => (
            <article key={item.req} className={`arch-item arch-item--${item.status}`}>
              <strong>{item.req}</strong>
              <p>{item.impl}</p>
            </article>
          ))}
          {mode === 'demo' && (
            <p className="panel__footnote panel__footnote--demo">
              En DEMO se simulan fallos, sincronización y 2PC para demostrar el
              comportamiento esperado.
            </p>
          )}
        </div>
      )}
    </section>
  )
}
