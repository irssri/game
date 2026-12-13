import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const V = T.Vector3
const { sin, cos, PI, max, min } = Math
const clamp = T.MathUtils.clamp
const RED = 0xff214f,
  PINK = 0xff227d,
  GOLD = 0xff9237
const WHITE = 0xe1edf5,
  GREY = 0x566071,
  INK = 0x121621,
  STEEL = 0x242e3b
const light = new T.Color(1.6, 0.002, 0.065),
  hot = new T.Color(4, 0.63, 0.35)

// Bake each rigid assembly into one draw, including inset lenses, trim and vents.
function robots() {
  const metal = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.55,
    roughness: 0.38,
    envMapIntensity: 1.2,
  })
  metal.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      if (vColor.r > 1.01) outgoingLight = vColor.rgb;
      #include <opaque_fragment>
    `,
    )
  }
  const shapes = {
    box: new T.BoxGeometry(1, 1, 1),
    plate: new RoundedBoxGeometry(1, 1, 1, 1, 0.14),
    drum: new T.CylinderGeometry(0.5, 0.5, 1, 12),
    taper: new T.CylinderGeometry(0.5, 0.22, 1, 6),
    ball: new T.IcosahedronGeometry(0.5, 1),
    hoop: new T.TorusGeometry(0.47, 0.03, 5, 32),
  }
  let parts = []
  function add(kind, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    const base = shapes[kind]
    const part = base.index ? base.toNonIndexed() : base.clone()
    part.scale(w, h, d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
    const rgb = new T.Color(color)
    const attr = new T.BufferAttribute(new Float32Array(part.attributes.position.count * 3), 3)
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, rgb.r, rgb.g, rgb.b)
    part.setAttribute('color', attr)
    parts.push(part)
  }
  function bake() {
    const geom = mergeGeometries(parts)
    for (const p of parts) p.dispose()
    parts = []
    return new T.Mesh(geom, metal)
  }
  const sides = [-1, 1]
  add('plate', INK, 0, 0, 0, 1.67, 1.04, 1.64)
  add('plate', WHITE, 0, 0.42, -0.04, 1.87, 0.55, 1.74, -0.08)
  add('plate', STEEL, 0, -0.35, -0.62, 1.34, 0.55, 0.78)
  add('drum', STEEL, 0, 0, 0.83, 0.95, 0.45, 0.95, PI / 2)
  add('drum', light, 0, 0, 1.05, 0.62, 0.07, 0.62, PI / 2)
  add('ball', hot, 0, 0, 1.1, 0.33, 0.33, 0.21)
  add('box', light, 0, 0, -0.84, 1.1, 0.15, 0.09)
  add('box', light, 0, 0.71, -0.03, 0.27, 0.03, 1.36)
  for (const s of sides) {
    add('box', GREY, 1.04 * s, 0.11, -0.13, 0.73, 0.32, 0.56)
    add('drum', INK, s * 1.61, 0.17, -0.15, 1.59, 0.4, 1.59)
    add('drum', light, s * 1.61, -0.08, -0.15, 1.17, 0.18, 1.17)
    add('drum', STEEL, s * 1.61, -0.19, -0.15, 0.81, 0.08, 0.81)
    add('hoop', WHITE, s * 1.61, 0.34, -0.15, 1.61, 1.61, 3, PI / 2)
    add('hoop', light, s * 1.61, 0.39, -0.15, 1.23, 1.23, 1, PI / 2)
    add('drum', GREY, s * 1.61, 0.42, -0.15, 0.36, 0.18, 0.36)
    add('plate', WHITE, s * 1.09, -0.32, 0.29, 0.43, 0.54, 1.19, -0.12)
    add('box', light, s * 1.09, -0.39, 0.9, 0.25, 0.11, 0.07)
    add('taper', GREY, s * 0.81, 0.57, -0.67, 0.06, 0.92, 0.1, 2.47)
    add('box', STEEL, s * 0.69, 0.44, 0.85, 0.32, 0.25, 0.08, -0.08)
    for (let i = 0; i < 3; i++)
      add('box', light, s * (0.58 + i * 0.1), 0.46, 0.901, 0.055, 0.13, 0.06, -0.08)
  }
  const drone = bake()

  // A suspended plasma core between four porcelain-armored supports.
  add('drum', INK, 0, -3.23, 0, 5.4, 0.54, 5.4)
  add('drum', light, 0, -2.94, 0, 4.9, 0.16, 4.9)
  add('drum', GREY, 0, -2.69, 0, 4.65, 0.4, 4.65)
  add('drum', STEEL, 0, 2.96, 0, 4.2, 0.6, 4.2)
  add('drum', light, 0, 3.31, 0, 3.8, 0.12, 3.8)
  add('drum', INK, 0, 3.43, 0, 3.4, 0.14, 3.4)
  for (const s of sides) {
    add('drum', INK, 0, s * 2.28, 0, 3.52, 0.63, 3.52)
    add('drum', light, 0, s * 1.95, 0, 3.06, 0.12, 3.06)
    add('drum', STEEL, 0, s * 1.79, 0, 2.68, 0.23, 2.68)
    add('hoop', hot, 0, s * 1.64, 0, 2.39, 2.39, 1.1, PI / 2)
    for (const z of sides) {
      const x = s * 1.52,
        a = z * 1.52,
        yaw = (s * z * PI) / 4
      add('plate', STEEL, x, 0, a, 0.57, 5.42, 0.58, 0, yaw)
      add('plate', WHITE, x, -1.74, a, 0.92, 2.14, 0.96, 0, yaw)
      add('plate', WHITE, x, 2.05, a, 0.89, 1.63, 0.94, 0, yaw)
      add('box', light, x * 1.14, 0, a * 1.14, 0.24, 4.06, 0.11, 0, yaw)
      for (let i = 0; i < 4; i++)
        add('box', INK, x * 1.22, i * 0.21 - 2.26, a * 1.22, 0.57, 0.11, 0.09, 0, yaw)
    }
  }
  add('drum', hot, 0, 0, 0, 0.78, 3.3, 0.78)
  add('ball', light, 0, 0, 0, 2.5, 2.5, 2.5)
  add('hoop', hot, 0, 0, 0, 3.2, 3.2, 1.5, PI / 2, 0.52)
  add('hoop', light, 0, 0, 0, 3.47, 3.47, 1.5, PI / 2, -0.63)
  const relay = bake()

  function titan(variant) {
    const big = variant > 0
    const shell = variant === 3 ? 0x3a3643 : WHITE
    const trim = variant === 2 ? 0xff652c : variant === 3 ? 0xffb447 : GREY
    // All local dimensions are for a 5.4m sentinel. Titans share the skeleton.
    add('taper', INK, 0, 0.63, 0, 2.56, 2.03, 1.53)
    add('plate', STEEL, 0, -0.42, 0, 1.71, 0.78, 1.09)
    add('drum', GREY, 0, 0.05, 0, 1.22, 0.62, 0.96)
    add('plate', shell, 0, 1.94, 0.21, 1.27, 1.07, 1.24, -0.15)
    add('plate', INK, 0, 1.97, 0.75, 1.22, 0.56, 0.49, -0.08)
    add('box', light, 0, 1.97, 1.01, 1.02, 0.16, 0.04)
    add('box', hot, 0, 1.98, 1.03, 0.31, 0.09, 0.03)
    add('drum', INK, 0, 0.92, 0.61, 1.09, 0.49, 1.09, PI / 2)
    add('hoop', light, 0, 0.92, 0.88, 0.85, 0.85, 1.5)
    add('ball', hot, 0, 0.92, 0.96, 0.43, 0.43, 0.25)
    add('plate', INK, 0, 0.95, -0.76, 1.63, 1.45, 0.48)
    for (const s of sides) {
      add('plate', shell, s * 0.82, 1.11, 0.51, 1.03, 1.14, 0.65, 0.1, 0, -s * 0.3)
      add('box', trim, s * 0.74, 1.26, 0.87, 0.43, 0.35, 0.09, 0, 0, -s * 0.3)
      add('box', light, s * 0.78, 0.84, 0.87, 0.63, 0.1, 0.07, 0, 0, -s * 0.3)
      add('plate', shell, s * 0.44, -0.28, 0.46, 0.81, 0.6, 0.29, 0, 0, s * 0.18)
      add('box', light, s * 0.39, 1, -1.03, 0.23, 1, 0.06)
      add('drum', trim, s * 1.37, 1.29, 0, 0.89, 0.79, 0.89, 0, 0, PI / 2)
      add('taper', trim, s * 0.58, 2.3, 0, 0.14, 0.72, 0.23, 0, 0, -s * 0.23)
      add('box', INK, s * 0.31, 2.14, 1, 0.65, 0.17, 0.13, 0, 0, s * 0.2)
      add('box', GREY, s * 0.32, 1.7, 0.91, 0.2, 0.31, 0.18, 0, 0, -s * 0.31)
      add('box', INK, s * 0.67, 1.28, 0.92, 0.32, 0.22, 0.06, 0, 0, -s * 0.3)
      for (let i = 0; i < 3; i++)
        add('box', trim, s * (0.58 + i * 0.09), 1.28, 0.961, 0.047, 0.19, 0.05, 0, 0, -s * 0.41)
      add('box', INK, s * 0.51, -0.28, 0.61, 0.13, 0.61, 0.04, 0, 0, s * 0.18)
      for (let i = 0; i < 3; i++)
        add('box', GREY, s * 0.28, 0.03 + i * 0.105, 0.54, 0.56, 0.08, 0.18, 0, 0, s * 0.13)
      if (!big) continue
      for (let j = 0; j < variant; j++) {
        let x = s * (1.52 + j * 0.61),
          y = 1.83 - j * 0.41
        add('taper', shell, x, y, -1.13, 0.85, 3.4, 0.84, -0.34, 0, -s * 0.68)
        add('box', light, x, y, -0.79, 0.12, 2.88, 0.17, -0.34, 0, -s * 0.68)
        add('taper', trim, x + s * 1.26, y + 1.6, -1.9, 0.36, 1.36, 0.32, -0.34, 0, -s * 0.68)
      }
      if (variant === 3) add('taper', trim, 0.64 * s, 2.72, 0.13, 0.28, 1, 0.26, 0, 0, -s * 0.46)
      add('taper', trim, s * 2.3, 1.7, -0.64, 0.27, 1.85, 0.38, -0.6, 0, -s * 1.04)
    }
    if (big) {
      add('hoop', trim, 0, 1.89, -1.38, 3.94, 3.94, 2)
      add('hoop', light, 0, 1.89, -1.26, 3.57, 3.57, 1)
      if (variant >= 2) add('hoop', light, 0, 1.89, -1.52, 4.43, 4.43, 0.83)
    }
    const body = bake()
    add('plate', shell, 0, -0.05, 0, 1.08, 1.02, 1.37)
    add('box', trim, 0, 0.27, 0.7, 0.84, 0.21, 0.07)
    add('box', light, 0, -0.14, 0.7, 0.79, 0.11, 0.08)
    for (const s of sides) {
      add('box', STEEL, s * 0.4, -0.1, 0.74, 0.12, 0.76, 0.13, 0, 0, -s * 0.13)
      add('box', GREY, s * 0.38, -1, 1.53, 0.13, 0.26, 0.11)
    }
    add('hoop', GREY, 0, -1, 1.56, 0.82, 0.82, 1)
    add('drum', hot, 0, -1, 1.64, 0.22, 0.06, 0.22, PI / 2)
    add('drum', GREY, 0, -0.71, 0, 0.64, 0.72, 0.64)
    add('plate', STEEL, 0, -1, 0.45, 0.9, 0.91, 1.85)
    add('drum', shell, 0, -1, 1.06, 0.98, 0.83, 0.98, PI / 2)
    add('drum', INK, 0, -1, 1.51, 0.76, 0.11, 0.76, PI / 2)
    add('drum', light, 0, -1, 1.58, 0.47, 0.11, 0.47, PI / 2)
    const arm = bake()
    add('drum', GREY, 0, -0.44, 0, 0.69, 1.02, 0.69, -0.42)
    add('plate', shell, 0, -0.74, 0.38, 0.81, 0.87, 0.67, -0.23)
    add('box', light, 0, -0.78, 0.72, 0.47, 0.09, 0.06)
    add('plate', STEEL, 0, -1.35, -0.01, 0.83, 1.08, 0.82, 0.21)
    add('plate', shell, 0, -1.36, 0.3, 0.7, 0.83, 0.33, 0.21)
    add('plate', INK, 0, -1.92, 0.14, 0.98, 0.51, 1.42)
    add('box', trim, 0, -1.98, 0.85, 0.66, 0.13, 0.05)
    for (let i = 0; i < 3; i++)
      add('box', INK, 0, -1.27 - i * 0.12, 0.503 - i * 0.025, 0.41, 0.06, 0.07, 0.21)
    for (const s of sides) {
      add('box', trim, s * 0.31, -0.66, 0.74, 0.14, 0.57, 0.09, -0.23, 0, -s * 0.11)
      add('box', STEEL, s * 0.23, -1.9, 0.8, 0.16, 0.36, 0.18, -0.17)
    }
    const leg = bake()
    for (const s of sides) {
      const a = arm.clone(),
        l = leg.clone()
      a.position.set(s * 1.78, 1.32, 0)
      l.position.set(s * 0.66, -0.53, 0)
      l.rotation.z = s * 0.19
      body.add(a, l)
    }
    return body
  }
  return [drone, titan(0), titan(1), titan(2), titan(3), relay]
}

// Barycentric edge distances keep the triangular cells legible at any distance.
function energyShield() {
  const geometry = new T.IcosahedronGeometry(1, 3)
  const cells = new Float32Array(geometry.attributes.position.count * 3)
  for (let i = 0; i < cells.length; i += 9) cells[i] = cells[i + 4] = cells[i + 8] = 1
  geometry.setAttribute('cell', new T.BufferAttribute(cells, 3))
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    uniforms: { time: { value: 0 } },
    vertexShader: `
      attribute vec3 cell;
      varying vec3 vCell, vNormal, vView;
      varying float altitude;
      void main() {
        vec4 p = modelViewMatrix * vec4(position,1.);
        vNormal = normalMatrix * normal;
        vView = -p.xyz;
        vCell = cell;
        altitude = position.y;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform float time;
      varying vec3 vCell, vNormal, vView;
      varying float altitude;
      void main() {
        float edge = min(min(vCell.x,vCell.y),vCell.z);
        float grid = 1.-smoothstep(0.,max(.014,fwidth(edge)),edge);
        float rim = pow(1.-abs(dot(normalize(vNormal),normalize(vView))),2.5);
        float scan = pow(.5+.5*cos(altitude*8.-time*4.),10.);
        float pulse = .6+.4*sin(time*4.);
        float glow = .045 + rim*.72 + scan*.14 + grid*(.24+.33*pulse);
        gl_FragColor = vec4(1.,.053+.24*rim,.43+scan*.35,glow);
      }`,
  })
  material.forceSinglePass = true
  return new T.Mesh(geometry, material)
}

export function createEnemies(scene, world) {
  const list = [],
    shots = [],
    models = robots()
  const metal = models[0].material
  const flash = metal.clone()
  flash.emissive.setRGB(0.85, 0.14, 0.08)
  const pixels = new Uint8Array(32 * 32 * 4)
  for (let i = 0; i < 1024; i++) {
    const d = Math.hypot((i % 32) - 15.5, Math.floor(i / 32) - 15.5) / 16
    pixels.set([255, 255, 255, 255 * max(0, 1 - d) ** 2], 4 * i)
  }
  const glow = new T.DataTexture(pixels, 32, 32)
  glow.magFilter = T.LinearFilter
  glow.needsUpdate = true
  const aura = new T.SpriteMaterial({
    map: glow,
    color: 0xff0b36,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const shadow = new T.MeshBasicMaterial({
    map: glow,
    transparent: true,
    opacity: 0.89,
    color: 0x02010a,
    depthWrite: false,
  })
  const floor = new T.PlaneGeometry(1, 1)
  const target = new V(),
    from = new V(),
    dir = new V(),
    avoid = new V()
  const old = world.player.clone(),
    velocity = new V()
  const warning = new T.MeshBasicMaterial({
    color: RED,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    toneMapped: false,
  })
  const guide = new T.BoxGeometry(1, 1, 1)
  const reticle = new T.RingGeometry(0.94, 1, 48)
  const bulletGeo = new T.SphereGeometry(1, 8, 6)
  const bulletMat = new T.MeshBasicMaterial({ color: 0xff3b5f, toneMapped: false })
  const shield = energyShield()
  const shieldSource = (e) => e.drone && e.tag === 'main' && e.hp > 0
  let serial = 0,
    clock = 0

  function spawn(type, pos, level = 1, tag = '') {
    const boss = type === 'boss',
      drone = type === 'drone',
      relay = type === 'relay'
    const stage = boss ? clamp(Math.ceil(level / 4), 1, 3) : 0
    const model = models[relay ? 5 : drone ? 0 : stage + 1].clone()
    const scale = boss ? 3.6 + stage * 0.3 : 1
    const height = relay ? 3.5 : drone ? 1.25 : 2.7 * scale
    model.scale.setScalar(scale)
    model.position.copy(pos)
    const base = world.surface(pos.x, pos.z)
    model.position.y = relay ? base + height : max(pos.y, base + height)
    const lens = new T.Sprite(aura)
    if (!relay) lens.position.set(0, drone ? 0 : 0.92, 1.2)
    model.add(lens)
    const shade = new T.Mesh(floor, shadow)
    shade.rotation.x = -PI / 2
    shade.scale.set(8 * scale, 6 * scale, 1)
    shade.position.set(pos.x, base + 0.15, pos.z)
    const hp = boss
      ? 2400 + level * 355
      : relay
        ? 320 + level * 25
        : drone
          ? 45 + level * 5
          : 130 + level * 14
    const id = ++serial
    const e = {
      type,
      tag,
      level,
      boss,
      drone,
      relay,
      stage,
      scale,
      height,
      model,
      lens,
      shade,
      pos: model.position,
      hp,
      maxHp: hp,
      radius: relay ? 3.5 : drone ? 1.7 : 2.2 * scale,
      held: false,
      phase: 1,
      get shielded() {
        return boss && tag === 'main' && list.some(shieldSource)
      },
      drift: new V(),
      strafe: id % 2 ? 1 : -1,
      seed: id * 1.579,
      cool: 0.72 + Math.random() * 1.5,
      count: 0,
      hitTime: 0,
      tracking: false,
      check: 0,
      gait: 0,
      aim: new V(),
      charge: 0,
    }
    list.push(e)
    scene.add(model, shade)
    if (boss && tag === 'main') {
      e.shield = shield.clone()
      e.shield.visible = false
      e.tether = 0
      scene.add(e.shield)
    }
    return e
  }

  function cancel(e) {
    if (!e.charge) return
    scene.remove(e.line, e.mark)
    e.charge = 0
  }

  function remove(e) {
    cancel(e)
    scene.remove(e.model, e.shade)
    if (e.shield) scene.remove(e.shield)
    list.splice(list.indexOf(e), 1)
  }

  function hit(e, damage, impulse) {
    if (!e || e.hp <= 0 || !list.includes(e)) return
    if (e.shielded) damage *= 0.1
    e.hp = max(0, e.hp - damage)
    if (impulse && !e.boss && !e.relay)
      e.drift.addScaledVector(impulse, e.drone ? 1 : 0.65).clampLength(0, 100)
    if (e.hp <= 0) {
      remove(e)
      world.fx.burst(e.pos, GOLD, e.radius * 1.45)
      if (!e.drone) world.fx.ring(e.pos, RED, e.radius * 3, 0.53)
      world.sound('boom')
      world.kill(e)
      return true
    }
    if (!e.hitTime)
      e.model.traverse((o) => {
        if (o.isMesh) o.material = flash
      })
    e.hitTime = 0.066
    if (e.boss && e.hp / e.maxHp < 1 - e.phase / 3) {
      e.phase = e.hp / e.maxHp < 1 / 3 ? 3 : 2
      world.fx.ring(e.pos, PINK, 32, 0.7)
      world.fx.burst(e.pos, RED, 6)
      e.cool = min(e.cool, 0.4)
    }
    return false
  }

  function muzzle(e) {
    from.set(0, 0, 1.18)
    if (!e.drone) from.set(e.count % 2 ? 1.78 : -1.78, 0.32, 1.66)
    e.model.updateMatrixWorld(true)
    return from.applyMatrix4(e.model.matrixWorld)
  }

  function fire(e, angle, speed) {
    const mesh = new T.Mesh(bulletGeo, bulletMat)
    const r = e.boss ? 0.79 : e.drone ? 0.27 : 0.42
    const v = dir.subVectors(e.aim, muzzle(e)).normalize().clone()
    v.applyAxisAngle(T.Object3D.DEFAULT_UP, angle)
    mesh.position.copy(from)
    mesh.scale.set(r, r, r * 3.7)
    mesh.lookAt(from.clone().add(v))
    shots.push({
      mesh,
      v: v.multiplyScalar(speed),
      life: 3.65,
      r,
      damage: e.boss ? 10 : e.drone ? 5 : 8,
    })
    scene.add(mesh)
  }

  function begin(e) {
    const sequence = e.count++ % 4
    e.laser = e.boss && (sequence === 0 || (sequence === 2 && e.phase > 1))
    e.nova = e.boss && sequence === 3 && e.pos.distanceTo(target) < 54
    e.charge = e.duration = e.laser || e.nova ? 1.45 : e.boss ? 0.93 : e.drone ? 0.48 : 0.74
    e.aim.copy(target)
    if (!e.laser && !e.nova) e.aim.addScaledVector(velocity, 0.16)
    if (e.nova) e.aim.copy(e.pos).addScalar(0.001)
    e.size = e.nova ? 48 : e.laser ? 7.5 : e.boss ? 2.5 : 1.1
    if (!e.line) {
      e.line = new T.Mesh(guide, warning)
      e.mark = new T.Mesh(reticle, warning)
      e.mark.rotation.x = -PI / 2
    }
    scene.add(e.line, e.mark)
    if (e.boss) world.sound('warning')
  }

  function attack(e, dt) {
    const origin = muzzle(e)
    const k = 1 - e.charge / e.duration
    const thick = (e.laser ? 0.18 : 0.035) * (1 + k * 2)
    e.line.position.lerpVectors(origin, e.aim, 0.5)
    e.line.lookAt(e.aim)
    e.line.scale.set(thick, thick, origin.distanceTo(e.aim))
    e.mark.position.copy(e.aim)
    e.mark.position.y -= e.nova ? e.height - 0.36 : 0.76
    e.mark.scale.setScalar(e.size * (e.nova ? 1 : k + 0.14))
    if (e.charge > dt) {
      if (e.boss && Math.floor(e.charge * 6) !== Math.floor((e.charge - dt) * 6)) {
        world.fx.ring(origin, RED, 2 + 3 * k, 0.22)
      }
      e.charge -= dt
      return
    }
    cancel(e)
    e.cool = e.boss ? 1.32 - 0.24 * e.phase : 2.22 + Math.random() * 1.22 - 0.037 * e.level
    if (e.nova || e.laser) {
      if (!world.visible(origin, e.aim)) return
      if (e.laser) world.fx.beam(origin, e.aim, PINK, 1.4, 0.31)
      world.fx.burst(e.aim.clone(), RED, e.nova ? 11 : 6)
      world.fx.ring(e.aim.clone(), RED, e.size, 0.33)
      world.sound('boom')
      const d = target.distanceTo(e.aim)
      const crossed =
        e.laser &&
        new T.Line3(origin, e.aim).closestPointToPoint(target, true, dir).distanceTo(target) < 2.5
      if ((crossed || d < e.size) && world.visible(origin, target)) world.hurt(e.nova ? 19 : 24, e.pos)
    } else {
      const spread = e.boss ? 1 + e.phase + (e.stage === 3 ? 1 : 0) : e.drone ? 0 : 1
      for (let j = -spread; j <= spread; j++) fire(e, j * 0.125, e.boss ? 65 : e.drone ? 39 : 48)
      if (e.stage >= 2 && e.phase >= 2) {
        // A second staggered fan from the opposite arm boxes in sidestepping players.
        e.count++
        for (let j = -spread; j < spread; j++) fire(e, (j + 0.5) * 0.125, 43)
        e.count--
      }
      world.sound('shot')
    }
  }

  function projectiles(dt) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i],
        p = s.mesh.position
      // Segment test prevents tunnelling at low frame rates.
      const t = clamp(dir.subVectors(target, p).dot(s.v) / s.v.lengthSq(), 0, dt)
      const contact = dir.copy(p).addScaledVector(s.v, t).distanceTo(target) < 1.09 + s.r
      p.addScaledVector(s.v, dt)
      const impact = p.y < world.surface(p.x, p.z)
      if ((s.life -= dt) > 0 && !contact && !impact) continue
      scene.remove(s.mesh)
      shots.splice(i, 1)
      if (contact && !impact) world.hurt(s.damage, p)
      if (contact || impact) world.fx.burst(p, RED, 1.2)
    }
  }

  function move(e, dt) {
    const p = e.pos,
      drone = e.drone,
      boss = e.boss
    const t = e.seed + clock
    const delta = dir.subVectors(target, p)
    delta.y = 0
    const flat = delta.length()
    const speed = drone ? 13 : boss ? 3.4 : 5
    const approach = clamp((flat - (drone ? 24 : boss ? 16 : 11)) * 0.11, -0.65, 1)
    const side = e.strafe * (drone ? 0.55 : 0.23) * sin(t * 0.61)
    const run = e.charge ? 0 : speed
    delta.normalize()
    let x = (delta.x * approach + delta.z * side) * run + e.drift.x
    let z = (delta.z * approach - delta.x * side) * run + e.drift.z
    if (!boss && !e.charge) {
      for (const other of list) {
        if (other === e) continue
        const gap = e.radius + other.radius + 1.5
        const d = p.distanceToSquared(other.pos)
        if (d >= gap * gap) continue
        avoid.subVectors(p, other.pos).multiplyScalar(1.6)
        x += avoid.x
        z += avoid.z
      }
    }
    const test = (x, z) => world.surface(x, z) < p.y - e.height + 0.8
    if (!boss || flat > 24) {
      const margin = e.radius * 0.7
      const stepX = test(p.x + x * dt + Math.sign(x) * margin, p.z)
      const stepZ = test(p.x, p.z + z * dt + Math.sign(z) * margin)
      if (stepX && test(p.x + x * dt, p.z)) p.x += x * dt
      if (stepZ && test(p.x, p.z + z * dt)) p.z += z * dt
      if (drone && !e.tracking && (!stepX || !stepZ)) e.rise = 1
    }
    const ground = world.surface(p.x, p.z) + e.height
    if (drone) {
      // Boost over blocking rooftops until the target comes back into view.
      if (e.rise > 0) e.rise -= dt
      const y =
        e.rise > 0 && !e.tracking
          ? p.y + 8
          : max(ground + 2, target.y + 4 + sin(t * 1.7) * 1.76 + (e.tracking ? 0 : 11))
      p.y += clamp(y - p.y, -12 * dt, 12 * dt)
    } else p.y = max(ground, p.y - 23 * dt)
    p.y = max(ground, p.y + e.drift.y * dt)
    e.drift.multiplyScalar(Math.exp(-4.8 * dt))
    e.shade.position.set(p.x, ground - e.height + 0.15, p.z)
    e.lens.scale.setScalar(2.3 + 0.18 * sin(t * 3) + (e.charge ? 2.4 * (1 - e.charge / e.duration) : 0))
    if (drone) {
      e.model.lookAt(e.charge ? e.aim : target)
      e.model.rotateZ(0.13 * cos(t))
      return
    }
    e.model.rotation.set(0, Math.atan2(target.x - p.x, target.z - p.z), 0)
    e.gait += (dt * run * 0.91) / e.scale
    const stride = sin(e.gait) * (e.charge || flat < 5 || (boss && flat <= 24) ? 0.015 : 0.38)
    e.model.children.forEach((part, i) => {
      if (!part.isMesh) return
      const step = i < 2 ? stride : -stride
      if (i % 2) part.rotation.x = step
      else
        part.rotation.x = e.charge
          ? -0.32 * (1 - e.charge / e.duration)
          : -0.19 * step + 0.05 * sin(t * 2)
    })
  }

  function update(dt) {
    if (dt <= 0) return
    clock += dt
    target.copy(world.player)
    target.y += 1
    velocity
      .subVectors(world.player, old)
      .multiplyScalar(1 / dt)
      .clampLength(0, 23)
    old.copy(world.player)
    projectiles(dt)
    for (const e of list) {
      if (e.hitTime > 0 && (e.hitTime = max(0, e.hitTime - dt)) === 0) {
        e.model.traverse((o) => {
          if (o.isMesh) o.material = metal
        })
      }
      const d = e.pos.distanceTo(target)
      e.model.visible = e.shade.visible = d < 340
      if (e.shield) {
        e.shield.visible = e.model.visible && e.shielded
        if (e.shield.visible) {
          e.shield.material.uniforms.time.value = clock
          e.shield.position.copy(e.pos)
          e.shield.position.y += e.scale * 0.47
          e.shield.rotation.y = clock * 0.17
          e.shield.scale.setScalar(e.scale * (4.08 + 0.05 * sin(5 * clock)))
          if ((e.tether -= dt) <= 0) {
            e.tether = 0.065
            for (const unit of list)
              if (shieldSource(unit)) {
                world.fx.beam(e.shield.position, unit.pos, PINK, 0.28 + 0.06 * cos(9 * clock), 0.11)
              }
          }
        }
      }
      if (e.held || d > (e.boss ? 180 : 155)) {
        cancel(e)
        continue
      }
      if ((e.check -= dt) <= 0) {
        e.tracking = world.visible(e.pos, target)
        e.check = 0.27
      }
      if (e.relay) {
        e.lens.scale.setScalar(7 + 0.7 * sin(clock * 5))
        e.lens.position.subVectors(target, e.pos).setLength(1.35)
        continue
      }
      move(e, dt)
      if (!e.charge && (e.cool -= dt) <= 0 && e.tracking && d < (e.boss ? 145 : e.drone ? 82 : 93))
        begin(e)
      if (e.charge) attack(e, dt)
    }
  }
  function clear() {
    while (list.length) remove(list[list.length - 1])
    for (const s of shots) scene.remove(s.mesh)
    shots.length = 0
  }
  return { list, spawn, update, hit, clear }
}
