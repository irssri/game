import * as T from 'three'
import { BLOCK, HALF, AVENUE, AVENUE_X, DECK } from './grid.js'

const V = T.Vector3
const random = Math.random
const zero = () => 0
const orange = 0xff5017

function batch(scene, geometry, material, max) {
  const mesh = new T.InstancedMesh(geometry, material, max)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.count = 0
  scene.add(mesh)
  return mesh
}

// Bake every sub-mesh of a library prop into an instanced batch so a whole
// street of vehicles renders in a handful of shadowed draws.
function instancedProp(scene, prop, scale, max) {
  const parts = []
  prop.updateMatrixWorld(true)
  const lift = new T.Matrix4().makeTranslation(0, (-prop.userData.size.y * scale) / 2, 0)
  const s = new T.Matrix4().makeScale(scale, scale, scale)
  prop.traverse((o) => {
    if (!o.isMesh) return
    const geometry = o.geometry.clone().applyMatrix4(lift.clone().multiply(s).multiply(o.matrixWorld))
    const mesh = new T.InstancedMesh(geometry, o.material, max)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    mesh.count = 0
    scene.add(mesh)
    parts.push(mesh)
  })
  return {
    height: prop.userData.size.y * scale,
    radius: (Math.max(prop.userData.size.x, prop.userData.size.z) * scale) / 2,
    count: 0,
    set(matrix) {
      if (this.count >= max) return
      for (const m of parts) m.setMatrixAt(this.count, matrix)
      this.count++
    },
    end() {
      for (const m of parts) {
        m.count = this.count
        m.instanceMatrix.needsUpdate = true
      }
      this.count = 0
    },
  }
}

