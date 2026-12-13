import * as THREE from 'three'

function canvas(size) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  return c.getContext('2d')
}

function texture(ctx, wrap = true) {
  const map = new THREE.CanvasTexture(ctx.canvas)
  if (wrap) map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 4
  return map
}

// RGB packs the reflection mask, room light and warmth of each window.
function facade(rnd) {
  const ctx = canvas(1024)
  function rect(x, y, w, h, c) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  rect(0, 0, 1024, 1024, '#190000')
  for (let j = 0; j < 32; j++) {
    const lit = rnd() < 0.27
    const tint = rnd() < 0.47 ? 254 : 0
    let value = 0
    for (let i = 0; i < 64; i++) {
      if (rnd() < 0.38 || i === 0) value = rnd() < (lit ? 0.62 : 0.08) ? 38 + 185 * rnd() : 0
      const x = i * 16,
        y = j * 32,
        k = 178 + 65 * rnd()
      const color = (r, g) => 'rgb(' + r + ',' + g + ',' + tint + ')'
      rect(x, y, 16, 31, color(k * 0.54, 0))
      rect(x, y + 5, 15, 24, color(k, value * 0.7))
      rect(x, y + 6, 15, 3, color(k, value))
      rect(x, y + 11, 15, 8, color(k, value * 0.87))
      if (rnd() < 0.6)
        rect(x + 2 + rnd() * 5, y + 22 - rnd() * 6, rnd() * 8, 6, color(k * 0.7, value * 0.35))
      if (rnd() < 0.2) rect(x, y + 9, 15, rnd() * 14, color(k * 0.8, value * 0.2))
      if (i % 4 === 0) rect(x, y, 2, 32, color(30, 0))
    }
  }
  return texture(ctx)
}

function makeSigns() {
  const ctx = canvas(1024)
  const labels = [
    'ZENITH',
    'RE:LAY',
    'N / 07',
    'SOLAR',
    'APEX',
    'ARC',
    'NEON',
    'KORA',
    'NOX',
    'HELIOS',
    'NOVA',
    'VOLT',
    'PHASE',
    'S Y N',
    'AERO',
    'KAI',
  ]
  const colors = ['#78ffed', '#ff553b', '#e6faff', '#eda037', '#ed71a9', '#62bfff']
  for (let i = 0; i < 16; i++) {
    const color = colors[i % 6]
    ctx.save()
    ctx.translate((i % 4) * 256, Math.floor(i / 4) * 256)
    ctx.fillStyle = i % 2 === 0 ? '#08162b' : color
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = i % 2 === 0 ? color : '#10162b'
    ctx.textAlign = 'center'
    ctx.font = '900 italic 52px sans-serif'
    ctx.fillText(labels[i], 128, 198, 224)
    for (let j = 0; j < 3; j++) {
      ctx.beginPath()
      if (i % 3 === 0) {
        ctx.arc(128, 84, 48 - 12 * j, -1.2 + j, 4 + j)
        ctx.lineWidth = 8
        ctx.strokeStyle = ctx.fillStyle
        ctx.stroke()
      } else {
        ctx.moveTo(54 + j * 32, 128)
        ctx.lineTo(96 + j * 32, 32 + j * 8)
        ctx.lineTo(122 + j * 32, 32 + j * 8)
        ctx.lineTo(81 + j * 32, 128)
        ctx.fill()
      }
    }
    ctx.font = 'bold 11px monospace'
    ctx.fillText('C  I  T  Y    /    ' + (2084 + i), 128, 225)
    for (let j = 0; j < 256; j += 4) {
      ctx.fillStyle = '#06081b36'
      ctx.fillRect(0, j, 256, 1)
    }
    ctx.restore()
  }
  return texture(ctx, false)
}

