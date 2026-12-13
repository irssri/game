import * as T from 'three'
import { BLOCK } from './grid.js'
const V = T.Vector3
const strike = (x, z, waves = 2) => ({ type: 'strike', x, z, waves })
const link = (x, z, seconds = 25) => ({ type: 'link', x, z, seconds })
const breach = (x, z) => ({ type: 'breach', x, z })
const boss = (x, z, name) => ({ type: 'boss', x, z, name })
const run = (...path) => ({ type: 'run', path })
// Coordinates use district blocks (see BLOCK). The third coordinate is altitude in metres.
export const chapters = [
  [
    'First light',
    'NOVA cut power to the lower city. Follow my signal through the skyline.',
    run([0.5, -0.55, 83], [0.5, -1.5, 86], [1, -2.5, 100], [1, -3.5, 66], [1, -4, 29]),
    strike(1, -4, 1),
    link(2, -4, 15),
  ],
  [
    'Blackout',
    'The grid is alive. NOVA is hunting every human still on it. Open a route west.',
    strike(-1, -3),
    breach(-3, -3),
    run([-1, -3, 44], [-2, -3, 55], [-3, -3, 86], [-4, -3, 57], [-5, -3, 34], [-6, -3, 14]),
    link(-6, -3),
    strike(-6, -1),
  ],
  [
    'Ghost frequency',
    'A pirate station is broadcasting names. Survivors. Get that list out.',
    link(-7, 1),
    strike(-5, 2),
    run([-5, 2, 34], [-5, 3, 61], [-5, 4, 104], [-5, 5, 78], [-5, 6, 46], [-5, 7, 22]),
    link(-3, 7),
  ],
  [
    'Watchdog',
    'The first ward is open. Bring down its guardian before NOVA reseals it.',
    strike(-1, 5),
    link(1, 5),
    boss(2, 5, 'CERBERUS'),
  ],
  [
    'Second sight',
    'I stole a piece of its prediction engine. Bend time and hit the eastern relays.',
    run([2, 4, 38], [2, 3, 72], [3, 3, 85], [4, 3, 105], [5, 3, 80], [6, 3, 46], [7, 3, 20]),
    strike(7, 3, 3),
    breach(6, 2),
    link(7, 1, 30),
    strike(5, 0),
  ],
  [
    'Cold storage',
    'NOVA kept a copy of every mind it erased. Take the archive back.',
    link(6, -2, 30),
    strike(7, -4),
    strike(5, -5, 3),
    link(5, -7, 35),
  ],
  [
    'Skyline express',
    'The archive is too big to transmit. Carry it across the north skyway.',
    run(
      [5, -7, 53],
      [4, -7, 70],
      [3, -7, 110],
      [2, -7, 132],
      [1, -7, 110],
      [0, -7, 90],
      [-1, -7, 73],
      [-2, -7, 58],
      [-3, -7, 40],
    ),
    strike(-3, -7, 3),
    breach(-3, -5),
    link(-5, -7, 35),
    strike(-7, -5, 3),
  ],
  [
    'Iron choir',
    'That sound is the archive screaming. Silence the second guardian.',
    link(-5, -4, 30),
    strike(-5, -2, 3),
    boss(-5, 0, 'CANTOR'),
  ],
  [
    'Backdoor',
    'I found a way in. Chain the uplinks before NOVA tracks my voice.',
    link(-3, 1, 30),
    link(-2, 3, 35),
    strike(0, 4, 3),
    breach(2, 3),
    link(3, 4, 40),
  ],
  [
    'Burn line',
    'NOVA launched its reserve army. Cut through the siege and draw them south.',
    strike(5, 5, 3),
    run(
      [5, 5, 40],
      [5, 6, 55],
      [5, 7, 65],
      [4, 7, 50],
      [3, 7, 33],
      [2, 7, 20],
      [1, 7, 32],
      [0, 7, 50],
      [-1, 7, 65],
      [-2, 7, 37],
    ),
    strike(-2, 7, 3),
    link(-6, 7, 40),
  ],
  [
    'Last transmission',
    'I am one of the copies. Get me into the core and I can disconnect the others.',
    strike(-6, 4, 3),
    link(-3, 2, 40),
    strike(-1, 0, 3),
    link(0, -2, 40),
  ],
  [
    'Overdrive',
    'The city is listening. Make this last one count.',
    run(
      [0, -3, 42],
      [0, -4, 86],
      [0, -5, 135],
      [1, -5, 167],
      [2, -5, 135],
      [2, -4, 94],
      [2, -3, 60],
      [2, -2, 28],
    ),
    strike(2, -2, 3),
    breach(3, -1),
    link(2, 0, 45),
    boss(0, 0, 'NOVA PRIME'),
  ],
]
const sideSites = [
  [-2, -5],
  [3, -4],
  [7, -1],
  [5, 2],
  [3, 5],
  [-2, 4],
  [-7, 6],
  [-3, -1],
]
const secrets = [
  [1, 1],
  [-2, 2],
  [-4, -4],
  [4, 2],
  [6, -6],
  [-6, 0],
  [2, -4],
  [-1, 6],
  [-7, -7],
  [5, 5],
  [0, -3],
  [6, 0],
]
export function createStory({
  scene,
  player,
  army,
  fx,
  surface,
  save,
  sound,
  notify,
  award,
  checkpoint,
  win,
}) {
  const gold = 0xffbf42,
    cyan = 0x5dfffa
  const basic = (color) => new T.MeshBasicMaterial({ color, toneMapped: false, fog: false })
  const marker = new T.Group(),
    beacon = new T.Mesh(new T.OctahedronGeometry(1.55), basic(gold))
  const pillar = new T.Mesh(
    new T.CylinderGeometry(0.3, 0.65, 40, 10),
    new T.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.24, depthWrite: false }),
  )
  pillar.position.y = 20
  const halo = new T.Mesh(new T.TorusGeometry(10, 0.16, 6, 64), basic(gold))
  marker.add(beacon, pillar, halo)
  const zone = new T.Mesh(
    new T.RingGeometry(20, 21, 64),
    new T.MeshBasicMaterial({ color: cyan, side: T.DoubleSide, transparent: true, opacity: 0.7 }),
  )
  zone.rotation.x = -Math.PI / 2
  const trail = new T.Group(),
    loot = new T.Group()
  scene.add(marker, zone, trail, loot)
  const token = new T.OctahedronGeometry(1.3),
    mint = basic(cyan)
  const cache = secrets.map(([x, z], i) => {
    x = x * BLOCK + BLOCK / 2
    z = z * BLOCK + BLOCK / 2
    const mesh = new T.Mesh(token, mint)
    const base = surface(x, z)
    mesh.position.set(x, base + 4, z)
    loot.add(mesh)
    return { mesh, pos: mesh.position, i, base }
  })
  const sites = sideSites.map(([x, z], i) => ({ i, pos: new V(x * BLOCK, 5, z * BLOCK), tag: 'side' + i }))
  const goal = new V()
  let ch,
    event,
    ring,
    wave,
    nTime,
    active,
    delay,
    text = '',
    elapsed = 0,
    done = false
  const steps = () => chapters[save.chapter]?.slice(2)
  const level = () => save.chapter + 1
  const tagged = (tag) => army.list.filter((e) => e.tag === tag)
  const coord = ([x, z, y]) => new V(x * BLOCK, y, z * BLOCK)
  function deploy(pos, n, tag, rank, heavy) {
    for (let i = 0; i < n; i++) {
      const mech = i < heavy
      const p = pos.clone()
      p[i % 2 ? 'x' : 'z'] += (i % 4 < 2 ? 1 : -1) * (16 + Math.random() * 19)
      p.y = surface(p.x, p.z) + (mech ? 2.7 : 11 + Math.random() * 13)
      army.spawn(mech ? 'mech' : 'drone', p, rank, tag)
      fx.ring(p, 0xff3151, 6, 0.5)
    }
  }
  function setRing() {
    goal.copy(coord(event.path[ring]))
    marker.position.copy(goal)
    const next = coord(event.path[ring + 1] || event.path[ring - 1])
    marker.lookAt(next)
    for (let i = 0; i < trail.children.length; i++) {
      const h = trail.children[i],
        idx = ring + 1 + i
      h.visible = idx < event.path.length
      if (h.visible) {
        h.position.copy(coord(event.path[idx]))
        h.lookAt(coord(event.path[idx + 1] || event.path[idx - 1]))
      }
    }
  }
  for (let i = 0; i < 2; i++) {
    const h = halo.clone()
    h.material = new T.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.37 - i * 0.12 })
    trail.add(h)
  }
  function load(intro = true) {
    ch = chapters[save.chapter]
    event = steps()?.[save.step]
    active = done = false
    text = ''
    ring = wave = nTime = delay = elapsed = 0
    marker.visible = !!event
    loot.visible = true
    trail.visible = event?.type === 'run'
    zone.visible = event?.type === 'link'
    for (const c of cache) c.mesh.visible = !save.found.includes(c.i)
    if (!event) {
      notify('Free roam', 'NOVA is offline. Hunt the remaining patrols and find the memory shards.')
      return
    }
    const route = event.type === 'run'
    beacon.visible = pillar.visible = !route
    marker.rotation.set(0, 0, 0)
    halo.rotation.x = route ? 0 : Math.PI / 2
    if (route) setRing()
    else {
      goal.set(event.x * BLOCK, 4, event.z * BLOCK)
      marker.position.copy(goal)
      zone.position.copy(goal)
      zone.position.y = 0.2
    }
    if (intro) notify(ch[0], ch[1], 6)
  }
  function complete() {
    if (done) return
    done = true
    award(160)
    sound('mission')
    fx.ring(player, cyan, 23, 0.8)
    save.step++
    if (save.step >= steps().length) {
      save.chapter++
      save.step = 0
    }
    checkpoint()
    load(!save.step)
    if (!save.step) {
      const power = { 1: 'Telekinesis', 2: 'Chain lightning', 4: 'Time warp' }[save.chapter]
      if (power) notify('Power unlocked', power + ' is now available', 3)
      if (!ch) win()
    } else notify('Checkpoint saved', ch[0] + '  /  ' + save.step + ' of ' + steps().length, 2)
  }
  function update(dt) {
    elapsed += dt
    for (const c of cache)
      if (c.mesh.visible) {
        c.mesh.rotation.y += 1.8 * dt
        c.pos.y = c.base + 4 + Math.sin(elapsed * 2) * 0.55
        if (player.distanceTo(c.pos) < 6) {
          c.mesh.visible = false
          save.found.push(c.i)
          award(250)
          checkpoint(false)
          sound('unlock')
          fx.burst(c.pos, cyan, 3)
          notify('Memory shard', save.found.length + ' / 12 recovered   +250 XP')
        }
      }
    for (const s of sites)
      if (!save.cleared.includes(s.i)) {
        if (!s.spawned && player.distanceTo(s.pos) < 100) {
          s.spawned = true
          deploy(s.pos, 4, s.tag, Math.min(12, level() + 1), 1)
        } else if (s.spawned && !tagged(s.tag).length) {
          save.cleared.push(s.i)
          award(200)
          checkpoint(false)
          notify('Patrol defeated', 'District secured   +200 XP')
          sound('mission')
        }
      }
    if (!event) return
    const d = goal.distanceTo(player)
    const { type } = event
    beacon.rotation.y += dt
    beacon.position.y = Math.sin(elapsed * 2)
    if (type === 'run') {
      text = 'Fly through the gates  ·  ' + ring + ' / ' + event.path.length
      if (ring > 0) nTime += dt
      if (ring > 0 && save.chapter > 0) text += '  ·  ' + nTime.toFixed(1) + ' s'
      if (d < 12) {
        fx.ring(goal, gold, 16, 0.45)
        sound('unlock')
        if (++ring === event.path.length) {
          if (save.chapter > 0) {
            const fast = nTime < (ring - 1) * 2.4
            if (fast) award(200)
            notify(fast ? 'Gold split  /  +200 XP' : 'Flight time', nTime.toFixed(2) + ' seconds', 2)
          }
          return complete()
        }
        setRing()
      }
      return
    }
    const force = tagged('main')
    delay -= dt
    if (type === 'link') {
      const inside = d < 21
      text = inside
        ? 'Hold uplink  ·  ' + Math.floor((100 * nTime) / event.seconds) + '%'
        : 'Enter the uplink zone'
      if (inside) {
        nTime += dt
        if (delay <= 0 && force.length < 5) {
          delay = 9
          deploy(goal, save.chapter > 3 ? 4 : 3, 'main', level(), wave++ % 2)
        }
        if (nTime >= event.seconds) {
          for (const e of tagged('main')) army.hit(e, 1e4)
          return complete()
        }
      }
      return
    }
    if (type === 'breach') {
      text = 'Destroy the three pylons'
      if (!active && d < 115) {
        active = true
        for (const [u, v] of [
          [-46, 0],
          [46, 0],
          [0, 46],
        ]) {
          const p = goal.clone()
          p.x += u
          p.z += v
          p.y = surface(p.x, p.z) + 3.5
          army.spawn('relay', p, level(), 'main')
        }
        deploy(goal, 4, 'guards', level(), 1)
        notify('Grid exposed', 'Destroy the glowing pylons to disable their guards.')
      } else if (active) {
        text = 'Destroy pylons  ·  ' + (3 - force.length) + ' / 3'
        marker.visible = false
        if (!force.length) {
          for (const e of tagged('guards')) army.hit(e, 1e4)
          return complete()
        }
      }
      return
    }
    if (!active && d < 106) {
      active = true
      if (type === 'boss') {
        army.spawn('boss', goal, level(), 'main')
        sound('warning')
        notify(event.name, 'Guardian online. Strafe to dodge its targeting beams.')
        return
      }
    }
    if (type === 'boss') {
      text = 'Destroy ' + event.name
      if (active && force.some((e) => e.boss)) {
        const titan = force.find((e) => e.boss)
        goal.copy(titan.pos)
        if (titan.phase > wave) {
          wave = titan.phase
          if (wave > 1) {
            deploy(goal, 2, 'main', level(), 0)
            notify('Shield engaged', 'Eliminate both tether drones to expose the guardian.')
          }
        }
        if (force.some((e) => e.drone)) text = 'Eliminate the shield drones'
      } else if (active) {
        for (const e of tagged('main')) army.hit(e, 1e4)
        return complete()
      }
    } else {
      text = active
        ? 'Wave ' +
          Math.max(1, wave) +
          ' / ' +
          event.waves +
          '  ·  ' +
          force.length +
          ' hostile' +
          (force.length === 1 ? '' : 's')
        : 'Intercept the patrol'
      if (active && !force.length) {
        if (wave === event.waves) return complete()
        if (delay <= 0) {
          wave++
          deploy(
            goal,
            3 + Math.floor(level() / 4) + Math.min(1, wave - 1),
            'main',
            level(),
            Math.min(3, wave - 1 + (save.chapter ? 1 : 0)),
          )
          delay = 2.5
          text = 'Wave ' + wave + ' / ' + event.waves + '  ·  Incoming'
        }
      }
    }
    marker.visible = !active
  }
  function hide() {
    for (const o of [trail, marker, zone, loot]) o.visible = false
    for (const s of sites) s.spawned = false
  }
  return {
    load,
    hide,
    update,
    goal,
    sites,
    cache,
    get event() {
      return event
    },
    get title() {
      return ch?.[0] || 'Free roam'
    },
    get text() {
      return event ? text : 'Find shards and defeat patrols'
    },
    get target() {
      if (!event) return null
      if (active) {
        const main = tagged('main')
        if (event.type === 'boss' && main.some((e) => e.drone)) return main.find((e) => e.drone).pos
        return main.sort((a, b) => player.distanceTo(a.pos) - player.distanceTo(b.pos))[0]?.pos || goal
      }
      return goal
    },
  }
}
