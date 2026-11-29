import { useEffect } from 'react'
import { useLoader } from '@react-three/fiber'
import { SRGBColorSpace, TextureLoader } from 'three'

interface MapPlaneProps {
  width: number
  height: number
  onReady: () => void
}

export function MapPlane({ width, height, onReady }: MapPlaneProps) {
  const texture = useLoader(TextureLoader, '/assets/bolivia-map.png')

  useEffect(() => {
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 8
    texture.needsUpdate = true
    onReady()
  }, [onReady, texture])

  return (
    <mesh position={[0, 0, 0]} renderOrder={0}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial
        map={texture}
        transparent
        opacity={1}
        alphaTest={0.01}
        toneMapped={false}
        depthWrite={false}
      />
    </mesh>
  )
}
