import * as T from 'three'

// Tiny windblown cinders on the title scene and slipstream streaks when accelerating.
export function createWind(scene, camera) {
  const geometry = new T.BufferGeometry()
  const data = new Float32Array(180 * 6)
  const points = new T.BufferAttribute(data, 3)
  geometry.setAttribute('position', points)
  const material = new T.LineBasicMaterial({
    color: 0xff7d44,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
  })
  const wind = new T.LineSegments(geometry, material)
  wind.frustumCulled = false
  scene.add(wind)
  const seeds = Array.from({ length: 180 }, () => [
    Math.random(),
    Math.random(),
    Math.random(),
    Math.random(),
  ])
  return function update(t, menu, boost, fast) {
    wind.visible = menu || boost
    if (!wind.visible) return
    wind.position.copy(camera.position)
    wind.quaternion.copy(camera.quaternion)
    material.color.set(menu ? 0xff844a : fast ? 0xa9eeff : 0x93bffe)
    material.opacity = menu ? 0.68 : fast ? 0.43 : 0.21
    for (let i = 0; i < seeds.length; i++) {
      const [a, b, c, d] = seeds[i]
      if (menu) {
        const x = ((a * 24 + t * (0.55 + d * 1.2)) % 24) - 12
        const y = ((b * 13 + t * 0.28) % 13) - 8 + 0.28 * Math.sin(t * 1.3 + c * 50)
        const z = -2.5 - 10 * c
        points.setXYZ(i * 2, x, y, z)
        points.setXYZ(i * 2 + 1, x + 0.007 + 0.037 * d, y + 0.006 + 0.012 * d, z)
      } else {
        const x = Math.sin(a * 6.28) * (2 + 12 * d)
        const y = Math.cos(a * 6.28) * (2 + 12 * d)
        const z = ((b * 20 + t * (27 + c * 16)) % 20) - 22
        points.setXYZ(i * 2, x, y, z)
        points.setXYZ(i * 2 + 1, x, y, z + (fast ? 4 : 1.7) * d)
      }
    }
    points.needsUpdate = true
  }
}
