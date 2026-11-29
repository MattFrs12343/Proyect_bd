export function GuidePanel() {
  return (
    <section className="panel guide-panel" aria-label="Cómo usar esta página">
      <div className="panel__header">
        <div>
          <span className="panel__eyebrow">Guía</span>
          <h2 className="panel__title">¿Qué muestra esta página?</h2>
        </div>
      </div>
      <p className="panel__intro">
        Visualiza los 6 nodos de BoliviaDistribución sobre el mapa y simula cómo
        se comunican, se desconectan y confirman transferencias con 2PC.
      </p>
      <ol className="guide-steps">
        <li>
          <strong>Selecciona un nodo</strong> en el mapa para ver su estado,
          cobertura y actividad.
        </li>
        <li>
          <strong>Prueba autonomía local:</strong> desconecta un nodo y observa
          que los demás siguen operando.
        </li>
        <li>
          <strong>Ejecuta una transferencia 2PC</strong> desde el botón del mapa
          para ver PREPARE, READY/ABORT y COMMIT/ROLLBACK.
        </li>
      </ol>
    </section>
  )
}
