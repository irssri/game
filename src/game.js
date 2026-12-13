import * as T from 'three'
import { createEnemies } from './enemies'
import { createStory } from './story'
import { createInput, guide, skills } from './input'
import { createHud } from './hud'
import { BLOCK, LIMIT } from './district'

const V = T.Vector3,
  { clamp, damp } = T.MathUtils
const red = 0xff482a,
  blue = 0x42ecff
const file = 'overdrive.save.1'
let origin = [0, 0, 0]
const blank = () => ({
  xp: 0,
  chapter: 0,
  step: 0,
  kills: 0,
  cleared: [],
  found: [],
  point: origin.slice(),
  time: 0,
})

function collision(city) {
  const blocks = new Map()
  const index = (x, z) => Math.floor(x / BLOCK) * 1000 + Math.floor(z / BLOCK)
  // Register each box in every grid cell it overlaps.
  for (const b of city.buildings)
    for (let x = Math.floor((b.x - b.w / 2) / BLOCK); x <= Math.floor((b.x + b.w / 2) / BLOCK); x++)
      for (let z = Math.floor((b.z - b.d / 2) / BLOCK); z <= Math.floor((b.z + b.d / 2) / BLOCK); z++) {
        const key = x * 1000 + z
        if (!blocks.has(key)) blocks.set(key, [])
        blocks.get(key).push(b)
      }
  // Sample the roof under the pilot, allowing travel underneath elevated roads.
  function surface(x, z, y = Infinity, margin = 0.36) {
    let h = 0
    const buildings = blocks.get(index(x, z))
    if (buildings)
      for (const b of buildings) {
        // Skybridges can be passed underneath.
        if (b.y0 && y < b.y0 - 0.2) continue
        if (Math.abs(x - b.x) <= b.w * 0.5 + margin && Math.abs(z - b.z) <= b.d * 0.5 + margin)
          h = Math.max(h, b.h)
      }
    return h
  }
  function visible(a, b) {
    const steps = Math.ceil(a.distanceTo(b) / 3)
    for (let i = 1; i < steps; i++) {
      const u = i / steps,
        x = a.x + (b.x - a.x) * u,
        z = a.z + (b.z - a.z) * u,
        y = a.y + (b.y - a.y) * u
      if (surface(x, z, y, 0) > y) return false
    }
    return true
  }
  return { surface, visible }
}

