import * as T from 'three'

const { damp, clamp } = T.MathUtils
// Upper-body bones for the aiming layer.
const upper = /spine|chest|neck|head|shoulder|arm|hand|palm|f_|thumb|cannon|fa-mod|SPiston|boosterpack/i

function flameTexture() {
  const c = document.createElement('canvas')
  c.width = 32
  c.height = 128
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, 0, 128)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.15, 'rgba(160,235,255,.95)')
  g.addColorStop(0.5, 'rgba(40,150,255,.45)')
  g.addColorStop(1, 'rgba(0,40,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 32, 128)
  const side = ctx.createLinearGradient(0, 0, 32, 0)
  side.addColorStop(0, 'rgba(0,0,0,1)')
  side.addColorStop(0.5, 'rgba(0,0,0,0)')
  side.addColorStop(1, 'rgba(0,0,0,1)')
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = side
  ctx.fillRect(0, 0, 32, 128)
  const map = new T.CanvasTexture(c)
  map.flipY = false
  return map
}

// The pilot: a skinned, PBR-textured android with a full motion set
// (Godot TPS demo, CC-BY 3.0), refinished in gunmetal with cyan emitters and
// re-proportioned with a smaller helmet.
export function createHero(assets) {
  const root = new T.Group()
  const body = new T.Group()
  root.add(body)
  const model = assets.hero.scene
  model.rotation.y = Math.PI
  body.add(model)
  const bones = {}
  model.traverse((o) => {
    if (o.isBone) bones[o.name] = o
    if (!o.isMesh) return
    o.castShadow = o.receiveShadow = true
    o.frustumCulled = false
    const m = o.material
    if (m.name === 'playerobot') {
      m.color.set(0x343a44)
      m.envMapIntensity = 1.35
      m.emissive.set(0x9fe9ff)
      m.emissiveIntensity = 2.2
    } else if (m.name === 'robotemitter') {
      m.color.set(0x0a3c55)
      m.emissive.set(0x4fe3ff)
      m.emissiveIntensity = 7
      m.toneMapped = false
    }
  })
  const head = bones.head001
  const mixer = new T.AnimationMixer(model)
  const clips = {}
  for (const clip of assets.hero.animations) clips[clip.name] = clip
  const aimClip = clips.aim.clone()
  aimClip.name = 'aimUpper'
  aimClip.tracks = aimClip.tracks.filter((t) => upper.test(t.name.split('.')[0]))
  clips.aimUpper = aimClip
  const actions = {}
  const weights = {}
  for (const name of ['idle', 'combat', 'run', 'runGun', 'hover', 'rise', 'fall', 'land', 'leanLeft', 'leanRight', 'aimUpper']) {
    const a = mixer.clipAction(clips[name])
    a.play()
    a.setEffectiveWeight(0)
    actions[name] = a
    weights[name] = 0
  }
  actions.land.setLoop(T.LoopOnce)
  actions.land.clampWhenFinished = true

  // Booster plumes from the backpack and a light that washes nearby walls.
  const flameMaterial = new T.MeshBasicMaterial({
    map: flameTexture(),
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    toneMapped: false,
    color: new T.Color(2.2, 3, 4),
  })
  // Wide end at the nozzle, tapering away from it.
  const flameGeometry = new T.ConeGeometry(0.11, 1, 12, 1, true).rotateX(Math.PI).translate(0, -0.5, 0)
  const flames = [-1, 1].map((s) => {
    const f = new T.Mesh(flameGeometry, flameMaterial)
    f.position.set(s * 0.16, 1.28, -0.24)
    f.rotation.x = -0.35
    f.renderOrder = 2
    body.add(f)
    return f
  })
  const jet = new T.PointLight(0x58c8ff, 0, 9, 2)
  jet.position.set(0, 1.0, -0.6)
  body.add(jet)

  let wasAir = false,
    landing = 0,
    lastYaw = 0,
    lean = 0,
    aiming = 0,
    combatTime = 0
  const set = (name, w) => (weights[name] = w)

  function update(s) {
    const dt = s.dt
    for (const k in weights) weights[k] = 0
    const title = s.speed === undefined
    const speed = s.speed || 0
    const turn = Math.atan2(Math.sin(root.rotation.y - lastYaw), Math.cos(root.rotation.y - lastYaw)) / Math.max(dt, 1e-3)
    lastYaw = root.rotation.y
    lean = damp(lean, clamp(-turn * 0.35, -1, 1), 6, dt)
    let tilt = 0,
      roll = 0
    const shooting = (s.shoot || 0) > 0
    combatTime = shooting ? 2.5 : Math.max(0, combatTime - dt)
    if (title) set('idle', 1)
    else if (s.flying) {
      set('hover', 1)
      const forward = clamp(speed / 30, 0, 1)
      tilt = forward * (s.boost ? 1.05 : 0.55)
      roll = lean * 0.5 * forward
      if (lean > 0) set('leanRight', lean * 0.8)
      else set('leanLeft', -lean * 0.8)
    } else if (!s.grounded) {
      if (s.slam > 0.5) {
        set('fall', 1)
        tilt = -0.25
      } else set(s.vy > 2 ? 'rise' : 'fall', 1)
    } else if (landing > 0) set('land', 1)
    else if (speed > 0.6) {
      set(shooting || combatTime > 0 ? 'runGun' : 'run', 1)
      actions.run.timeScale = actions.runGun.timeScale = clamp(speed / 7.5, 0.55, 1.7)
    } else set(combatTime > 0 ? 'combat' : 'idle', 1)

    // One-shot heavy landing.
    const air = !title && !s.grounded && !s.flying
    if (wasAir && s.grounded && (s.slam > 0.5 || s.vy < -10)) {
      landing = 0.42
      actions.land.reset().play()
    }
    wasAir = air
    landing = Math.max(0, landing - dt)

    aiming = damp(aiming, shooting && !(speed > 0.6 && s.grounded) ? 1 : 0, 12, dt)
    set('aimUpper', aiming * 0.85)
    for (const k in weights) actions[k].setEffectiveWeight(damp(actions[k].getEffectiveWeight(), weights[k], 10, dt))
    mixer.update(dt)
    if (head) head.scale.setScalar(0.62)

    body.rotation.x = damp(body.rotation.x, -tilt, 6, dt)
    body.rotation.z = damp(body.rotation.z, roll, 6, dt)
    body.position.y = damp(body.position.y, tilt * 0.55, 6, dt)

    const thrust = title ? 0 : s.flying ? (s.boost ? 1 : 0.35 + clamp(speed / 40, 0, 0.4)) : 0
    const t = s.t || 0
    const flicker = 0.88 + 0.12 * Math.sin(t * 60) * Math.sin(t * 23)
    for (const f of flames) {
      f.visible = thrust > 0.01
      f.scale.set(1 + thrust * 0.4, (0.35 + thrust * 1.5) * flicker, 1 + thrust * 0.4)
    }
    jet.intensity = thrust * 14 * flicker
  }
  // World position of the arm cannon for energy blasts.
  function muzzle(out) {
    const bone = bones.cannonR || bones.handR
    if (!bone) return out.copy(root.position).setY(root.position.y + 1.3)
    bone.updateWorldMatrix(true, false)
    return out.setFromMatrixPosition(bone.matrixWorld)
  }
  return { root, update, muzzle }
}
