import { useEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import {
  AdditiveBlending,
  DoubleSide,
  Vector3,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
} from 'three'
import {
  getNodeWorldPosition,
  NODE_STATUS_META,
} from '../../data/nodes'
import { getGlowTexture } from '../../lib/textures'
import type { NetworkNode, NodeId } from '../../types/network'

interface NodeLayerProps {
  nodes: NetworkNode[]
  mapWidth: number
  mapHeight: number
  selectedNodeId: NodeId | null
  hoveredNodeId: NodeId | null
  reducedMotion: boolean
  onSelect: (id: NodeId) => void
  onHover: (id: NodeId | null) => void
}

interface NodeMarkerProps {
  node: NetworkNode
  x: number
  y: number
  radius: number
  selected: boolean
  hovered: boolean
  reducedMotion: boolean
  onSelect: (id: NodeId) => void
  onHover: (id: NodeId | null) => void
}

function NodeMarker({
  node,
  x,
  y,
  radius,
  selected,
  hovered,
  reducedMotion,
  onSelect,
  onHover,
}: NodeMarkerProps) {
  const groupRef = useRef<Group>(null)
  const pulseRef = useRef<Mesh>(null)
  const selectedRingRef = useRef<Mesh>(null)
  const scaleVector = useMemo(() => new Vector3(), [])
  const glowTexture = useMemo(() => getGlowTexture(), [])
  const meta = NODE_STATUS_META[node.status]

  useEffect(() => {
    return () => {
      document.body.style.cursor = ''
    }
  }, [])

  useFrame(({ clock }, delta) => {
    const group = groupRef.current
    if (group) {
      const targetScale = selected ? 1.18 : hovered ? 1.1 : 1
      scaleVector.set(targetScale, targetScale, 1)
      group.scale.lerp(scaleVector, Math.min(1, delta * 10))
    }

    const pulse = pulseRef.current
    if (pulse) {
      const canPulse =
        !reducedMotion &&
        node.status !== 'unknown' &&
        node.status !== 'offline'
      pulse.visible = canPulse

      if (canPulse) {
        const speed =
          node.status === 'transfer'
            ? 1.15
            : node.status === 'syncing'
              ? 0.8
              : 0.5
        const progress = (clock.elapsedTime * speed + node.id * 0.13) % 1
        const scale = 1 + progress * 2.3
        pulse.scale.set(scale, scale, 1)
        const material = pulse.material as MeshBasicMaterial
        material.opacity =
          (1 - progress) * (node.status === 'transfer' ? 0.42 : 0.27)
      }
    }

    const selectedRing = selectedRingRef.current
    if (selectedRing) {
      const material = selectedRing.material as MeshBasicMaterial
      material.opacity = reducedMotion
        ? 0.7
        : 0.5 + Math.sin(clock.elapsedTime * 2.2) * 0.2
    }
  })

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation()
    onSelect(node.id)
  }

  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation()
    onHover(node.id)
    document.body.style.cursor = 'pointer'
  }

  const handlePointerOut = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation()
    onHover(null)
    document.body.style.cursor = ''
  }

  return (
    <group
      ref={groupRef}
      position={[x, y, 1]}
      onClick={handleClick}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
    >
      <sprite
        scale={[radius * 7.5, radius * 7.5, 1]}
        renderOrder={10}
      >
        <spriteMaterial
          map={glowTexture}
          color={meta.color}
          transparent
          opacity={node.status === 'offline' ? 0.34 : 0.58}
          blending={AdditiveBlending}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </sprite>

      <mesh ref={pulseRef} renderOrder={11}>
        <ringGeometry args={[radius * 2.15, radius * 2.42, 48]} />
        <meshBasicMaterial
          color={meta.color}
          transparent
          opacity={0.28}
          blending={AdditiveBlending}
          depthWrite={false}
          depthTest={false}
          side={DoubleSide}
          toneMapped={false}
        />
      </mesh>

      <mesh renderOrder={12}>
        <ringGeometry args={[radius * 1.85, radius * 2.12, 48]} />
        <meshBasicMaterial
          color={meta.color}
          transparent
          opacity={0.92}
          depthWrite={false}
          depthTest={false}
          side={DoubleSide}
          toneMapped={false}
        />
      </mesh>

      <mesh renderOrder={12}>
        <ringGeometry args={[radius * 2.7, radius * 2.82, 48]} />
        <meshBasicMaterial
          color={meta.color}
          transparent
          opacity={0.24}
          depthWrite={false}
          depthTest={false}
          side={DoubleSide}
          toneMapped={false}
        />
      </mesh>

      <mesh renderOrder={13}>
        <circleGeometry args={[radius, 32]} />
        <meshBasicMaterial
          color={meta.color}
          transparent
          opacity={1}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </mesh>

      <mesh renderOrder={14}>
        <circleGeometry args={[radius * 0.38, 16]} />
        <meshBasicMaterial
          color="#f8fbff"
          transparent
          opacity={0.92}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </mesh>

      {selected && (
        <mesh ref={selectedRingRef} renderOrder={12}>
          <ringGeometry args={[radius * 3.15, radius * 3.4, 64]} />
          <meshBasicMaterial
            color="#e2e8f0"
            transparent
            opacity={0.7}
            depthWrite={false}
            depthTest={false}
            side={DoubleSide}
            toneMapped={false}
          />
        </mesh>
      )}

      <mesh renderOrder={15}>
        <circleGeometry args={[radius * 4.3, 24]} />
        <meshBasicMaterial
          transparent
          opacity={0}
          depthWrite={false}
          depthTest={false}
        />
      </mesh>
    </group>
  )
}

export function NodeLayer({
  nodes,
  mapWidth,
  mapHeight,
  selectedNodeId,
  hoveredNodeId,
  reducedMotion,
  onSelect,
  onHover,
}: NodeLayerProps) {
  const radius = Math.min(5.6, Math.max(3.4, Math.min(mapWidth, mapHeight) * 0.0085))

  return (
    <group>
      {nodes.map((node) => {
        const [x, y] = getNodeWorldPosition(node.id, mapWidth, mapHeight)
        return (
          <NodeMarker
            key={node.id}
            node={node}
            x={x}
            y={y}
            radius={radius}
            selected={selectedNodeId === node.id}
            hovered={hoveredNodeId === node.id}
            reducedMotion={reducedMotion}
            onSelect={onSelect}
            onHover={onHover}
          />
        )
      })}
    </group>
  )
}
