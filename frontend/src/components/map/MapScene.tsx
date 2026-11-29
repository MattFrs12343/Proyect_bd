import { ConnectionLayer } from './ConnectionLayer'
import { MapPlane } from './MapPlane'
import { NodeLayer } from './NodeLayer'
import { ParticleLayer } from './ParticleLayer'
import type {
  ActiveTransfer,
  NetworkNode,
  NodeId,
} from '../../types/network'

interface MapSceneProps {
  nodes: NetworkNode[]
  mapWidth: number
  mapHeight: number
  selectedNodeId: NodeId | null
  hoveredNodeId: NodeId | null
  activeTransfers: ActiveTransfer[]
  activeConnectionKeys: Set<string>
  reducedMotion: boolean
  offsetY: number
  onReady: () => void
  onSelect: (id: NodeId) => void
  onHover: (id: NodeId | null) => void
}

export function MapScene({
  nodes,
  mapWidth,
  mapHeight,
  selectedNodeId,
  hoveredNodeId,
  activeTransfers,
  activeConnectionKeys,
  reducedMotion,
  offsetY,
  onReady,
  onSelect,
  onHover,
}: MapSceneProps) {
  return (
    <group position={[0, offsetY, 0]}>
      <MapPlane width={mapWidth} height={mapHeight} onReady={onReady} />
      <ConnectionLayer
        mapWidth={mapWidth}
        mapHeight={mapHeight}
        activeConnectionKeys={activeConnectionKeys}
        hoveredNodeId={hoveredNodeId}
      />
      <NodeLayer
        nodes={nodes}
        mapWidth={mapWidth}
        mapHeight={mapHeight}
        selectedNodeId={selectedNodeId}
        hoveredNodeId={hoveredNodeId}
        reducedMotion={reducedMotion}
        onSelect={onSelect}
        onHover={onHover}
      />
      <ParticleLayer
        transfers={activeTransfers}
        mapWidth={mapWidth}
        mapHeight={mapHeight}
      />
    </group>
  )
}