export function createGame(env) {
  const { scene, camera, hero, player, fx, city, mobile, settings, sound, show } = env
  const { surface, visible } = collision(city)
  origin = city.start.toArray()
  const input = createInput(env)
  let saved = false
  const save = blank()
  try {
    const data = JSON.parse(localStorage.getItem(file))
    if (data?.point) {
      Object.assign(save, data)
      saved = true
    }
  } catch {}
  const army = createEnemies(scene, { player, surface, visible, hurt, kill, fx, sound }, env.assets)
  const story = createStory({
    scene,
    player,
    army,
    fx,
    surface,
    save,
    sound,
    notify: (...a) => hud.notify(...a),
    award,
    checkpoint,
    win,
  })
  const hud = createHud(env, army, save, story, input)
  story.hide()
  const speed = new V(),
    forward = new V(),
    right = new V(),
    aim = new V(),
    chest = new V()
  const cool = {}
  let yaw,
    pitch,
    hp,
    hitTime,
    invulnerable,
    shoot,
    impact,
    flying,
    grounded,
    boost,
    diving,
    warp,
    held,
    grabTime,
    shake
  let finish = 0
  let sonic = 0,
    fast = false
  let target, fireTimer, flightTime, jumpTime, death, cinema, chapterTime
  const rank = () => Math.floor(save.xp / 600) + 1
  const maxHp = () => 100 + Math.min(150, (rank() - 1) * 5)
  const power = () => 1 + Math.min(1, (rank() - 1) * 0.03)
  function checkpoint(position = true) {
    if (position) save.point = player.toArray()
    saved = true
    try {
      localStorage.setItem(file, JSON.stringify(save))
    } catch {}
  }
  function win() {
    sound('unlock')
    finish = 1.1
  }
  function start() {
    end()
    player.fromArray(save.point)
    player.y = Math.max(player.y, surface(player.x, player.z, player.y))
    hp = maxHp()
    speed.set(0, 0, 0)
    target = held = null
    hitTime =
      death =
      fireTimer =
      shoot =
      impact =
      warp =
      shake =
      grabTime =
      flightTime =
      jumpTime =
      cinema =
      chapterTime =
        0
    invulnerable = 2
    for (const [key] of skills) cool[key] = 0
    grounded = player.y < surface(player.x, player.z, player.y) + 0.15
    flying = !grounded
    finish = 0
    sonic = 0
    fast = boost = diving = false
    hud.reset()
    story.load(save.step === 0)
    const dir = story.goal.clone().sub(player)
    yaw = story.event ? Math.atan2(dir.x, -dir.z) : 0
    pitch = story.event ? clamp(Math.atan2(dir.y, Math.hypot(dir.x, dir.z)), -0.48, 0.38) : -0.14
    camera.fov = 63
    hero.root.rotation.y = -yaw
    checkpoint()
  }
  function end() {
    input.release()
    if (held) {
      held.held = false
      held = null
    }
    story.hide()
    army.clear()
    hero.root.visible = true
  }
  // A single projected contact shadow instead of a full-scene shadow map.
  const disc = document.createElement('canvas')
  disc.width = disc.height = 128
  const ctx = disc.getContext('2d')
  const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 64)
  gradient.addColorStop(0, '#02030a')
  gradient.addColorStop(0.45, '#030511aa')
  gradient.addColorStop(1, '#00000000')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1.85, 1.32),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(disc), transparent: true, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  scene.add(shadow)
  function shade() {
    const h = surface(player.x, player.z, player.y)
    shadow.position.set(player.x, h + 0.065, player.z + 0.07)
    shadow.material.opacity = clamp(1 - (player.y - h) / 18, 0, 1)
    shadow.visible = shadow.material.opacity > 0
  }
  function reset() {
    end()
    saved = false
    Object.assign(save, blank())
    try {
      localStorage.removeItem(file)
    } catch {}
  }
  function hurt(amount, from) {
    if (invulnerable > 0 || death > 0) return
    hp = Math.max(0, hp - amount)
    hitTime = 5
    invulnerable = 0.23
    shake = 0.17
    sound('hurt')
    fx.burst(chest, red, 1.2)
    if (!hp) {
      death = 1.35
      fx.ring(chest, red, 12, 0.54)
      sound('death')
    }
  }
  function award(xp) {
    const old = rank()
    save.xp += xp
    if (rank() > old) {
      hp = maxHp()
      hud.notify(
        'Level ' + rank(),
        rank() > 34 ? 'Health restored' : 'Health restored  /  Power +3%',
        1.8,
      )
      sound('unlock')
    }
  }
  function kill(e) {
    save.kills++
    award(e.boss ? 400 : e.drone ? 24 : 60)
    if (e.boss) {
      cinema = 1.3
      shake = 0.46
      fx.ring(e.pos, red, 70, 0.68)
      for (let i = 0; i < 5; i++)
        fx.burst(e.pos.clone().addScaledVector(new V().randomDirection(), 12), i % 2 ? blue : red, 9)
    }
    if (held === e) held = null
  }
  function area(pos, r, damage, knock = 54) {
    for (const e of [...army.list]) {
      const dist = e.pos.distanceTo(pos)
      if (dist < r + e.radius && visible(pos, e.pos)) {
        const v = e.pos.clone().sub(pos).normalize().multiplyScalar(knock)
        v.y += 14
        army.hit(e, damage * power(), v)
      }
    }
    fx.smash(pos, r * 0.76)
    city.scar(pos, r * 0.39)
  }
  fx.surface = surface
  fx.focus = player
  fx.collides = (p, r) => army.list.some((e) => e.pos.distanceTo(p) < r + e.radius)
  fx.onImpact = (p, r) => {
    area(p, Math.max(r, 10), 190)
    sound('boom')
    fx.ring(p, red, 13, 0.4)
  }
  function wave(bigger) {
    const pos = player.clone()
    pos.y += 1.2
    const r = bigger ? 35 : 24
    fx.burst(pos, red, 5)
    fx.ring(pos, red, r, 0.55)
    fx.ring(pos, 0xffde8f, r * 0.75, 0.36)
    area(pos, r, bigger ? 185 : 105, 92)
    invulnerable = 0.65
    impact = 1
    shake = 0.33
    sound(bigger ? 'land' : 'wave')
  }
  function takeoff() {
    flying = true
    grounded = false
    diving = false
    speed.y = 10
    fx.ring(player, blue, 6, 0.34)
    sound('launch')
  }
  function move(dt, { tap, held: k, x, z }) {
    if (tap.fly && !diving) {
      if (flying) flying = false
      else takeoff()
    }
    if (tap.up && grounded && !flying) {
      speed.y = 14
      grounded = false
    }
    jumpTime = k.up ? jumpTime + dt : 0
    if (jumpTime > 0.36 && !flying && !diving) takeoff()
    if (tap.slam && cool.slam <= 0 && !diving) {
      cool.slam = 4.5
      if (player.y > surface(player.x, player.z, player.y) + 1.4) {
        diving = true
        flying = false
        speed.set(0, -72, 0)
        sound('launch')
      } else wave(false)
    }
    const previous = boost
    boost = !!k.boost && !diving
    if (boost && !previous && flying) {
      invulnerable = 0.35
      sound('boost')
      fx.ring(player, blue, 10, 0.35)
    }
    // Sustained boost above the skyline breaks the sound barrier.
    sonic = flying && boost && player.y >= 150 ? sonic + dt : 0
    if (!fast && sonic > 1.3) {
      sound('boom')
      fx.ring(player, blue, 90, 0.52)
      shake = 0.19
    }
    fast = sonic > 1.3
    const v = new V().addScaledVector(right, x).addScaledVector(flying ? aim : forward, z)
    if (flying) {
      v.y += (k.up ? 1 : 0) - (k.down ? 1 : 0)
      if (boost && !x && !z && !k.up && !k.down) v.copy(aim)
    }
    v.clampLength(0, 1).multiplyScalar(flying ? (fast ? 150 : boost ? 56 : 24) : boost ? 13 : 7.5)
    if (
      !fast &&
      settings.guide &&
      story.event?.type === 'run' &&
      flying &&
      (z > 0.65 || (boost && !z)) &&
      Math.abs(x) < 0.28 &&
      !k.up &&
      !k.down
    ) {
      const to = story.goal.clone().sub(player)
      const distance = to.length()
      if (distance < 120 && to.normalize().dot(aim) > 0.7) {
        // Bend toward a gate while the player is already steering down its approach.
        const bearing = Math.atan2(to.x, -to.z)
        const diff = bearing - yaw
        yaw += Math.atan2(Math.sin(diff), Math.cos(diff)) * Math.min(1, dt * 3)
        pitch = damp(pitch, Math.asin(to.y), 3, dt)
        v.copy(to).multiplyScalar(boost ? 56 : 24)
      }
    }
    if (!diving) {
      speed.x = damp(speed.x, v.x, 14, dt)
      speed.z = damp(speed.z, v.z, 14, dt)
      speed.y = flying ? damp(speed.y, v.y, 12, dt) : Math.max(-64, speed.y - 34 * dt)
    }
    const parts = Math.ceil(Math.max(1, (speed.length() * dt) / 3))
    for (let i = 0; i < parts; i++)
      for (const a of ['x', 'z']) {
        const next = clamp(player[a] + (speed[a] * dt) / parts, -LIMIT, LIMIT)
        const h = a === 'x' ? surface(next, player.z, player.y) : surface(player.x, next, player.y)
        if (h <= player.y + 0.46) player[a] = next
        else if (flying && Math.abs(speed[a]) > 4) {
          // Glide up the facade when boosting into a tower.
          speed.y = Math.max(speed.y, boost ? 55 : 20)
          if (boost && Math.random() < 0.24) fx.burst(chest, blue, 0.32)
        } else speed[a] = 0
      }
    const floor = surface(player.x, player.z, player.y)
    player.y = clamp(player.y + speed.y * dt, floor, 240)
    grounded = player.y <= floor + 0.01
    if (grounded) {
      if (diving || (!flying && speed.y < -27)) wave(true)
      diving = false
      if (k.down) flying = false
      if (flying) {
        player.y = floor + 0.35
        grounded = false
      }
      speed.y = 0
    }
    if (flying && speed.length() > 15) {
      flightTime += dt
      for (const side of [-0.22, 0.22]) {
        const a = player.clone().addScaledVector(right, side)
        a.y += 0.84
        const b = a.clone().addScaledVector(speed, boost ? -0.13 : -0.056)
        fx.beam(a, b, boost ? 0x56e9ff : 0xff6024, boost ? 0.09 : 0.041, 0.1)
      }
      if (boost) {
        fx.smash(player, 3)
        if (Math.floor(flightTime * 5) !== Math.floor((flightTime - dt) * 5)) area(chest, 4, 60)
      }
    }
  }
  function choose(objects, range, threshold) {
    let nearest = null,
      best = -Infinity
    for (const e of objects) {
      if (e.held || e.active === false || e.ttl) continue
      const dir = e.pos.clone().sub(chest)
      const d = dir.length()
      if (d > range) continue
      const dot = dir.normalize().dot(aim)
      const score =
        dot - (e.shielded ? 0.44 : 0) + (0.26 * e.radius) / Math.max(d, 1) - (0.08 * d) / range
      if (
        dot > threshold - Math.min(0.65, (e.radius + 2) / d) &&
        score > best &&
        visible(chest, e.pos)
      ) {
        nearest = e
        best = score
      }
    }
    return nearest
  }
  function shootBlast() {
    const from = hero.muzzle(new V()).addScaledVector(aim, 0.45)
    const prop = !target && choose(fx.props, 110, 0.993)
    const to = (target || prop)?.pos.clone() || from.clone().addScaledVector(aim, 125)
    if (!target && !prop) {
      for (let i = 1; i <= 125; i += 1.4) {
        const p = from.clone().addScaledVector(aim, i)
        if (p.y < surface(p.x, p.z, p.y)) {
          to.copy(p)
          city.scar(to, 3.5)
          break
        }
      }
    }
    fx.beam(from, to, 0xff5630, 0.19, 0.115)
    fx.burst(to, red, target ? 1.32 : 0.84)
    fx.smash(to, 2.7)
    if (target) army.hit(target, 20 * power(), aim.clone().multiplyScalar(2))
    shoot = 1
    fireTimer = 0.185
    sound('blast')
  }
  function lightning() {
    let enemy = target || choose(army.list, 80, -1.01)
    if (!enemy) return
    cool.arc = 6.5
    sound('arc')
    let src = chest.clone()
    const visited = new Set()
    for (let i = 0; enemy && i < 6; i++) {
      visited.add(enemy)
      const dst = enemy.pos.clone()
      let a = src
      for (let j = 1; j <= 9; j++) {
        const b = src.clone().lerp(dst, j / 9)
        if (j < 9) b.addScaledVector(new V().randomDirection(), 1.65)
        fx.beam(a, b, blue, 0.24, 0.27)
        a = b
      }
      army.hit(enemy, (i ? 88 : 145) * power())
      src = dst
      enemy = army.list.find((e) => !visited.has(e) && e.pos.distanceTo(src) < 52 && visible(src, e.pos))
    }
  }
  function lift(dt, tap) {
    if (held) {
      grabTime -= dt
      const to = chest.clone().addScaledVector(aim, 7).addScaledVector(right, -2.4)
      to.y += 1.9
      if (visible(chest, to)) held.pos.lerp(to, 1 - Math.exp(-dt * 8))
      fx.beam(chest, held.pos, 0xcd71ff, 0.105, 0.09)
      if (tap.grab || grabTime <= 0) {
        const h = held
        const dir = target ? target.pos.clone().sub(h.pos).normalize() : aim.clone()
        h.held = false
        held = null
        cool.grab = 4
        sound('wave')
        if (h.type) {
          const end = target ? target.pos.clone() : h.pos.clone().addScaledVector(dir, 31)
          fx.beam(h.pos, end, 0xb869ff, 0.45, 0.24)
          if (!visible(h.pos, end)) end.copy(h.pos)
          h.pos.copy(end)
          area(end, 12, 185)
          fx.burst(end, 0xbf6aff, 5)
        } else fx.throwProp(h, dir.multiplyScalar(74))
      }
    } else if (tap.grab && cool.grab <= 0) {
      held =
        choose(
          army.list.filter((e) => !e.boss && !e.relay),
          47,
          0.44,
        ) || choose(fx.props, 45, 0.35)
      if (held) {
        held.held = true
        grabTime = 4
        sound('grab')
      } else hud.notify('Out of reach', 'Face a car, crate or smaller enemy within 45 m', 1.5)
    }
  }
  function cameraRig(dt) {
    const distance = boost && flying ? 8.8 : flying ? 6.4 : 4.4
    camera.fov = damp(camera.fov, cinema > 0 ? 49 : boost ? 82 : warp > 0 ? 56 : 64, 7, dt)
    camera.rotation.set(pitch, -yaw, 0)
    const pivot = player.clone()
    pivot.y += 1.62
    const offset = aim.clone().multiplyScalar(-distance).addScaledVector(right, flying ? 0.72 : 1.1)
    offset.addScaledVector(new V(0, 1, 0).applyQuaternion(camera.quaternion), flying ? 1.64 : 0.92)
    camera.position.copy(pivot)
    for (let i = 1; i <= 16; i++) {
      const p = pivot.clone().addScaledVector(offset, i / 16)
      if (p.y < surface(p.x, p.z, p.y, 0.18) + 0.19) break
      camera.position.copy(p)
    }
    hero.root.visible = camera.position.distanceTo(pivot) > 1.25
    if (settings.shake && shake > 0)
      camera.position.addScaledVector(new V().randomDirection(), shake * 0.45)
    camera.updateProjectionMatrix()
  }
  function step(dt) {
    const inp = input.read(dt)
    const { tap, held: k } = inp
    yaw += inp.yaw
    pitch = clamp(pitch - inp.pitch, -1.4, 1.32)
    forward.set(Math.sin(yaw), 0, -Math.cos(yaw))
    right.set(-forward.z, 0, forward.x)
    aim.copy(forward).multiplyScalar(Math.cos(pitch))
    aim.y = Math.sin(pitch)
    chest.copy(player)
    chest.y += 1.3
    save.time += dt
    chapterTime += dt
    for (const [key] of skills) cool[key] = Math.max(0, cool[key] - dt)
    shake = Math.max(0, shake - dt)
    invulnerable -= dt
    hitTime -= dt
    fireTimer -= dt
    shoot = Math.max(0, shoot - dt * 4.2)
    impact = Math.max(0, impact - dt * 1.7)
    warp -= dt
    cinema -= dt
    if (finish > 0) {
      finish -= dt
      if (finish <= 0) show('win')
    } else if (death > 0) {
      death -= dt
      if (death <= 0) show('dead')
    } else {
      if (hitTime <= 0) hp = Math.min(maxHp(), hp + dt * 10)
      if (tap.slow && save.chapter >= 4 && !cool.slow) {
        warp = 5
        cool.slow = 18
        sound('slow')
      }
      move(dt, inp)
      chest.copy(player)
      chest.y += 1.3
      target = choose(army.list, 130, mobile ? 0.73 : 0.89)
      if (save.chapter >= 1) lift(dt, tap)
      if (save.chapter >= 2 && tap.arc && cool.arc <= 0) lightning()
      if ((k.fire || tap.fire) && fireTimer <= 0 && !diving) shootBlast()
      story.update(dt)
    }
    const slow = warp > 0 || cinema > 0 || death > 0
    army.update(slow ? dt * 0.2 : dt)
    fx.update(slow ? dt * 0.47 : dt)
    const face =
      !flying && !shoot && speed.x ** 2 + speed.z ** 2 > 1 ? Math.atan2(-speed.x, -speed.z) : -yaw
    const diff = face - hero.root.rotation.y
    hero.root.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff)) * Math.min(1, dt * 17)
    hero.update({
      t: save.time,
      dt,
      speed: speed.length(),
      flying,
      boost,
      grounded,
      shoot,
      slam: diving || death ? 1 : impact,
      pitch,
      vy: speed.y,
    })
    cameraRig(dt)
    const combat = army.list.some((e) => e.tracking && player.distanceTo(e.pos) < 130)
    let hint = ''
    if (fast) hint = 'MACH 1  /  ' + Math.round(speed.length() * 3.6) + ' KM/H'
    else if (held) hint = mobile ? 'Tap Lift again to throw' : 'E   /   Throw'
    else if (combat && save.chapter === 0)
      hint = mobile ? 'Hold Blast to fire' : 'Hold click or J to fire   ·   Q  Impact'
    else if (!save.chapter && chapterTime < 35)
      hint = mobile
        ? flying
          ? 'Swipe to steer  ·  ↑ / ↓ Height'
          : 'Tap Fly to launch'
        : flying
          ? 'WASD   Move     /     Space   Rise     /     C   Dive     /     Shift   Boost'
          : 'F   Launch     /     WASD   Move     /     Mouse   Look'
    else if (player.y >= 239 || Math.max(Math.abs(player.x), Math.abs(player.z)) >= LIMIT - 1)
      hint = 'District perimeter'
    hud.update(dt, {
      yaw,
      target,
      level: rank(),
      hp,
      maxHp: maxHp(),
      cool,
      slow,
      flying,
      held,
      speed: speed.length(),
      damage: clamp((hitTime - 4.42) * 1.55, 0, 1),
      hint,
    })
    return { combat, boost, flight: flying, slow, fast }
  }
  function stats() {
    return (
      '<p>' +
      story.title +
      ' &nbsp; / &nbsp; Level ' +
      rank() +
      ' &nbsp; / &nbsp; ' +
      save.kills +
      ' kills<br>' +
      save.found.length +
      ' of 12 shards &nbsp; / &nbsp; ' +
      save.cleared.length +
      ' of 8 patrols defeated</p>'
    )
  }
  if (import.meta.env.DEV)
    window.__army = {
      army,
      player,
      V,
      look(y, p) {
        yaw = y
        pitch = p
      },
    }
  return {
    shade,
    step,
    start,
    retry: start,
    end,
    reset,
    stats,
    guide: guide(mobile),
    lock: input.lock,
    release: input.release,
    get time() {
      return save.time
    },
    get saved() {
      return saved
    },
  }
}