function createTraffic(scene, fx, assets) {
  const cars = [],
    crates = []
  const tmp = new T.Object3D()
  const carScale = 2.5 / assets.props.car.userData.size.x
  const carModel = instancedProp(scene, assets.props.car, carScale, 48)
  const carFar = instancedProp(scene, assets.props.carLow, carScale, 240)
  const crateModel = instancedProp(scene, assets.props.crateTall, 1.7 / assets.props.crateTall.userData.size.x, 120)
  const hover = 0.02
  const make = (pos, radius) => ({
    pos,
    radius,
    held: false,
    active: true,
    home: pos.clone(),
    velocity: new V(),
    ttl: 0,
    cooldown: 0,
    yaw: 0,
    tilt: 0,
  })
  const span = 2 * HALF * BLOCK
  const lane = (axis, sign, x, deck, gap, offset) => {
    for (let j = 0; j < span; j += gap) {
      const p = make(new V(0, carModel.height / 2 + hover + deck, 0), carModel.radius)
      p.axis = axis
      p.sign = sign
      p.lane = x
      p.deck = deck
      p.start = j + offset
      p.speed = (9 + random() * 4) * (deck ? 1.6 : 1)
      p.yaw = Math.atan2(axis ? 0 : sign, axis ? sign : 0)
      cars.push(p)
    }
  }
  // Meridian Avenue: two lanes each way at street level, two on the expressway.
  const W0 = AVENUE * BLOCK - 6 + 9
  for (const [x, sign] of [
    [W0 + 5.25, 1],
    [W0 + 8.75, 1],
    [AVENUE_X + 1.5 + 3.5 + 1.75, -1],
    [AVENUE_X + 1.5 + 1.75, -1],
  ])
    lane(0, sign, x, 0, 55 + random() * 30, random() * 50)
  for (const [x, sign] of [
    [AVENUE_X - 3.5, 1],
    [AVENUE_X + 3.5, -1],
  ])
    lane(0, sign, x, DECK.top, 45 + random() * 20, random() * 40)
  for (let axis = 0; axis < 2; axis++)
    for (let i = -HALF + 1; i < HALF; i++) {
      if (axis === 0 && (i === AVENUE || i === AVENUE + 1)) continue
      for (const sign of [-1, 1]) {
        const lane = i * BLOCK + sign * (axis ? -1 : 1) * 1.75
        const gap = Math.abs(i) % 3 === 0 ? 70 : 125
        const phase = ((i * 37 + sign * 19 + axis * 53) % gap + gap) % gap
        for (let j = 0; j < span; j += gap) {
          const p = make(new V(0, carModel.height / 2 + hover, 0), carModel.radius)
          p.axis = axis
          p.sign = sign
          p.lane = lane
          p.start = j + phase
          p.speed = 9 + random() * 4
          p.yaw = Math.atan2(axis ? 0 : sign, axis ? sign : 0)
          cars.push(p)
        }
      }
      for (let j = -HALF; j < HALF; j++) {
        if ((j + 2 * i + axis * 5) % 3 || (axis === 1 && j === AVENUE)) continue
        const x = i * BLOCK + (random() > 0.5 ? 4.6 : -4.6)
        const z = j * BLOCK + 9 + random() * 12
        const p = make(new V(axis ? z : x, crateModel.height / 2 + 0.16, axis ? x : z), crateModel.radius)
        p.yaw = random() * 0.6 - 0.3
        crates.push(p)
      }
    }
  fx.props = [...cars, ...crates]
  // Soft contact shadow plus head and tail light spill under each vehicle.
  const pools = batch(
    scene,
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
      varying vec2 v;
      varying float fade;
      void main(){
        v=uv*2.-1.;
        vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
        fade=1.-smoothstep(40.,200.,-p.z);
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `
      varying vec2 v;
      varying float fade;
      void main(){
        vec2 q=v*vec2(1.7,1.25);
        float a=(1.-smoothstep(.2,1.,length(q)))*.55;
        vec3 tint=vec3(.01,.012,.02);
        vec2 light=vec2(abs(v.x)-.3,abs(v.y)-.62)*vec2(2.6,1.6);
        float glow=pow(1.-smoothstep(0.,1.,length(light)),2.);
        tint=mix(tint,v.y<0.?vec3(.55,.8,1.):vec3(1.,.1,.12),sqrt(glow));
        a=max(a,glow*.7);
        gl_FragColor=vec4(tint,a*fade);
      }`,
    }),
    cars.length,
  )

  function breakProp(p) {
    p.active = false
    p.held = false
    p.cooldown = 22 + random() * 14
    p.ttl = p.tilt = 0
    fx.burst(p.pos, p.axis == null ? 0x37faff : orange, p.radius * 1.9)
  }
  fx.smash = (pos, radius) => {
    for (const p of fx.props) {
      if (p.active && !p.held && !p.ttl && p.pos.distanceToSquared(pos) < (radius + p.radius) ** 2)
        breakProp(p)
    }
  }
  fx.throwProp = (p, velocity) => {
    if (!p?.active) return
    p.held = false
    p.ttl = 1.65
    p.velocity.copy(velocity)
  }

  let time = 0
  function update(dt) {
    time += dt
    pools.count = 0
    for (const p of fx.props) {
      const mobile = p.axis != null
      if (mobile) {
        const along = (((p.start + time * p.speed) % span) - span / 2) * p.sign
        p.home.set(p.axis ? p.lane : along, carModel.height / 2 + hover + (p.deck || 0), p.axis ? along : p.lane)
      }
      if (!p.active) {
        if ((p.cooldown -= dt) > 0) continue
        p.active = true
      }
      if (p.held) {
        p.tilt += 0.9 * dt
      } else if (p.ttl) {
        p.velocity.y -= 16 * dt
        p.pos.addScaledVector(p.velocity, dt)
        p.tilt += dt * 6
        p.ttl -= dt
        if (
          p.ttl <= 0 ||
          p.pos.y < fx.surface(p.pos.x, p.pos.z, p.pos.y) + 0.44 ||
          fx.collides?.(p.pos, p.radius)
        ) {
          breakProp(p)
          fx.onImpact?.(p.pos.clone(), p.radius * 3.6)
          continue
        }
      } else {
        p.pos.copy(p.home)
        p.tilt = 0
      }
      if (fx.focus && !p.held && p.pos.distanceToSquared(fx.focus) > 170 * 170) continue
      tmp.position.copy(p.pos)
      tmp.rotation.set(p.tilt, p.yaw, p.tilt * 0.74)
      tmp.scale.setScalar(1)
      tmp.updateMatrix()
      const near = !fx.focus || p.pos.distanceToSquared(fx.focus) < 55 * 55
      ;(mobile ? (near && carModel.count < 48 ? carModel : carFar) : crateModel).set(tmp.matrix)
      if (mobile && p.pos.y < 3 + (p.deck || 0)) {
        tmp.position.y = 0.2 + (p.deck || 0)
        tmp.rotation.set(0, p.yaw, 0)
        tmp.scale.set(3.2, 1, 6)
        tmp.updateMatrix()
        pools.setMatrixAt(pools.count++, tmp.matrix)
      }
    }
    carModel.end()
    carFar.end()
    crateModel.end()
    pools.instanceMatrix.needsUpdate = true
  }
  update(0)
  return update
}

