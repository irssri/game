import * as T from 'three'

const V = T.Vector3
const random = Math.random
const zero = () => 0
const orange = 0xff5017

// Cross-sections in the direction of travel. Shared low-poly meshes use
// painted vertex lighting, including HDR light strips, in one draw per type.
function vehicle(cargo) {
  const verts = [],
    colors = []
  function face(a, b, c, d, rgb, shade = 1) {
    const tint = new T.Color(rgb).multiplyScalar(shade)
    for (const p of [a, b, c, c, d, a]) {
      verts.push(...p)
      colors.push(tint.r, tint.g, tint.b)
    }
  }
  function slice(z, bottom, top, floor, roof) {
    return [
      [-bottom, floor, z],
      [bottom, floor, z],
      [top, roof, z],
      [-top, roof, z],
    ]
  }
  function body(rgb, ...slices) {
    const shades = [0.28, 0.68, 1.15, 0.58]
    for (let j = 1; j < slices.length; j++) {
      const a = slices[j - 1],
        b = slices[j]
      for (let i = 0; i < 4; i++) {
        const n = (i + 1) % 4
        face(a[i], b[i], b[n], a[n], rgb, shades[i])
      }
    }
    face(...slices[0], rgb, 0.68)
    face(...slices.at(-1), rgb, 0.76)
  }
  function slab(x, y, z, w, h, d, rgb, brightness = 1) {
    const a = slice(z - d / 2, w / 2, w / 2, y - h / 2, y + h / 2)
    const b = slice(z + d / 2, w / 2, w / 2, y - h / 2, y + h / 2)
    for (const p of [...a, ...b]) p[0] += x
    body(new T.Color(rgb).multiplyScalar(brightness), a, b)
  }

  if (cargo) {
    slab(0, 0, 0, 1.34, 1.52, 1.34, 0x2a3e54)
    for (const x of [-0.66, 0.66])
      for (const z of [-0.66, 0.66]) {
        slab(x, 0, z, 0.17, 1.7, 0.17, 0x8d9ca8)
      }
    for (const y of [-0.72, 0.72]) slab(0, y, 0, 1.6, 0.24, 1.6, 0x435468)
    for (const y of [0.38, 0.21]) slab(0, y, 0, 1.38, 0.085, 1.38, 0x18edff, 4)
    slab(0, 0.85, 0, 0.92, 0.03, 0.92, 0x48ebff, 3)
  } else {
    body(
      0x9caebe,
      slice(-2.25, 0.84, 0.97, -0.34, 0.03),
      slice(-1.4, 1, 1.09, -0.38, 0.12),
      slice(1.32, 1, 1.09, -0.38, 0.02),
      slice(2.28, 0.84, 0.98, -0.32, -0.13),
    )
    body(
      0x152336,
      slice(-1.75, 0.94, 0.88, 0.03, 0.11),
      slice(-0.9, 0.87, 0.72, 0.07, 0.63),
      slice(0.4, 0.87, 0.7, 0.01, 0.59),
      slice(1.65, 0.85, 0.78, -0.08, -0.015),
    )
    slab(0, 0.615, -0.34, 1.39, 0.07, 1.24, 0x70869c)
    for (const s of [-1, 1]) {
      slab(s * 0.72, -0.17, 2.29, 0.45, 0.096, 0.04, 0xdfffff, 7)
      for (const z of [-1.43, 1.43]) {
        slab(s * 0.97, -0.32, z, 0.28, 0.52, 0.93, 0x101323)
        slab(s * 1.12, -0.32, z, 0.025, 0.28, 0.56, 0x657f9b)
        slab(s * 1.14, -0.32, z, 0.014, 0.048, 0.33, 0xadffff, 3)
      }
      slab(s * 1.112, -0.27, 0, 0.015, 0.04, 1.92, 0x87faff, 3)
      slab(s * 0.64, 0.172, 0.9, 0.035, 0.14, 0.09, 0x35485e)
      slab(s * 0.94, 0.19, 0.77, 0.23, 0.12, 0.25, 0x526981)
    }
    slab(0, -0.08, -2.26, 1.86, 0.098, 0.035, 0xff0f2e, 9)
    slab(0, -0.26, -2.26, 0.82, 0.14, 0.05, 0x0b1121)
  }

  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return g
}

function batch(scene, geometry, material, max) {
  const mesh = new T.InstancedMesh(geometry, material, max)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.count = 0
  scene.add(mesh)
  return mesh
}

