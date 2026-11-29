import { NODE_STATUS_META } from '../../data/nodes'
import type { NetworkNode, NodeId } from '../../types/network'

interface NodeListProps {
  nodes: NetworkNode[]
  selectedNodeId: NodeId | null
  onSelect: (id: NodeId) => void
  onHover: (id: NodeId | null) => void
}

export function NodeList({ nodes, selectedNodeId, onSelect, onHover }: NodeListProps) {
  return (
    <section className="panel node-list-panel" aria-label="Nodos distribuidos">
      <div className="panel__header">
        <div>
          <span className="panel__eyebrow">Nodos</span>
          <h2 className="panel__title">6 nodos · 9 departamentos</h2>
        </div>
      </div>

      <div className="node-list">
        {nodes.map((node) => {
          const meta = NODE_STATUS_META[node.status]
          return (
            <button
              key={node.id}
              type="button"
              className={`node-row ${selectedNodeId === node.id ? 'is-selected' : ''}`}
              onClick={() => onSelect(node.id)}
              onPointerEnter={() => onHover(node.id)}
              onPointerLeave={() => onHover(null)}
              aria-pressed={selectedNodeId === node.id}
            >
              <span className="node-index">N{node.id}</span>
              <span className="node-main">
                <span className="node-name">{node.name}</span>
                <span className="node-dept">{node.coverage}</span>
              </span>
              <span className="node-state">
                <span className="status-dot" style={{ backgroundColor: meta.color, color: meta.color }} />
                <span className="node-state__label">{meta.label}</span>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