function street() {
  const ctx = canvas(1024)
  const u = 1024 / 80
  ctx.scale(u, u)
  ctx.translate(40, 40)
  const fill = (x, y, w, h, c) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  fill(-40, -40, 80, 80, '#252d41')
  for (let k = 0; k < 4; k++) {
    fill(8.65, 8.65, 32, 32, '#4a5367')
    for (let i = 9; i < 40; i += 2) {
      fill(i, 9, 0.065, 32, '#30374c')
      fill(9, i, 32, 0.065, '#30374c')
    }
    fill(-8.5, 10, 17, 31, '#252e40')
    for (let s of [-1, 1]) {
      for (let i = 1; i <= 7; i += 4) fill(i * s - 0.5, 11, 1, 30, '#20283a')
      fill(0.14 * s, 11, 0.09, 30, '#db924f')
      fill(8 * s, 10, 0.12, 31, '#e6e6ee')
      fill(8.3 * s, 9, 0.32, 32, '#101424')
      for (let j = 13; j < 40; j += 4) fill(4 * s, j, 0.14, 2.3, '#bcbfd2')
      for (let j = 10; j < 40; j += 3) fill(8.7 * s, j, 0.24, 2.8, j % 2 ? '#e97b3e' : '#26293f')
      fill(10 * s, 10, 0.13, 31, '#a6bac3')
      for (let j = 0; j < 10; j++) fill((0.6 + j * 0.73) * s, 8.5, 0.44, 2, '#8e96ab')
      fill(0, 11, 8 * s, 0.24, '#babac7')
      fill(2 * s - 0.1, 14, 0.2, 1.8, '#a4adbc')
      ctx.beginPath()
      ctx.moveTo(2 * s - 0.55, 14.4)
      ctx.lineTo(2 * s, 13.4)
      ctx.lineTo(2 * s + 0.55, 14.4)
      ctx.fill()
    }
    ctx.rotate(Math.PI / 2)
  }
  return texture(ctx)
}

