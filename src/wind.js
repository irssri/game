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
  // Airborne dust that catches the light around the camera.
  const motes = 320,
    span = 28
  const dust = new Float32Array(motes * 3)
  const drift = Array.from({ length: motes }, () => Math.random())
  for (let i = 0; i < dust.length; i++) dust[i] = (Math.random() - 0.5) * span
  const dustGeometry = new T.BufferGeometry()
  dustGeometry.setAttribute('position', new T.BufferAttribute(dust, 3))
  const dot = document.createElement('canvas')
  dot.width = dot.height = 32
  const ctx = dot.getContext('2d')
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.35, 'rgba(255,255,255,.35)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 32, 32)
  const dustMaterial = new T.PointsMaterial({
    map: new T.CanvasTexture(dot),
    size: 0.11,
    color: 0xffc49a,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
  })
  const motesMesh = new T.Points(dustGeometry, dustMaterial)
  motesMesh.frustumCulled = false
  scene.add(motesMesh)
  const seeds = Array.from({ length: 180 }, () => [
    Math.random(),
    Math.random(),
    Math.random(),
    Math.random(),
  ])
  // World positions, wrapped into a box that travels with the camera.
  const world = dust.slice()
  const warm = new T.Color(0xffc49a),
    cool = new T.Color(0x8fb8ff)
  const wrap = (v) => ((((v + span / 2) % span) + span) % span) - span / 2
  let previous = 0
  return function update(t, menu, boost, fast, night = 0) {
    const dt = Math.min(0.05, Math.max(0, t - previous))
    previous = t
    const cam = camera.position
    motesMesh.position.copy(cam)
    dustMaterial.color.copy(warm).lerp(cool, night)
    dustMaterial.opacity = 0.5 - 0.2 * night
    for (let i = 0; i < motes; i++) {
      const j = i * 3,
        d = drift[i]
      world[j] += dt * (0.35 + 0.5 * d + Math.sin(t * 0.7 + d * 40) * 0.2)
      world[j + 1] += dt * (Math.sin(t * 0.5 + d * 17) * 0.18 - 0.06)
      world[j + 2] += dt * Math.cos(t * 0.4 + d * 23) * 0.2
      for (let k = 0; k < 3; k++) {
        const c = cam.getComponent(k),
          rel = wrap(world[j + k] - c)
        world[j + k] = c + rel
        dust[j + k] = rel
      }
    }
    dustGeometry.attributes.position.needsUpdate = true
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
