import { useCallback, useState } from 'react'
import { Header } from './components/Header'
import { MapStage } from './components/map/MapStage'
import { ActivityFeed } from './components/panels/ActivityFeed'
import { DatabaseViewer } from './components/panels/DatabaseViewer'
import { NodeDetailPanel } from './components/panels/NodeDetailPanel'
import { NodeList } from './components/panels/NodeList'
import { StatsPanel } from './components/panels/StatsPanel'
import { TransactionLab } from './components/panels/TransactionLab'
import { useNetworkMonitor } from './hooks/useNetworkMonitor'
import type { NodeId } from './types/network'

type MainView = 'panel' | 'databases'

export default function App() {
  const monitor = useNetworkMonitor()
  const [view, setView] = useState<MainView>('panel')
  const [selectedNodeId, setSelectedNodeId] = useState<NodeId | null>(null)
  const [hoveredNodeId, setHoveredNodeId] = useState<NodeId | null>(null)
  const [labOpen, setLabOpen] = useState(false)

  const selectedNode = monitor.nodes.find((node) => node.id === selectedNodeId) ?? null

  const handleSelect = useCallback((id: NodeId | null) => {
    setSelectedNodeId(id)
    if (id === null) setHoveredNodeId(null)
  }, [])

  return (
    <div className={`app-shell app-shell--simple app-shell--${view}`}>
      <div className="aurora-bg" aria-hidden="true">
        <span className="aurora aurora--a" />
        <span className="aurora aurora--b" />
        <span className="aurora aurora--c" />
        <span className="aurora aurora--d" />
      </div>
      <Header
        mode={monitor.mode}
        connection={monitor.connection}
        socketError={monitor.socketError}
      />

      <nav className="main-tabs" aria-label="Vista principal">
        <button
          type="button"
          className={`main-tab ${view === 'panel' ? 'is-active' : ''}`}
          onClick={() => setView('panel')}
          aria-pressed={view === 'panel'}
        >
          Panel
        </button>
        <button
          type="button"
          className={`main-tab ${view === 'databases' ? 'is-active' : ''}`}
          onClick={() => setView('databases')}
          aria-pressed={view === 'databases'}
        >
          Bases de datos
        </button>
      </nav>

      {view === 'panel' ? (
        <main className="dashboard dashboard--simple">
          <aside className="rail rail--left">
            <StatsPanel
              stats={monitor.stats}
              statusCounts={monitor.statusCounts}
              mode={monitor.mode}
            />
            <NodeList
              nodes={monitor.nodes}
              selectedNodeId={selectedNodeId}
              onSelect={setSelectedNodeId}
              onHover={setHoveredNodeId}
            />
          </aside>

          <section className="map-column" aria-label="Mapa nacional interactivo">
            <MapStage
              nodes={monitor.nodes}
              selectedNodeId={selectedNodeId}
              hoveredNodeId={hoveredNodeId}
              activeTransfers={monitor.activeTransfers}
              activeConnectionKeys={monitor.activeConnectionKeys}
              labOpen={labOpen}
              onSelect={handleSelect}
              onHover={setHoveredNodeId}
            />
            <TransactionLab
              open={labOpen}
              onToggle={() => setLabOpen((previous) => !previous)}
              transaction={monitor.transaction}
              nodes={monitor.nodes}
              mode={monitor.mode}
              connection={monitor.connection}
              onStart={monitor.startTransaction}
            />
          </section>

          <aside className="rail rail--right">
            <NodeDetailPanel
              node={selectedNode}
              events={monitor.events}
              mode={monitor.mode}
              onClose={() => handleSelect(null)}
              onDemoStatus={monitor.setDemoNodeStatus}
              onDemoSync={monitor.syncDemoNode}
            />
            <ActivityFeed
              events={monitor.events}
              mode={monitor.mode}
              connection={monitor.connection}
            />
          </aside>
        </main>
      ) : (
        <main className="db-main">
          <DatabaseViewer nodes={monitor.nodes} mode={monitor.mode} />
        </main>
      )}
    </div>
  )
}
