import { Suspense, useCallback, useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { MAP_ASPECT, NODE_STATUS_META } from '../../data/nodes'
import { useElementSize } from '../../hooks/useElementSize'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { MapScene } from './MapScene'
import type { ActiveTransfer, NetworkNode, NodeId } from '../../types/network'

interface MapStageProps {
  nodes: NetworkNode[]
  selectedNodeId: NodeId | null
  hoveredNodeId: NodeId | null
  activeTransfers: ActiveTransfer[]
  activeConnectionKeys: Set<string>
  labOpen: boolean
  onSelect: (id: NodeId | null) => void
  onHover: (id: NodeId | null) => void
}

export function MapStage({
  nodes,
  selectedNodeId,
  hoveredNodeId,
  activeTransfers,
  activeConnectionKeys,
  labOpen,
  onSelect,
  onHover,
}: MapStageProps) {
  const { ref, size } = useElementSize<HTMLDivElement>()
  const reducedMotion = useReducedMotion()
  const [ready, setReady] = useState(false)
  const [pageVisible, setPageVisible] = useState(() => !document.hidden)

  useEffect(() => {
    const handleVisibility = () => setPageVisible(!document.hidden)
    document.addEventListener('visibilitychange', handleVisibility)
    return () =>
      document.removeEventListener('visibilitychange', handleVisibility)
  }, [])

  const handleReady = useCallback(() => setReady(true), [])
  const handleSelect = useCallback(
    (id: NodeId) => {
      onSelect(id)
    },
    [onSelect],
  )

  const bottomInset = labOpen ? Math.min(300, size.height * 0.4) : 0
  const availableHeight = Math.max(120, size.height - bottomInset)
  const mapWidth = Math.max(
    0,
    Math.min(size.width * 0.9, availableHeight * 0.94 * MAP_ASPECT),
  )
  const mapHeight = mapWidth / MAP_ASPECT
  const mapLeft = (size.width - mapWidth) / 2
  const mapTop = (availableHeight - mapHeight) / 2
  const sceneOffsetY = bottomInset / 2

  return (
    <div className="map-stage" ref={ref}>
      <div className="map-stage__grid" aria-hidden="true" />

      {size.width > 0 && size.height > 0 && (
        <Canvas
          orthographic
          dpr={[1, 2]}
          frameloop={pageVisible ? 'always' : 'never'}
          camera={{ position: [0, 0, 10], zoom: 1, near: 0.1, far: 100 }}
          gl={{
            antialias: true,
            alpha: true,
            powerPreference: 'high-performance',
          }}
          onPointerMissed={() => onSelect(null)}
          onCreated={({ gl }) => {
            gl.setClearColor(0x000000, 0)
          }}
          className="map-canvas"
          aria-label="Mapa interactivo de Bolivia con los seis nodos distribuidos"
        >
          <Suspense fallback={null}>
            <MapScene
              nodes={nodes}
              mapWidth={mapWidth}
              mapHeight={mapHeight}
              selectedNodeId={selectedNodeId}
              hoveredNodeId={hoveredNodeId}
              activeTransfers={activeTransfers}
              activeConnectionKeys={activeConnectionKeys}
              reducedMotion={reducedMotion}
              offsetY={sceneOffsetY}
              onReady={handleReady}
              onSelect={handleSelect}
              onHover={onHover}
            />
          </Suspense>
        </Canvas>
      )}

      {!ready && (
        <div className="map-loading" role="status">
          <span className="spinner" />
          <span>Cargando mapa…</span>
        </div>
      )}

      <div className="map-instruction" aria-hidden="true">
        Clic en un nodo para ver su estado
      </div>

      <div className="map-labels">
        {nodes.map((node) => {
          const meta = NODE_STATUS_META[node.status]
          const left = mapLeft + node.position.x * mapWidth
          const top = mapTop + node.position.y * mapHeight
          return (
            <div
              key={node.id}
              className={`map-label map-label--${node.labelPlacement}`}
              style={{ left, top }}
            >
              <button
                type="button"
                className={`map-label__button ${
                  selectedNodeId === node.id ? 'is-selected' : ''
                } ${hoveredNodeId === node.id ? 'is-hovered' : ''}`}
                onClick={() => onSelect(node.id)}
                onPointerEnter={() => onHover(node.id)}
                onPointerLeave={() => onHover(null)}
                aria-label={`Nodo ${node.id}: ${node.name}, ${meta.label}`}
                aria-pressed={selectedNodeId === node.id}
              >
                <span className="map-label__dot" style={{ backgroundColor: meta.color }} />
                <span className="map-label__name">N{node.id} {node.shortName}</span>
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
