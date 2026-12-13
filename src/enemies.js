import * as T from 'three'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'

const V = T.Vector3
const { sin, cos, PI, max, min } = Math
const clamp = T.MathUtils.clamp
const RED = 0xff214f,
  PINK = 0xff227d,
  GOLD = 0xff9237

const STAGE_TINT = [0xffffff, 0xffffff, 0xffb08a, 0x6d6a78]
const SENTINEL = 1.6 // walker scale: the source robot is 2.5 m tall

// Every enemy owns a skinned clone with its own mixer and material copies,
// so hit flashes and boss tints never bleed between units.
function library(assets) {
  // Headless simulation (tests) runs the same AI on empty rigs.
  if (!assets) {
    const rig = () => {
      const inner = new T.Group()
      return { inner, materials: [], actions: {}, cannon: inner, hands: [inner, inner] }
    }
    return { walker: rig, drone: rig, relay: rig }
  }
  const sentinel = assets.sentinel
  const forklift = assets.drone.scene.getObjectByName('RedFlyingForklift')
  const reactor = assets.props.reactor
  const clips = Object.fromEntries(sentinel.animations.map((c) => [c.name, c]))
  function own(root, tint) {
    const materials = []
    root.traverse((o) => {
      if (!o.isMesh) return
      o.castShadow = true
      o.receiveShadow = true
      o.frustumCulled = false
      o.material = o.material.clone()
      if (tint != null && o.material.name === 'EvilRobo') o.material.color.multiply(new T.Color(tint))
      materials.push({ m: o.material, color: o.material.color.clone(), emissive: o.material.emissive.clone() })
    })
    return materials
  }
  function walker(stage) {
    const inner = cloneSkinned(sentinel.scene)
    inner.scale.setScalar(SENTINEL)
    const materials = own(inner, stage ? STAGE_TINT[stage] : null)
    const mixer = new T.AnimationMixer(inner)
    const actions = {}
    for (const name of ['idle', 'walk', 'aim', 'fire', 'hit', 'hitHeavy', 'eyes']) {
      if (!clips[name]) continue
      const action = mixer.clipAction(clips[name])
      if (['fire', 'hit', 'hitHeavy'].includes(name)) {
        action.setLoop(T.LoopOnce)
        action.clampWhenFinished = false
      }
      actions[name] = action
    }
    for (const name of ['idle', 'walk', 'aim']) {
      actions[name]?.play()
      actions[name]?.setEffectiveWeight(name === 'idle' ? 1 : 0)
    }
    actions.eyes?.play()
    const cannon = inner.getObjectByName('CannonAnimRecoil') || inner
    const hands = [inner.getObjectByName('L-Hand'), inner.getObjectByName('R-Hand')]
    return { inner, materials, mixer, actions, cannon, hands }
  }
  function drone() {
    const inner = forklift.clone()
    // Keep the airframe; the cargo would read as a delivery, not a threat.
    for (const c of [...inner.children]) if (c.name.startsWith('prop_cargo')) inner.remove(c)
    inner.scale.setScalar(0.5)
    return { inner, materials: own(inner) }
  }
  function relay() {
    const inner = reactor.clone()
    const k = 7 / reactor.userData.size.y
    inner.scale.setScalar(k)
    return { inner, materials: own(inner) }
  }
  return { walker, drone, relay }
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

export function createEnemies(scene, world, assets) {
  const list = [],
    shots = [],
    models = library(assets)
  const flash = new T.Color(0.5, 0.08, 0.04)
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
    const rig = relay ? models.relay() : drone ? models.drone() : models.walker(stage)
    const model = new T.Group()
    const scale = boss ? 3.6 + stage * 0.3 : 1
    // The group origin sits at the unit's centre of mass, as the AI expects.
    const height = relay ? 3.5 : drone ? 1.25 : 2 * scale
    rig.inner.position.y = relay ? -3.5 : drone ? 0 : -2
    model.add(rig.inner)
    model.scale.setScalar(scale)
    model.position.copy(pos)
    const base = world.surface(pos.x, pos.z, pos.y - (drone ? 0 : 1.5))
    model.position.y = relay ? base + height : max(pos.y, base + height)
    const lens = new T.Sprite(aura)
    if (relay) lens.position.set(0, 0, 0)
    else if (drone) lens.position.set(0, 0, 1.9)
    else lens.position.set(0, 1.02 * SENTINEL - 2, 0.98 * SENTINEL)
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
      rig,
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
      last: model.position.clone(),
      pace: 0,
      poise: 0,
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
    if (!e.hitTime) for (const { m } of e.rig.materials) m.color.setRGB(2.4, 0.7, 0.55), m.emissive.copy(flash)
    e.hitTime = 0.066
    const react = e.rig.actions?.[damage > 40 ? 'hitHeavy' : 'hit']
    if (react && !e.charge) react.reset().setEffectiveWeight(e.boss ? 0.35 : 0.8).play()
    if (e.boss && e.hp / e.maxHp < 1 - e.phase / 3) {
      e.phase = e.hp / e.maxHp < 1 / 3 ? 3 : 2
      world.fx.ring(e.pos, PINK, 32, 0.7)
      world.fx.burst(e.pos, RED, 6)
      e.cool = min(e.cool, 0.4)
    }
    return false
  }

  function muzzle(e) {
    e.model.updateMatrixWorld(true)
    if (e.drone || e.relay) return from.set(0, 0, e.drone ? 2 : 0).applyMatrix4(e.model.matrixWorld)
    // Bosses fire from the back cannon; sentinels alternate shield-arm blasters.
    const bone = e.boss ? e.rig.cannon : e.rig.hands[e.count % 2]
    from.set(0, 0, e.boss ? 0.8 : 0.5)
    return from.applyMatrix4(bone.matrixWorld)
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
    e.rig.actions?.fire?.stop()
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
    e.rig.actions?.fire?.reset().setEffectiveWeight(1).play()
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
      const impact = p.y < world.surface(p.x, p.z, p.y)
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
    // Pass the feet height so units walk under elevated decks.
    const feet = p.y - e.height + 0.8
    const test = (x, z) => world.surface(x, z, feet) < feet
    if (!boss || flat > 24) {
      const margin = e.radius * 0.7
      const stepX = test(p.x + x * dt + Math.sign(x) * margin, p.z)
      const stepZ = test(p.x, p.z + z * dt + Math.sign(z) * margin)
      if (stepX && test(p.x + x * dt, p.z)) p.x += x * dt
      if (stepZ && test(p.x, p.z + z * dt)) p.z += z * dt
      if (drone && !e.tracking && (!stepX || !stepZ)) e.rise = 1
    }
    const ground = world.surface(p.x, p.z, feet) + e.height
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
    const yaw = Math.atan2(target.x - p.x, target.z - p.z)
    const turn = Math.atan2(Math.sin(yaw - e.model.rotation.y), Math.cos(yaw - e.model.rotation.y))
    e.model.rotation.set(0, e.model.rotation.y + turn * Math.min(1, dt * (boss ? 2.2 : 5)), 0)
    // Blend locomotion by real ground speed so feet stay planted.
    const moved = Math.hypot(p.x - e.last.x, p.z - e.last.z) / dt
    e.last.copy(p)
    e.pace += (clamp(moved / (3.4 * e.scale), 0, 1) - e.pace) * Math.min(1, dt * 6)
    const aim = e.charge ? 1 : 0
    e.poise += (aim - e.poise) * Math.min(1, dt * 8)
    const { actions } = e.rig
    actions.walk?.setEffectiveWeight(e.pace * (1 - e.poise * 0.6))
    actions.walk?.setEffectiveTimeScale(0.4 + e.pace * 0.9)
    actions.idle?.setEffectiveWeight((1 - e.pace) * (1 - e.poise))
    actions.aim?.setEffectiveWeight(e.poise)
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
        for (const { m, color, emissive } of e.rig.materials) m.color.copy(color), m.emissive.copy(emissive)
      }
      const d = e.pos.distanceTo(target)
      e.model.visible = e.shade.visible = d < 340
      if (e.rig.mixer && e.model.visible) e.rig.mixer.update(d < 120 || e.boss ? dt : dt * 0.5)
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