// Pack both endpoints + effect parameters in the four columns of each
// instance matrix. Expand trails in view space so they read from any angle.
function createLightBatch(scene) {
  const material = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    vertexShader: `
      varying vec2 v;
      varying vec4 tint;
      varying float mode;
      void main(){
        vec3 start=instanceMatrix[0].xyz;
        vec3 end=instanceMatrix[1].xyz;
        float radius=instanceMatrix[0].w;
        mode=instanceMatrix[1].w;
        tint=instanceMatrix[2];
        v=position.xy*2.;
        vec4 p=modelViewMatrix*vec4(start,1.);
        if(mode<.5){
          vec4 q=modelViewMatrix*vec4(end,1.);
          vec2 delta=q.xy*p.z-p.xy*q.z;
          vec2 side=vec2(-delta.y,delta.x)/max(length(delta),.00001);
          p=mix(p,q,uv.y);
          p.xy+=side*v.x*radius;
        }else if(mode<1.5){
          p.xy+=v*radius;
        }else{
          p=modelViewMatrix*vec4(start+vec3(v.x,.13,v.y)*vec3(radius,1.,radius),1.);
        }
        tint.a*=1.-smoothstep(170.,450.,-p.z);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec2 v;
      varying vec4 tint;
      varying float mode;
      void main(){
        float glow;
        float core;
        if(mode<.5){
          float x=abs(v.x);
          glow=pow(max(0.,1.-x),3.);
          core=1.-smoothstep(.055,.24,x);
        }else if(mode<1.5){
          float x=length(v);
          glow=pow(max(0.,1.-x),3.);
          core=1.-smoothstep(.0,.2,x);
        }else{
          float x=length(v);
          float wave=abs(x-.91);
          glow=1.-smoothstep(.0,.1,wave);
          glow+=.34*(1.-smoothstep(.0,.035,abs(x-.76)));
          core=1.-smoothstep(.0,.015,wave);
        }
        gl_FragColor=vec4(tint.rgb*(glow*1.36)+vec3(core*.78),tint.a);
      }`,
  })
  material.side = T.DoubleSide
  material.forceSinglePass = true
  const mesh = batch(scene, new T.PlaneGeometry(), material, 1152)
  mesh.renderOrder = 8
  const m = new T.Matrix4()
  const color = new T.Color()
  return {
    begin() {
      mesh.count = 0
    },
    add(a, b, size, mode, rgb, opacity) {
      if (mesh.count >= 1152 || opacity <= 0) return
      color.set(rgb).convertLinearToSRGB()
      m.set(a.x, b.x, color.r, 0, a.y, b.y, color.g, 0, a.z, b.z, color.b, 0, size, mode, opacity, 1)
      mesh.setMatrixAt(mesh.count++, m)
    },
    end() {
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}

export function createEffects(scene, assets) {
  const fx = { surface: zero }
  const traffic = createTraffic(scene, fx, assets)
  const lights = createLightBatch(scene)
  const fragments = batch(scene, new T.BoxGeometry(), new T.MeshBasicMaterial(), 224)
  const matrix = new T.Object3D()
  const tail = new V(),
    hot = new T.Color(),
    cold = new T.Color(0x283142)
  const pulses = [],
    particles = []
  const limit = (arr, n) => {
    if (arr.length > n) arr.splice(0, arr.length - n)
  }

  function flash(pos, rgb, radius, life) {
    pulses.push({ pos: pos.clone(), rgb, radius, life, age: 0, mode: 1 })
  }
  fx.beam = (a, b, rgb = 0x59eaff, width = 0.14, life = 0.12) => {
    pulses.push({ pos: a.clone(), end: b.clone(), rgb, radius: width * 3.5, life, age: 0, mode: 0 })
    flash(a, rgb, width * 9, life)
    flash(b, rgb, width * 10, life)
  }
  fx.ring = (pos, rgb = 0x5ffaff, radius = 9, life = 0.56) => {
    pulses.push({ pos: pos.clone(), rgb, radius, life, age: 0, mode: 2 })
  }
  fx.burst = (pos, rgb = orange, size = 1) => {
    const r = Math.max(0.16, Math.min(size, 20))
    flash(pos, rgb, r * 3, 0.18 + r * 0.023)
    const count = Math.min(88, Math.floor(12 + r * 8))
    for (let i = 0; i < count; i++) {
      const solid = i % 4 === 0
      const velocity = new V().randomDirection()
      velocity.y = velocity.y * 0.82 + 0.38
      velocity.multiplyScalar((1 + Math.sqrt(r) * 9) * (0.35 + 0.98 * random()))
      const life = (solid ? 1.1 : 0.32) + random() * (solid ? 1 : 0.38)
      particles.push({
        pos: pos.clone(),
        velocity,
        life,
        solid,
        age: 0,
        rgb,
        spin: random() * 30 - 15,
        size: (0.31 + random()) * Math.sqrt(r) * (solid ? 0.145 : 0.095),
      })
    }
    limit(particles, 880)
  }

  fx.update = (dt) => {
    traffic(dt)
    lights.begin()
    fragments.count = 0
    limit(pulses, 256)
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i]
      const f = p.age / Math.max(0.001, p.life)
      if (f >= 1) {
        pulses[i] = pulses.at(-1)
        pulses.pop()
        continue
      }
      const scale = p.mode === 2 ? 1.1 * (1 - (1 - f) ** 3) : p.mode === 1 ? 0.62 + f : 1 - f * 0.56
      lights.add(p.pos, p.end || p.pos, p.radius * scale, p.mode, p.rgb, 1 - f * f)
      p.age += dt
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      p.age += dt
      const f = p.age / p.life
      if (f >= 1) {
        particles[i] = particles.at(-1)
        particles.pop()
        continue
      }
      const { pos, velocity, size } = p
      const oldY = pos.y
      pos.addScaledVector(velocity, dt)
      velocity.y -= dt * (p.solid ? 26 : 13)
      velocity.multiplyScalar(Math.exp(-dt * (p.solid ? 0.29 : 1.75)))
      const ground = p.solid ? fx.surface(pos.x, pos.z, oldY) : 0
      if (pos.y <= ground && oldY >= ground) {
        pos.y = ground + 0.015
        velocity.y *= -0.57
        velocity.x *= 0.72
        velocity.z *= 0.72
      }
      if (p.solid && fragments.count < 224) {
        const spin = p.age * p.spin
        const dim = size * (1 - f ** 4)
        matrix.position.copy(pos)
        matrix.rotation.set(spin * 0.4, spin, spin * 0.73)
        matrix.scale.set(dim, dim * 0.48, dim * 1.68)
        matrix.updateMatrix()
        hot
          .set(p.rgb)
          .multiplyScalar(3)
          .lerp(cold, Math.min(1, f * 3.4))
        fragments.setColorAt(fragments.count, hot)
        fragments.setMatrixAt(fragments.count++, matrix.matrix)
      } else {
        tail.copy(pos).addScaledVector(velocity, -0.062)
        lights.add(pos, tail, size * (1 - f * 0.53), 0, p.rgb, 1 - f * f)
      }
    }
    fragments.instanceMatrix.needsUpdate = true
    if (fragments.instanceColor) fragments.instanceColor.needsUpdate = true
    lights.end()
  }
  return fx
}
