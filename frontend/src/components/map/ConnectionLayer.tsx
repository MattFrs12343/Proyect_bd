import { useMemo } from 'react'
import { AdditiveBlending } from 'three'
import {
  CONNECTIONS,
  connectionKey,
} from '../../data/nodes'
import { getConnectionCurve } from '../../lib/geometry'
import type { NodeId } from '../../types/network'

interface ConnectionLayerProps {
  mapWidth: number
  mapHeight: number
  activeConnectionKeys: Set<string>
  hoveredNodeId: NodeId | null
}

export function ConnectionLayer({
  mapWidth,
  mapHeight,
  activeConnectionKeys,
  hoveredNodeId,
}: ConnectionLayerProps) {
  const connections = useMemo(
    () =>
      CONNECTIONS.map((connection) => ({
        ...connection,
        key: connectionKey(connection.source, connection.destination),
        curve: getConnectionCurve(
          connection.source,
          connection.destination,
          mapWidth,
          mapHeight,
          connection.bend,
        ),
      })),
    [mapHeight, mapWidth],
  )

  return (
    <group position={[0, 0, 0.4]}>
      {connections.map((connection) => {
        const active = activeConnectionKeys.has(connection.key)
        const incident =
          hoveredNodeId === connection.source ||
          hoveredNodeId === connection.destination

        const baseColor = incident ? '#5eead4' : '#3a6f9e'
        const baseOpacity = incident ? 0.44 : 0.3

        return (
          <group key={connection.key}>
            <mesh renderOrder={2}>
              <tubeGeometry
                args={[connection.curve, 48, incident ? 0.95 : 0.75, 6, false]}
              />
              <meshBasicMaterial
                color={baseColor}
                transparent
                opacity={baseOpacity}
                blending={AdditiveBlending}
                depthWrite={false}
                depthTest={false}
                toneMapped={false}
              />
            </mesh>

            {active && (
              <mesh renderOrder={3}>
                <tubeGeometry args={[connection.curve, 56, 1.25, 6, false]} />
                <meshBasicMaterial
                  color="#38bdf8"
                  transparent
                  opacity={0.58}
                  blending={AdditiveBlending}
                  depthWrite={false}
                  depthTest={false}
                  toneMapped={false}
                />
              </mesh>
            )}
          </group>
        )
      })}
    </group>
  )
}