const vertexShader = `
attribute vec4 spec;
varying vec4 vSpec;
varying vec2 vUv;
varying vec3 world, N;
void main(){
  vUv=uv;
  N=normal;
  world=position;
  vSpec=spec;
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
}`
const fragmentShader = `
varying vec4 vSpec;
varying vec2 vUv;
varying vec3 world, N;
uniform sampler2D windows, streets, adverts, shadows, grain;
uniform vec3 haze;
uniform vec4 damage[8];
uniform int impactCount;
uniform float night, density, time;

float hash(float n){return fract(sin(n)*4375.5453);}
void main(){
  vec3 V=cameraPosition-world;
  float depth=length(V);
  V=normalize(V);
  float kind=floor(vSpec.a+.5);
  vec3 base=vSpec.rgb;
  vec3 sun=normalize(vec3(.33,.16,-1.));
  float diff=max(0.,dot(N,sun));
  float ao=smoothstep(-6.,48.,world.y);
  vec3 light=mix(vec3(.61,.73,.96),vec3(.31,.43,.72),night)+
    diff*vec3(.93,.60,.43)*(1.-night);
  vec3 rgb=base*light*(.55+.45*ao);
  // Weathering: rain-washed streaks run down the facades, heavier near ledges and the street.
  float dirt=1.;
  if(abs(N.y)<.5 && (kind==0.||kind==2.) && depth<420.){
    float u=dot(world.xz,vec2(-N.z,N.x));
    float runs=texture2D(grain,vec2(u*.27,world.y*.0042)).r*.62+texture2D(grain,vec2(u*.083,world.y*.012+.37)).r*.38;
    float grime=smoothstep(.42,.9,runs)*(1.-smoothstep(220.,420.,depth));
    float ledge=1.-smoothstep(0.,2.4,mod(world.y-7.,16.));
    dirt=1.-.26*grime-.12*ledge*runs-.18*(1.-smoothstep(0.,9.,world.y));
    rgb*=dirt;
  }
  if (kind==2.) {
    vec3 pane=texture2D(windows,vUv).rgb;
    vec3 R=reflect(-V,N);
    float axis=R.x*1.35+R.z*.92;
    // Irregular reflected skyline and a strip of warm sky above it
    float skyline=hash(floor(axis*29.))*0.24+hash(floor(axis*13.))*.26;
    float sky=smoothstep(.15,.25,R.y+.004*pane.r+.48*ao-skyline);
    float glare=pow(max(0.,dot(R,sun)),25.);
    vec3 env=mix(vec3(.47,.54,.71),vec3(.15,.27,.45),night)
           + (1.-night)*vec3(.87,.48,.19)*glare;
    float fresnel=pow(1.-abs(dot(N,V)),3.);
    rgb+=pane.r*(.06+.65*sky+.14*fresnel)*env*(.44+.56*ao);
    rgb*=(.49+.56*pane.r)*dirt;
    rgb+=mix(vec3(.38,.89,1.),vec3(1.,.67,.4),pane.b)*pane.g*(.98+.65*night);
  } else if(kind==3.){
    rgb=base;
  } else if(kind==4.){
    rgb=texture2D(adverts,vUv).rgb*(1.2+.06*sin(time*5.+world.y*8.));
  } else if(kind==1.||kind==5.){
    vec2 p=world.xz;
    float rough=.63*texture2D(grain,p*vec2(.028,.11)).r+.37*texture2D(grain,p*.162).r;
    vec3 R=reflect(-V,N);
    float shine=pow(1.-abs(V.y),3.);
    float glint=pow(max(0.,dot(R,sun)),36.);
    if(kind==5.){
      float shadow=texture2D(shadows,.5+p*vec2(1.,-1.)/1440.).r;
      rgb=texture2D(streets,p/80.+.5).rgb*(light+.13)*(.57+.43*shadow);
      vec2 road=abs(mod(p+40.,80.)-40.);
      float u=road.x<road.y?p.x:p.y;
      float beam=texture2D(grain,vec2(u*.023,p.x*.006+p.y*.006)).r;
      vec3 tint=mix(vec3(.09,.59,.74),vec3(.92,.18,.12),step(.5,beam));
      rgb+=tint*pow(abs(beam-.5)*2.,3.)*shine*.43;
      // Wet pavement scatters the light from corner fixtures into long streaks.
      vec2 coord=mod(p+40.,80.)-40.;
      vec2 lamp=coord-sign(coord.y)*vec2(8.1,12.);
      float d=dot(lamp,lamp);
      vec3 led=coord.y>0. ? vec3(.34,.78,1.) : vec3(.98,.41,.31);
      rgb+=led*(.13+.16*night)/(1.+.13*d);
      float streak=abs(lamp.x)+.34*(rough-.5);
      rgb+=led*shine*.55*rough/((.28+streak*streak)*(1.+.012*d));
      shine*=.36;
      glint*=.25*shadow;
    }else{
      vec2 panel=abs(fract(p*.25+.5)-.5);
      float seam=smoothstep(.482,.494,max(panel.x,panel.y));
      rgb*=1.-seam*.54;
      vec2 bolt=abs(panel-.455);
      rgb*=1.-.71*(1.-smoothstep(.003,.011,length(bolt)));
    }
    rgb+=vec3(.26,.36,.53)*shine*(1.-night*.57)*(.31+rough*.72);
    rgb+=vec3(1.,.54,.29)*glint*(1.-night)*(.07+rough*.8);
    rgb+=.062*(rough-.5);
  }
  // Shattered window clusters and scorched asphalt stay at recent impact sites.
  if(impactCount>0 && depth<210.){
    vec3 q=kind==2.?floor(world/vec3(1.5,2.,1.5))*vec3(1.5,2.,1.5):world;
    for(int i=0;i<8;i++){
      if(i>=impactCount)break;
      vec3 offset=q-damage[i].xyz;
      float r=dot(offset,offset)/(damage[i].w*damage[i].w);
      if(r<1.6){
        float cracks=texture2D(grain,(world.xz+world.y*.83)*.036).r;
        float rim=r+.46*cracks;
        float burn=1.-smoothstep(.72,1.3,rim);
        rgb=mix(rgb,vec3(.07,.055,.09)*(.53+cracks),burn);
        rgb+=vec3(1.,.24,.018)*burn*smoothstep(.72,.97,cracks)*(.7+.28*sin(7.*time+world.y));
      }
    }
  }
  float fog=1.-exp(-density*density*depth*depth);
  rgb=mix(rgb,haze,fog);
  // Low mist pools in the street canyons and thins with altitude.
  float mist=(1.-exp(-depth*.0075))*exp(-max(world.y,0.)*.05);
  rgb=mix(rgb,haze*mix(1.08,.8,night),mist*.62);
  gl_FragColor=vec4(rgb,1.);
}`

