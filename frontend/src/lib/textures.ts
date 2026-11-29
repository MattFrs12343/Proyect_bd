import { CanvasTexture, SRGBColorSpace, type Texture } from 'three'

let glowTexture: Texture | null = null

/**
 * Small radial sprite used for node halos and transfer particles.
 * It is generated once and shared by every layer.
 */
export function getGlowTexture(): Texture {
  if (glowTexture) return glowTexture

  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')

  if (context) {
    const gradient = context.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    )
    gradient.addColorStop(0, 'rgba(255,255,255,1)')
    gradient.addColorStop(0.18, 'rgba(255,255,255,0.9)')
    gradient.addColorStop(0.42, 'rgba(255,255,255,0.34)')
    gradient.addColorStop(0.72, 'rgba(255,255,255,0.08)')
    gradient.addColorStop(1, 'rgba(255,255,255,0)')
    context.fillStyle = gradient
    context.fillRect(0, 0, size, size)
  }

  glowTexture = new CanvasTexture(canvas)
  glowTexture.colorSpace = SRGBColorSpace
  glowTexture.needsUpdate = true
  return glowTexture
}
