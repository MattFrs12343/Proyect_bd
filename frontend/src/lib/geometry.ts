import { QuadraticBezierCurve3, Vector3 } from 'three'
import { getNodeWorldPosition } from '../data/nodes'
import type { NodeId } from '../types/network'

export function getConnectionCurve(
  source: NodeId,
  destination: NodeId,
  mapWidth: number,
  mapHeight: number,
  bend: number,
): QuadraticBezierCurve3 {
  const [sourceX, sourceY] = getNodeWorldPosition(
    source,
    mapWidth,
    mapHeight,
  )
  const [destinationX, destinationY] = getNodeWorldPosition(
    destination,
    mapWidth,
    mapHeight,
  )

  const start = new Vector3(sourceX, sourceY, 0)
  const end = new Vector3(destinationX, destinationY, 0)
  const middle = start.clone().add(end).multiplyScalar(0.5)
  const delta = end.clone().sub(start)
  const normal = new Vector3(-delta.y, delta.x, 0).normalize()
  middle.addScaledVector(normal, delta.length() * bend)

  return new QuadraticBezierCurve3(start, middle, end)
}