export function createCity(scene) {
  const buildings = [],
    highways = []
  let seed = 87
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const pick = (list) => list[Math.floor(rnd() * list.length)]
  const shadow = canvas(1024)
  shadow.fillStyle = '#fff'
  shadow.fillRect(0, 0, 1024, 1024)
  shadow.scale(1024 / 1440, 1024 / 1440)
  shadow.translate(720, 720)
  const noise = canvas(256),
    pixels = noise.createImageData(256, 256)
  for (let i = 0; i < pixels.data.length; i += 4) {
    pixels.data[i] = rnd() * 255
    pixels.data[i + 3] = 255
  }
  noise.putImageData(pixels, 0, 0)
  let cursor = 0
  const damage = Array.from({ length: 8 }, () => new THREE.Vector4())
  function scar(pos, radius) {
    const mark = damage[cursor++ % damage.length]
    mark.set(pos.x, pos.y, pos.z, radius)
    uniforms.impactCount.value = Math.min(8, cursor)
  }
  const uniforms = {
    damage: { value: damage },
    impactCount: { value: 0 },
    streets: { value: street() },
    windows: { value: facade(rnd) },
    adverts: { value: makeSigns() },
    shadows: { value: texture(shadow, false) },
    grain: { value: texture(noise) },
    haze: { value: new THREE.Color() },
    night: { value: 0 },
    time: { value: 0 },
    density: { value: 0.0038 },
  }
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader })
  const steel = 0x263044,
    dark = 0x111929,
    cyan = 0x54f8ff,
    red = 0xff4d39,
    white = 0xffefd6
  let pos = [],
    norm = [],
    uv = [],
    spec = [],
    indices = [],
    outline = [],
    essential = false
  function flush(chunk = false) {
    const geo = new THREE.BufferGeometry()
    for (const [name, attr, size] of [
      ['position', pos, 3],
      ['normal', norm, 3],
      ['uv', uv, 2],
      ['spec', spec, 4],
    ])
      geo.setAttribute(name, new THREE.Float32BufferAttribute(attr, size))
    geo.setIndex(outline.concat(indices))
    const mesh = new THREE.Mesh(geo, mat)
    if (chunk) {
      // Retain the exact silhouette through fog while dropping small facade
      // details outside visual range. One indexed batch per 3×3 block sector.
      geo.computeBoundingBox()
      const bounds = geo.boundingBox,
        low = outline.length,
        full = low + indices.length
      mesh.onBeforeRender = (_, scene, camera) => {
        const range = Math.min(330, 1.1 / uniforms.density.value)
        geo.setDrawRange(0, bounds.distanceToPoint(camera.position) > range ? low : full)
      }
    }
    scene.add(mesh)
    outline = []
    pos = []
    norm = []
    uv = []
    spec = []
    indices = []
  }
  function quad(a, b, c, d, n, color, kind = 0, us = 1, vs = 1, u = 0, v = 0) {
    const i = pos.length / 3
    pos.push(...a, ...b, ...c, ...d)
    for (let j = 0; j < 4; j++) {
      norm.push(...n)
      spec.push((color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255, kind)
    }
    uv.push(u, v, u + us, v, u + us, v + vs, u, v + vs)
    const batch = essential ? outline : indices
    batch.push(i, i + 1, i + 2, i + 2, i + 3, i)
  }
  function flat(x, y, z, w, d, color, kind = 0) {
    w /= 2
    d /= 2
    quad(
      [x - w, y, z + d],
      [x + w, y, z + d],
      [x + w, y, z - d],
      [x - w, y, z - d],
      [0, 1, 0],
      color,
      kind,
    )
  }
  function wall(x1, z1, x2, z2, y, h, color, kind = 0, index = 0) {
    const dx = x2 - x1,
      dz = z2 - z1,
      l = Math.hypot(dx, dz)
    quad(
      [x1, y, z1],
      [x2, y, z2],
      [x2, y + h, z2],
      [x1, y + h, z1],
      [-dz / l, 0, dx / l],
      color,
      kind,
      kind === 4 ? 0.244 : l / 96,
      kind === 4 ? 0.244 : h / 96,
      kind === 4 ? (index % 4) * 0.25 + 0.003 : 0,
      kind === 4 ? 0.753 - Math.floor(index / 4) * 0.25 : 0,
    )
  }
  function tower(x, y, z, w, d, h, color, kind = 0, bevel = 0) {
    const a = x - w / 2,
      b = x + w / 2,
      c = z - d / 2,
      e = z + d / 2,
      k = bevel
    wall(a + k, e, b - k, e, y, h, color, kind)
    wall(b, e - k, b, c + k, y, h, color, kind)
    wall(b - k, c, a + k, c, y, h, color, kind)
    wall(a, c + k, a, e - k, y, h, color, kind)
    if (k) {
      const p = [
        [a + k, e],
        [b - k, e],
        [b, e - k],
        [b, c + k],
        [b - k, c],
        [a + k, c],
        [a, c + k],
        [a, e - k],
      ]
      for (let i = 1; i < 8; i += 2) wall(...p[i], ...p[(i + 1) % 8], y, h, color, kind)
      for (let i = 0; i < 8; i += 2) {
        const point = (j) => [p[j % 8][0], y + h, p[j % 8][1]]
        quad(
          [x, y + h, z],
          point(i),
          point(i + 1),
          point(i + 2),
          [0, 1, 0],
          color,
          kind === 2 ? 1 : kind,
        )
      }
    } else flat(x, y + h, z, w, d, color, kind === 2 ? 1 : kind)
  }
  flat(0, 0, 0, 2400, 2400, 0xffffff, 5)
  flush()

  function building(x, z, w, d, h, style = 0) {
    buildings.push({ x, z, w, d, h })
    const y = h,
      core = style === 1,
      landmark = style >= 2
    const trim = landmark
      ? style === 2
        ? cyan
        : red
      : pick(
          x < -160
            ? [0xf479ff, 0xb290ff, red, cyan]
            : z > 160
              ? [0xff9832, red, white, 0xff606e]
              : [cyan, cyan, 0x66acff, white, red, red],
        )
    const paint = pick([0x122438, 0x202441, 0x102838, 0x212638, 0x092837, 0x262542])
    const frame = pick([0x1c2331, 0x566074, 0x364561, 0x424858])
    const k = Math.min(w, d) * (landmark ? 0.22 : pick([0.05, 0.1, 0.16]))
    const sign = Math.floor(rnd() * 16)
    const band = landmark ? 12 : pick([0, 16, 23, 32, 0])
    const height = h - (landmark ? 16 : 1)
    // Directional shadow footprint on asphalt.
    shadow.fillStyle = '#343434'
    const a = x - w / 2,
      b = x + w / 2,
      c = z - d / 2,
      e = z + d / 2
    const dz = Math.min(100, h * 1.7),
      dx = -dz * 0.33
    shadow.beginPath()
    shadow.moveTo(a, c)
    shadow.lineTo(b, c)
    shadow.lineTo(b, e)
    shadow.lineTo(b + dx, e + dz)
    shadow.lineTo(a + dx, e + dz)
    shadow.lineTo(a + dx, c + dz)
    shadow.closePath()
    shadow.fill()
    essential = true
    tower(x, 0, z, w, d, height, paint, 2, k)
    essential = false
    // Reinforced base, retail panels and service light.
    tower(x, 0, z, w + 0.7, d + 0.7, 2.2, dark, 0, k)
    tower(x, 7, z, w + 0.9, d + 0.9, 1.25, steel, 0, k)
    tower(x, 7.25, z, w + 1, d + 1, 0.14, trim, 3, k)
    wall(a + k, e + 0.1, a + k + 4, e + 0.1, 2.45, 4.5, 0, 4, sign)
    wall(b + 0.1, c + k + 5, b + 0.1, c + k, 2.45, 4.5, 0, 4, 15 - sign)
    // Structural mullions, rooftop edge and illuminated crown.
    const ribs = landmark ? 5 : pick([2, 3, 4])
    for (let j = 0; j < ribs; j++) {
      const f = j / (ribs - 1)
      for (const s of [-1, 1]) {
        const u = a + k + (w - 2 * k) * f,
          v = c + k + (d - 2 * k) * f
        const sw = landmark ? 1.36 : 0.72
        const t = height - 8
        wall(
          u - s * sw * 0.5,
          z + s * (d / 2 + 0.12),
          u + s * sw * 0.5,
          z + s * (d / 2 + 0.12),
          8,
          t,
          frame,
        )
        wall(
          x + s * (w / 2 + 0.12),
          v + s * sw * 0.5,
          x + s * (w / 2 + 0.12),
          v - s * sw * 0.5,
          8,
          t,
          frame,
        )
        if (j === 0 || (landmark && j === ribs - 1)) {
          const l = t * (landmark ? 0.72 : 0.26)
          wall(
            u - s * 0.27,
            z + s * (d / 2 + 0.18),
            u + s * 0.27,
            z + s * (d / 2 + 0.18),
            height - l,
            l,
            trim,
            3,
          )
          wall(
            x + s * (w / 2 + 0.18),
            v + s * 0.27,
            x + s * (w / 2 + 0.18),
            v - s * 0.27,
            height - l,
            l,
            trim,
            3,
          )
        }
      }
    }
    if (band)
      for (let j = height - band; j > 10; j -= band) {
        tower(x, j, z, w + 0.64, d + 0.64, 1.24, dark, 0, k)
        if (landmark || rnd() < 0.25) tower(x, j + 0.1, z, w + 0.77, d + 0.77, 0.22, trim, 3, k)
      }
    tower(x, height - 3, z, w + 0.43, d + 0.43, 2, dark, 0, k)
    tower(x, height - 1.6, z, w + 0.6, d + 0.6, 0.41, trim, 3, k)
    essential = true
    tower(x, height - 1, z, w + 0.75, d + 0.75, 1.0, steel, 1, k)
    if (!landmark) tower(x, height, z, w - 0.4, d - 0.4, 1.0, steel, 1, k)
    const face = w - 2 * k
    if (landmark || rnd() < 0.45) {
      const sw = landmark ? face * 0.8 : Math.min(face * 0.57, 16)
      const sh = Math.min(sw * 1.4, (height - 12) * 0.67)
      const sy = height - sh - 4
      wall(x - sw / 2, e + 0.52, x + sw / 2, e + 0.52, sy, sh, 0, 4, sign)
      wall(x + sw / 2, c - 0.52, x - sw / 2, c - 0.52, sy, sh, 0, 4, sign)
    } else {
      const sw = Math.min((d - 2 * k) * 0.7, 13)
      const sh = Math.min(sw * 1.25, (height - 12) * 0.76)
      wall(a - 0.52, z - sw / 2, a - 0.52, z + sw / 2, height - sh - 4, sh, 0, 4, sign)
    }
    essential = false
    if (core) return
    if (landmark) {
      essential = true
      // Stepped octagonal crown with twin beacons.
      for (let j = 0; j < 4; j++) {
        const l = w * (0.87 - j * 0.11),
          q = d * (0.87 - j * 0.11),
          t = height + j * 4
        tower(x, t, z, l, q, 4, frame, 0, l * 0.19)
        tower(x, t + 2.5, z, l + 0.4, q + 0.4, 0.45, trim, 3, l * 0.19)
      }
      for (const s of [-1, 1]) {
        const p = x + s * w * 0.16,
          l = s === 1 ? 18 : 31
        tower(p, y, z, 1, 1, l, dark)
        tower(p, y + 7, z, 0.4, 0.4, l - 5, trim, 3)
        tower(p, y + l + 2, z, 0.9, 0.9, 0.9, red, 3)
      }
      essential = false
    } else {
      const rw = w * 0.24
      tower(x - w * 0.16, y, z - d * 0.15, rw, d * 0.26, 1.45, frame)
      tower(x - w * 0.16, y + 1.45, z - d * 0.15, rw * 0.81, d * 0.23, 0.22, steel)
      for (let j = 0; j < 3; j++)
        tower(x + w * 0.19, y, z + d * (0.18 - j * 0.12), rw * 0.5, d * 0.08, 0.72, dark)
      if (h > 80) {
        tower(x - w * 0.16, y + 1.6, z - d * 0.15, 0.52, 0.52, 7, steel)
        tower(x - w * 0.16, y + 8.6, z - d * 0.15, 0.6, 0.6, 0.92, red, 3)
        if (h > 102 || z < -350) {
          essential = true
          const l = 6 + h * 0.07
          tower(x - w * 0.16, y, z - d * 0.15, 2.2, 2.2, l, dark)
          tower(x - w * 0.16, y + l, z - d * 0.15, 0.63, 0.63, l * 0.85, dark)
          tower(x - w * 0.16, y + l * 1.85, z - d * 0.15, 0.94, 0.94, 0.96, red, 3)
          essential = false
        }
      }
    }
  }

  function cornerLights(x, z) {
    for (const s of [-1, 1]) {
      const a = x + s * 30,
        b = z + s * 28
      tower(a, 0, b, 0.18, 0.18, 6.5, steel)
      tower(a + s * 1.21, 6.3, b, 2.52, 0.36, 0.38, dark)
      tower(a + s * 1.94, 6.23, b, 1.3, 0.47, 0.17, s > 0 ? 0xff8667 : 0x96fbff, 3)
      tower(a, 1.1, b, 0.26, 0.26, 0.48, s > 0 ? red : cyan, 3)
    }
  }

  // Chunked meshes keep draw calls and mobile vertex processing bounded.
  for (let i = -9; i < 9; i += 3)
    for (let j = -9; j < 9; j += 3) {
      for (let sx = i; sx < i + 3; sx++)
        for (let sz = j; sz < j + 3; sz++) {
          const x = sx * 80 + 40,
            z = sz * 80 + 40
          cornerLights(x, z)
          if (sx === 0 && sz === 0) building(x, z, 48, 48, 82, 1)
          else if (sx === 0 && sz >= -4 && sz < 0) {
            const height = [0, 45, 64, 89, 117][-sz]
            building(x - 12, z, 24, 48, height)
            building(x + 14, z + 9, 21, 29, height - 22)
            building(x + 14, z - 17, 21, 16, height + 2)
          } else if (sx === 1 && sz >= -4 && sz < 0) {
            if (sz === -1) {
              building(x - 10, z, 30, 46, 122)
              building(x + 16, z, 17, 39, 153)
            } else building(x, z, 40, 43, sz === -2 ? 99 : 82)
          } else if (sx === -1 && sz === -1) building(x, z, 42, 48, 146)
          else if (sx === -1 && sz === -2) building(x, z, 41, 46, 171, 2)
          else if (sx === -1 && sz === -3) building(x, z, 27, 46, 133)
          else if (sx === -3 && sz === -3) building(x, z, 47, 47, 226, 3)
          else if (sx === 2 && sz === -3) building(x, z, 49, 49, 184, 3)
          else {
            const high = rnd() < 0.065
            const h = high ? 160 + 64 * rnd() : 23 + rnd() ** 1.45 * (Math.abs(z) < 390 ? 120 : 88)
            if (high || rnd() < 0.55) {
              building(x, z, 32 + rnd() * 18, 35 + rnd() * 15, h, high ? pick([2, 3]) : 0)
            } else {
              building(x - 13, z, 21, 32 + rnd() * 17, h)
              building(x + 13, z - 9, 22, 28, 26 + rnd() * 62)
              building(x + 13, z + 17, 22, 16, 20 + rnd() * 36)
            }
          }
        }
      flush(true)
    }

  // Distant skyline past the traversable limits.
  for (const s of [-1, 1])
    for (let i = -820; i < 840; i += 41) {
      for (let j = 0; j <= 2; j++) {
        const p = s * (755 + j * 72)
        tower(i, 0, p, 30, 30, 21 + rnd() * 176, dark, 2)
        tower(p, 0, i, 30, 30, 20 + rnd() * 214, dark, 2)
      }
    }
  flush()

  for (const s of [-1, 1])
    for (const vertical of [true, false]) {
      const y = vertical ? 14 : 22
      const segment = (lat, base, along, w, h, d, color, kind = 0) => {
        if (vertical) tower(s * 320 + lat, base, along, w, d, h, color, kind)
        else tower(along, base, s * 480 + lat, d, w, h, color, kind)
      }
      highways.push({
        x: vertical ? s * 320 : 0,
        z: vertical ? 0 : s * 480,
        w: vertical ? 16 : 1440,
        d: vertical ? 1440 : 16,
        h: y,
      })
      segment(0, y - 1.6, 0, 16, 1.6, 1440, steel)
      if (vertical)
        quad(
          [s * 320 - 8, y - 1.6, -720],
          [s * 320 + 8, y - 1.6, -720],
          [s * 320 + 8, y - 1.6, 720],
          [s * 320 - 8, y - 1.6, 720],
          [0, -1, 0],
          dark,
        )
      else
        quad(
          [-720, y - 1.6, s * 480 - 8],
          [720, y - 1.6, s * 480 - 8],
          [720, y - 1.6, s * 480 + 8],
          [-720, y - 1.6, s * 480 + 8],
          [0, -1, 0],
          dark,
        )
      for (const side of [-1, 1]) {
        segment(side * 7.75, y, 0, 0.5, 0.84, 1440, dark)
        segment(side * 7.75, y + 0.6, 0, 0.6, 0.18, 1440, vertical ? red : cyan, 3)
        segment(side * 0.19, y + 0.02, 0, 0.1, 0.01, 1440, 0xffcb62, 3)
      }
      for (let p = -680; p < 720; p += 80) {
        segment(0, 0, p, 1.8, y - 2.6, 4, steel)
        segment(0, y - 2.6, p, 14, 1, 4, dark)
        for (const side of [-1, 1])
          for (let i = -36; i < 40; i += 8) segment(side * 4, y + 0.02, p + i, 0.18, 0.012, 4, white)
      }
      flush()
    }

  // Launch deck. Recessed tracks, service hatches and inset navigation lights.
  flat(40, 82.014, 40, 44, 44, 0x2d3a51, 1)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const offset = s * (i === 0 ? 3.75 : 12)
      flat(40 + offset, 82.028, 40, 0.76, 43, dark)
      flat(40 + offset, 82.039, 40, 0.21, 43, 0x43637a)
      for (let j = 18; j <= 61; j += 3) {
        flat(40 + offset, 82.05, j, 0.15, 1.36, j % 2 === 0 ? cyan : 0x4797ae, 3)
        flat(40 + offset + s * 0.56, 82.04, j, 0.1, 1.82, 0x8fa9b8, 3)
      }
    }
    for (let i = 0; i < 18; i++) {
      const x = 40 + s * (4.7 + i * 0.2)
      flat(x, 82.04, 32, 0.12, i % 4 === 0 ? 1.06 : 0.68, 0xff9c44, 3)
      flat(x, 82.04, 19, 0.12, i % 4 === 0 ? 1.06 : 0.68, 0xff9c44, 3)
    }
    flat(40 + s * 22, 82.033, 40, 0.34, 39, cyan, 3)
    flat(40, 82.033, 40 + s * 22, 39, 0.34, cyan, 3)
    for (let j = 20; j < 62; j += 4) {
      flat(40 + s * 7.5, 82.026, j, 5, 2.86, steel, 1)
      for (let i = 0; i < 20; i++) flat(40 + s * 7.5, 82.034, j - 0.95 + i * 0.1, 4.25, 0.046, dark)
    }
  }
  for (let i = 0; i < 64; i++) {
    const corner = (j, r) => [
      40 + r * Math.sin((j * Math.PI) / 32),
      82.037,
      40 + r * Math.cos((j * Math.PI) / 32),
    ]
    if (i % 16 > 0)
      quad(
        corner(i, 2.88),
        corner(i + 1, 2.88),
        corner(i + 1, 2.79),
        corner(i, 2.79),
        [0, 1, 0],
        0xc5dbe2,
        3,
      )
    quad(
      corner(i, 3.12),
      corner(i + 0.17, 3.12),
      corner(i + 0.17, 2.95),
      corner(i, 2.95),
      [0, 1, 0],
      0x708795,
      3,
    )
  }
  flush()

  function update(t, night) {
    uniforms.time.value = t
    uniforms.night.value = night
    if (scene.fog) {
      uniforms.haze.value.copy(scene.fog.color).convertLinearToSRGB()
      uniforms.density.value = scene.fog.density ?? 0.0038
    }
  }
  update(0, 0)
  return { buildings, highways, update, scar }
}