function createTraffic(scene, fx) {
  const cars = [],
    crates = []
  const paints = [0xbfffff, 0xff5533, 0x6482a7, 0x637184, 0xffbf46, 0xf5ffff, 0x303947]
  const tmp = new T.Object3D()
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
    paint: new T.Color(0xffffff),
  })
  // Offset the two axes by half a block so traffic can interleave at junctions.
  for (let axis = 0; axis < 2; axis++)
    for (let i = -8; i <= 8; i++) {
      for (const sign of [-1, 1]) {
        const lane = i * 80 + sign * (axis ? -1 : 1) * (Math.abs(i) % 2 ? 6 : 2)
        const gap = Math.abs(i) % 3 === 0 ? 240 : 480
        const phase = (((2 * i + (sign + 1) / 2 + 18) * 80) % gap) + axis * 40
        for (let j = 0; j < 1440; j += gap) {
          const p = make(new V(0, 0.67, 0), 1.7)
          p.axis = axis
          p.sign = sign
          p.lane = lane
          p.start = j + phase
          p.yaw = Math.atan2(axis ? 0 : sign, axis ? sign : 0)
          p.paint.set(paints[Math.floor(random() * paints.length)])
          cars.push(p)
        }
      }
      for (let j = -8; j <= 7; j++) {
        if ((j + 2 * i + axis * 5) % 4) continue
        const x = i * 80 + (random() > 0.5 ? 10.4 : -10.4)
        const z = j * 80 + 22 + random() * 36
        crates.push(make(new V(axis ? z : x, 0.85, axis ? x : z), 1.03))
      }
    }
  fx.props = [...cars, ...crates]
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true })
  // Keep luminous trim and glass independent of the chassis paint.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <color_vertex>',
      `
      #include <color_vertex>
      #ifdef USE_INSTANCING_COLOR
      if (max(color.r, max(color.g,color.b))>1. || color.r<.015) vColor=color;
      #endif
    `,
    )
  }
  const carMesh = batch(scene, vehicle(false), material, cars.length)
  const crateMesh = batch(scene, vehicle(true), material, crates.length)
  const shadows = batch(
    scene,
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
      varying vec2 v;
      varying float fade;
      varying float car;
      void main(){
        car=step(4.,length(instanceMatrix[2].xyz));
        v=uv*2.-1.;
        vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
        fade=1.-smoothstep(40.,230.,-p.z);
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `
      varying vec2 v;
      varying float fade;
      varying float car;
      void main(){
        vec2 q=v*mix(vec2(1.),vec2(1.48,2.),car);
        float a=1.-smoothstep(.48,1.,length(q*q));
        vec3 tint=vec3(.012,.017,.035);
        if(car>.5){
          vec2 light=vec2(abs(v.x)-.26,abs(v.y)-.36);
          light*=v.y<0.?vec2(2.1,1.58):vec2(2.4,3.2);
          float glow=pow(1.-smoothstep(.0,1.,length(light)),2.);
          tint=mix(tint,v.y<0.?vec3(.27,.63,.88):vec3(.9,.08,.15),sqrt(glow));
          a=max(a,glow*.68);
        }
        gl_FragColor=vec4(tint,a*fade*.82);
      }`,
    }),
    fx.props.length,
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
    carMesh.count = crateMesh.count = shadows.count = 0
    for (const p of fx.props) {
      const mobile = p.axis != null
      if (mobile) {
        const along = (((p.start + time * 11) % 1440) - 720) * p.sign
        p.home.set(p.axis ? p.lane : along, 0.67, p.axis ? along : p.lane)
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
          p.pos.y < fx.surface(p.pos.x, p.pos.z) + 0.44 ||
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
      if (fx.focus && !p.held && p.pos.distanceToSquared(fx.focus) > 245 * 245) continue
      const mesh = mobile ? carMesh : crateMesh
      tmp.position.copy(p.pos)
      tmp.rotation.set(p.tilt, p.yaw, p.tilt * 0.74)
      tmp.scale.setScalar(1)
      tmp.updateMatrix()
      if (mobile) mesh.setColorAt(mesh.count, p.paint)
      mesh.setMatrixAt(mesh.count++, tmp.matrix)
      if (p.pos.y < 2) {
        tmp.position.y = 0.055
        tmp.rotation.set(0, p.yaw, 0)
        tmp.scale.set(mobile ? 5.5 : 2.4, 1, mobile ? 13.2 : 2.4)
        tmp.updateMatrix()
        shadows.setMatrixAt(shadows.count++, tmp.matrix)
      }
    }
    for (const mesh of [carMesh, crateMesh, shadows]) mesh.instanceMatrix.needsUpdate = true
    if (carMesh.instanceColor) carMesh.instanceColor.needsUpdate = true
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

export function createEffects(scene) {
  const fx = { surface: zero }
  const traffic = createTraffic(scene, fx)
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
      const ground = p.solid ? fx.surface(pos.x, pos.z) : 0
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
