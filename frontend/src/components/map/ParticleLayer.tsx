import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending,
  Vector3,
  type Sprite,
  type SpriteMaterial,
} from 'three'
import { CONNECTIONS, connectionKey } from '../../data/nodes'
import { getConnectionCurve } from '../../lib/geometry'
import { clamp } from '../../lib/format'
import { getGlowTexture } from '../../lib/textures'
import type { ActiveTransfer } from '../../types/network'

interface ParticleLayerProps {
  transfers: ActiveTransfer[]
  mapWidth: number
  mapHeight: number
}

interface TransferParticleProps {
  transfer: ActiveTransfer
  mapWidth: number
  mapHeight: number
}

const TRAIL_COUNT = 5

function easeInOutCubic(value: number): number {
  return value < 0.5
    ? 4 * value * value * value
    : 1 - Math.pow(-2 * value + 2, 3) / 2
}

function TransferParticle({
  transfer,
  mapWidth,
  mapHeight,
}: TransferParticleProps) {
  const spritesRef = useRef<Array<Sprite | null>>([])
  const startRef = useRef<number | null>(null)
  const point = useMemo(() => new Vector3(), [])
  const glowTexture = useMemo(() => getGlowTexture(), [])

  const curve = useMemo(() => {
    const key = connectionKey(transfer.source, transfer.destination)
    const connection = CONNECTIONS.find(
      (item) => connectionKey(item.source, item.destination) === key,
    )
    return getConnectionCurve(
      transfer.source,
      transfer.destination,
      mapWidth,
      mapHeight,
      connection?.bend ?? 0.12,
    )
  }, [mapHeight, mapWidth, transfer.destination, transfer.source])

  useFrame(({ clock }) => {
    if (startRef.current === null) startRef.current = clock.elapsedTime
    const elapsed = clock.elapsedTime - startRef.current
    const duration = Math.max(400, transfer.duration) / 1000
    const rawProgress = clamp(elapsed / duration, 0, 1)
    const progress = easeInOutCubic(rawProgress)

    for (let index = 0; index < TRAIL_COUNT; index += 1) {
      const sprite = spritesRef.current[index]
      if (!sprite) continue

      const offset = index * 0.016
      const positionOnCurve = clamp(progress - offset, 0, 1)
      curve.getPoint(positionOnCurve, point)
      sprite.position.set(point.x, point.y, 2)

      const scale = index === 0 ? 13 : Math.max(4, 10 - index * 1.4)
      sprite.scale.set(scale, scale, 1)

      const material = sprite.material as SpriteMaterial
      material.opacity =
        rawProgress >= 1 ? 0 : index === 0 ? 0.95 : 0.42 * (1 - index / TRAIL_COUNT)
    }
  })

  return (
    <group>
      {Array.from({ length: TRAIL_COUNT }, (_, index) => (
        <sprite
          key={`${transfer.id}-${index}`}
          ref={(element) => {
            spritesRef.current[index] = element
          }}
          renderOrder={20 + (TRAIL_COUNT - index)}
        >
          <spriteMaterial
            map={glowTexture}
            color={index === 0 ? '#e0f2fe' : '#38bdf8'}
            transparent
            opacity={index === 0 ? 0.95 : 0.4}
            blending={AdditiveBlending}
            depthWrite={false}
            depthTest={false}
            toneMapped={false}
          />
        </sprite>
      ))}
    </group>
  )
}

export function ParticleLayer({
  transfers,
  mapWidth,
  mapHeight,
}: ParticleLayerProps) {
  return (
    <group>
      {transfers.map((transfer) => (
        <TransferParticle
          key={transfer.id}
          transfer={transfer}
          mapWidth={mapWidth}
          mapHeight={mapHeight}
        />
      ))}
    </group>
  )
}
