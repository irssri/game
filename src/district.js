import * as T from 'three'
import { makeSigns } from './signs'

// One dense, playable district: 16 × 16 lots on a 30 m street grid. Every
// surface uses the PBR sets from the asset library; geometry is generated
// with real-world UV scale and merged into one draw per material and sector.
import { BLOCK, HALF, AVENUE, AVENUE_X, DECK } from './grid.js'
export { BLOCK, HALF, LIMIT } from './grid.js'
const ROAD = 3.5,
  WALK = 6,
  CURB = 0.16,
  FLOOR = 4
const SECTOR = 4 // lots per sector side

const V = T.Vector3
const hash = (a, b) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return s - Math.floor(s)
}

// Geometry accumulator. Quads are given counter-clockwise seen from outside.
class Mesher {
  constructor() {
    this.parts = new Map()
  }
  part(key) {
    let p = this.parts.get(key)
    if (!p) this.parts.set(key, (p = { pos: [], nrm: [], uv: [], col: [], idx: [], low: [] }))
    return p
  }
  quad(key, a, b, c, d, uv = [0, 0, 1, 0, 1, 1, 0, 1], col = null, detail = false) {
    const p = this.part(key)
    const i = p.pos.length / 3
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
    const l = Math.hypot(...n) || 1
    n = n.map((v) => v / l)
    p.pos.push(...a, ...b, ...c, ...d)
    for (let k = 0; k < 4; k++) p.nrm.push(...n)
    p.uv.push(...uv)
    if (col) for (let k = 0; k < 4; k++) p.col.push(...col)
    ;(detail ? p.idx : p.low).push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  // Axis-aligned box, UVs in metres divided by `scale`, or an atlas strip.
  box(key, x0, y0, z0, x1, y1, z1, o = {}) {
    const s = o.scale || 4,
      skip = o.skip || '',
      strip = o.strip,
      detail = o.detail
    const uvFace = (u0, u1, v0, v1) => {
      if (strip) {
        const [a, b, c, d] = strip
        const tile = o.tile || 4
        return [u0 / tile, b, u1 / tile, b, u1 / tile, d, u0 / tile, d].map((v, i) =>
          i % 2 ? v : v + a,
        )
      }
      return [u0 / s, v0 / s, u1 / s, v0 / s, u1 / s, v1 / s, u0 / s, v1 / s]
    }
    const c = o.col
    // +Z, -Z, +X, -X, +Y, -Y
    if (!skip.includes('f'))
      this.quad(key, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], uvFace(x0, x1, y0, y1), c, detail)
    if (!skip.includes('b'))
      this.quad(key, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], uvFace(-x1, -x0, y0, y1), c, detail)
    if (!skip.includes('r'))
      this.quad(key, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], uvFace(-z1, -z0, y0, y1), c, detail)
    if (!skip.includes('l'))
      this.quad(key, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], uvFace(z0, z1, y0, y1), c, detail)
    if (!skip.includes('t'))
      this.quad(key, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], strip ? uvFace(x0, x1, 0, 1) : [x0 / s, -z1 / s, x1 / s, -z1 / s, x1 / s, -z0 / s, x0 / s, -z0 / s], c, detail)
    if (!skip.includes('d'))
      this.quad(key, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0 / s, z0 / s, x1 / s, z0 / s, x1 / s, z1 / s, x0 / s, z1 / s], c, detail)
  }
}

// Interior mapping: each glass bay shows a lit room with depth, ceiling
// panels, back wall and furniture silhouettes, without any room geometry.
function glassMaterial(uniforms, shop = false) {
  const m = new T.MeshStandardMaterial({
    color: 0x0b1118,
    metalness: 0.95,
    roughness: 0.06,
    envMapIntensity: 1.15,
  })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos, vWorldN;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvWorldPos=(modelMatrix*vec4(transformed,1.)).xyz;vWorldN=normalize(mat3(modelMatrix)*objectNormal);',
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldPos, vWorldN;
        uniform float uNight, uTime;
        #define SHOP ${shop ? 1 : 0}
        float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
        vec3 room(vec3 P, vec3 N, vec3 D, out float lit){
          vec3 Tn=normalize(vec3(-N.z,0.,N.x));
          vec2 cellSize=vec2(2.6,${FLOOR.toFixed(1)});
          vec2 uv=vec2(dot(P,Tn),P.y-.15);
          vec3 d=vec3(dot(D,Tn),D.y,-dot(D,N));
          vec2 id=floor(uv/cellSize);
          vec2 f=uv-id*cellSize;
          float depth=4.5+2.*h21(id+.31);
          float tx=(d.x>0.?cellSize.x-f.x:-f.x)/(abs(d.x)<1e-4?1e-4:d.x);
          float ty=(d.y>0.?cellSize.y-f.y:-f.y)/(abs(d.y)<1e-4?1e-4:d.y);
          float tz=depth/max(d.z,1e-3);
          float t=min(min(tx,ty),tz);
          vec3 h=vec3(f,0.)+d*t;
          vec2 block=floor(P.xz/${BLOCK.toFixed(1)});
          float face=floor(dot(N.xz,vec2(1.,2.)))*3.;
          // Offices are lit a floor at a time, with a few bays out of step.
          float floorSeed=h21(vec2(id.y,0.)+block*7.1+face);
          float bay=h21(id*vec2(1.,1.37)+block*3.7+face);
          float occupied=step(mix(.72,.58,uNight),mix(floorSeed,bay,.35));
          #if SHOP
          occupied=step(.12,bay);
          #endif
          lit=occupied;
          vec3 office=vec3(1.,.8,.58), cool=vec3(.78,.88,1.);
          vec3 tone=mix(office,cool,step(.6,h21(vec2(id.y,3.)+block)))*(.8+.4*h21(id+9.1));
          #if SHOP
          // Shops glow in brand colours: noodle bars, arcades, clinics.
          float pickTone=h21(id+block*1.7);
          tone=pickTone<.3?vec3(1.,.2,.38):pickTone<.55?vec3(.15,.85,1.):pickTone<.75?vec3(1.,.62,.25):vec3(.85,.92,1.);
          #endif
          vec3 c;
          if(t==ty&&d.y>0.){
            // Ceiling with light panels.
            vec2 q=fract(vec2(h.x/1.3,h.z/1.6));
            float panel=step(.2,q.x)*step(q.x,.8)*step(.3,q.y)*step(q.y,.7);
            c=tone*(.12+.95*panel)*(.55+.45*q.y);
          }else if(t==ty){
            c=tone*.16*(.6+.4*h21(floor(h.xz*2.)));
          }else if(t==tz){
            // Back wall: desks, shelves and a doorway.
            float desk=step(h.y,1.05)*step(.3,fract(h.x/1.7));
            float shelf=step(1.6,h.y)*step(h.y,2.6)*step(.55,h21(id+floor(h.x)));
            c=tone*(.42+.25*smoothstep(0.,3.6,h.y))*(1.-.75*desk)*(1.-.4*shelf);
          }else{
            c=tone*(.3+.18*smoothstep(0.,cellSize.y,h.y));
          }
          #if SHOP
          // Shelving and counters: lit from the ceiling, dark at the floor.
          if(t!=ty||d.y<0.){
            float shelf=.8+.2*step(.35,fract(h.y*1.6));
            c*=shelf*(.12+.88*smoothstep(.2,cellSize.y,h.y));
          }
          #endif
          float fall=exp(-t*.07);
          // Some bays have blinds drawn.
          float blinds=step(.78,h21(id+5.7));
          float slat=step(.5,fract(f.y*5.));
          c=mix(c*fall,vec3(.75,.72,.66)*(.3+.15*slat),blinds*.85);
          #if SHOP
          // Storefront mullions and a transom rail frame each bay.
          float frame=max(1.-step(.07,min(f.x,cellSize.x-f.x)),1.-step(.08,abs(f.y-2.9)));
          c*=1.-frame*.95;
          #endif
          return c;
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec3 D=normalize(vWorldPos-cameraPosition);
          vec3 N=normalize(vWorldN);
          float lit;
          vec3 inside=room(vWorldPos,N,D,lit);
          float facing=clamp(dot(-D,N),0.,1.);
          float fres=pow(1.-facing,4.);
          #if SHOP
          totalEmissiveRadiance+=inside*lit*mix(.22,.75,uNight)*(1.-fres*.8);
          #else
          totalEmissiveRadiance+=inside*lit*mix(.14,.42,uNight*uNight)*(1.-fres*.9);
          #endif
          totalEmissiveRadiance+=inside*(1.-lit)*.03;
        }`,
      )
  }
  return m
}

export function createDistrict(scene, assets, story) {
  const { tex } = assets
  const uniforms = {
    uNight: { value: 0 },
    uTime: { value: 0 },
  }
  const signs = makeSigns()
  const surface = (key, o = {}) => {
    const t = tex[key]
    const m = new T.MeshStandardMaterial({
      map: t.map,
      normalMap: t.normalMap,
      roughnessMap: t.orm,
      metalnessMap: t.orm,
      aoMap: t.orm,
      aoMapIntensity: 0.9,
      metalness: o.metalness ?? 0.5,
      roughness: o.roughness ?? 1,
      color: o.color ?? 0xffffff,
      envMapIntensity: o.env ?? 1,
      normalScale: new T.Vector2(o.normal ?? 1, o.normal ?? 1),
    })
    if (t.emissiveMap) {
      m.emissiveMap = t.emissiveMap
      m.emissive.set(0xffffff)
      m.emissiveIntensity = o.glow ?? 3
    }
    if (t.alpha) {
      m.alphaTest = 0.5
      m.side = T.DoubleSide
    }
    return m
  }
  const materials = {
    glass: glassMaterial(uniforms),
    rivet: surface('rivet', { color: 0x9aa3ad }),
    tech: surface('tech'),
    techColor: surface('techColor'),
    gunmetal: surface('gunmetal', { color: 0x8b93a0 }),
    metal: surface('metal', { color: 0x7d838c }),
    // Facade cladding: architectural composite panels in three finishes.
    cladLight: surface('metal', { color: 0xa9a59c, normal: 0.6, metalness: 0.05, env: 0.6 }),
    cladDark: surface('gunmetal', { color: 0x40454d, normal: 0.7, metalness: 0.25, env: 0.8 }),
    cladBronze: surface('metal', { color: 0x75604a, normal: 0.6, metalness: 0.55, env: 1 }),
    antislip: surface('antislip', { color: 0x8a8f96 }),
    floor: surface('floor', { color: 0x9a9da3, normal: 1.4 }),
    deck: surface('deck'),
    carbon: surface('carbon', { normal: 2 }),
    grate: surface('grate'),
    lights: surface('lights', { glow: 4 }),
    trim: surface('trim', { normal: 1.4 }),
    trim2: surface('trim2'),
    asphalt: surface('asphalt', { normal: 1.3, roughness: 0.85 }),
    pillar: surface('pillar'),
    sign: new T.MeshStandardMaterial({
      side: T.DoubleSide,
      color: 0x050608,
      emissive: 0xffffff,
      emissiveMap: signs,
      emissiveIntensity: 2.2,
      roughness: 0.35,
      metalness: 0.2,
    }),
    paint: new T.MeshStandardMaterial({ color: 0xc9c6bb, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -2 }),
    glow: new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  }
  materials.shop = glassMaterial(uniforms, true)
  materials.shop.customProgramCacheKey = () => 'shop-glass'

  const sectors = new Map()
  const mesher = (x, z) => {
    const key = Math.floor(x / (BLOCK * SECTOR)) + ',' + Math.floor(z / (BLOCK * SECTOR))
    if (!sectors.has(key)) sectors.set(key, new Mesher())
    return sectors.get(key)
  }
  const buildings = []
  const placements = []
  const lamps = []
  const place = (type, x, y, z, rot = 0, scale = 1) => placements.push({ type, x, y, z, rot, scale })
  const solid = (x, z, w, d, h, y0 = 0) => buildings.push({ x, z, w, d, h, y0 })

  // Plazas for the guardian fights: the four lots around each arena stay open.
  const arenas = []
  for (const chapter of story)
    for (const e of chapter.slice(2)) if (e.type === 'boss') arenas.push([e.x, e.z])
  const open = (i, j) => arenas.some(([x, z]) => (i === x || i === x - 1) && (j === z || j === z - 1))

  // Flight routes stay clear: towers under a gate path are capped below it.
  const caps = new Map()
  const cap = (i, j, h) => {
    const k = i + ',' + j
    caps.set(k, Math.min(caps.get(k) ?? Infinity, h))
  }
  for (const chapter of story)
    for (const e of chapter.slice(2)) {
      if (e.type !== 'run') continue
      for (let n = 1; n < e.path.length; n++) {
        const [ax, az, ay] = e.path[n - 1],
          [bx, bz, by] = e.path[n]
        const steps = Math.ceil(Math.hypot(bx - ax, bz - az) * BLOCK / 3)
        for (let k = 0; k <= steps; k++) {
          const u = k / steps
          const x = (ax + (bx - ax) * u) * BLOCK,
            z = (az + (bz - az) * u) * BLOCK,
            y = ay + (by - ay) * u
          for (const dx of [-7, 0, 7])
            for (const dz of [-7, 0, 7]) cap(Math.floor((x + dx) / BLOCK), Math.floor((z + dz) / BLOCK), y - 14)
        }
      }
    }
  // The campaign starts on the roof of the lot south of the first route;
  // keep the lots toward the first gate lower so the opening shot is clear.
  cap(1, 0, 60)
  cap(1, -1, 44)
  cap(0, -1, 48)

  let seed = 2089
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const pick = (list) => list[Math.floor(rnd() * list.length)]

  // ---------- Streets ----------
  for (let k = -HALF; k <= HALF; k++)
    for (let m = -HALF; m < HALF; m++) {
      for (const axis of [0, 1]) {
        // The avenue corridor lays its own carriageways.
        if (axis === 0 && (k === AVENUE || k === AVENUE + 1)) continue
        if (axis === 1 && m === AVENUE) continue
        const c = k * BLOCK,
          a = m * BLOCK + WALK,
          b = (m + 1) * BLOCK - WALK
        const P = (along, across, y) => (axis ? [along, y, c + across] : [c + across, y, along])
        const M = mesher(...(axis ? [(a + b) / 2, c] : [c, (a + b) / 2]))
        const len = b - a
        // Road strip from the atlas: edge lines, dashed centre.
        const u0 = a / 29,
          u1 = b / 29
        const uv = [u0, 0.995, u1, 0.995, u1, 0.758, u0, 0.758]
        if (axis) M.quad('asphalt', P(a, ROAD, 0), P(b, ROAD, 0), P(b, -ROAD, 0), P(a, -ROAD, 0), uv)
        else M.quad('asphalt', P(a, -ROAD, 0), P(b, -ROAD, 0), P(b, ROAD, 0), P(a, ROAD, 0), [u0, 0.758, u1, 0.758, u1, 0.995, u0, 0.995])
        for (const s of [-1, 1]) {
          // Raised walkway, curb face and gutter.
          const lo = s * ROAD,
            hi = s * WALK
          if (axis) {
            M.box('floor', a, 0, Math.min(c + lo, c + hi), b, CURB, Math.max(c + lo, c + hi), { scale: 2, skip: 'dlr' })
          } else M.box('floor', Math.min(c + lo, c + hi), 0, a, Math.max(c + lo, c + hi), CURB, b, { scale: 2, skip: 'dfb' })
          // Street lamps every half block on alternating sides.
          for (const f of [0.25, 0.75]) {
            if ((f > 0.5) !== (s > 0)) continue
            const along = a + (b - a) * f
            const pole = P(along, s * (ROAD + 0.55), CURB)
            lamps.push({ x: pole[0], z: pole[2], axis, side: s, along })
          }
        }
        // Crosswalk bars at both ends.
        for (const end of [a + 1.2, b - 1.2])
          for (let i = -3; i <= 3; i++) {
            const w = 0.38,
              x = i * 1
            const p0 = P(end - 0.9, x - w, 0.012),
              p1 = P(end + 0.9, x - w, 0.012),
              p2 = P(end + 0.9, x + w, 0.012),
              p3 = P(end - 0.9, x + w, 0.012)
            if (axis) M.quad('paint', p0, p3, p2, p1)
            else M.quad('paint', p0, p1, p2, p3)
          }
      }
    }
  // Intersections: plain asphalt and corner walkways.
  for (let k = -HALF; k <= HALF; k++)
    for (let m = -HALF; m <= HALF; m++) {
      if (k === AVENUE || k === AVENUE + 1) continue
      const x = k * BLOCK,
        z = m * BLOCK
      const M = mesher(x, z)
      // Plain asphalt from the bottom of the atlas, laid as a cross.
      const flat = (x0, z0, x1, z1) =>
        M.quad('asphalt', [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [x0 / 26, 0.012 + 0.0016 * z1, x1 / 26, 0.012 + 0.0016 * z1, x1 / 26, 0.1, x0 / 26, 0.1])
      flat(x - WALK, z - ROAD, x + WALK, z + ROAD)
      flat(x - ROAD, z + ROAD, x + ROAD, z + WALK)
      flat(x - ROAD, z - WALK, x + ROAD, z - ROAD)
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const ax = x + sx * ROAD,
            bx = x + sx * WALK,
            az = z + sz * ROAD,
            bz = z + sz * WALK
          M.box('floor', Math.min(ax, bx), 0, Math.min(az, bz), Math.max(ax, bx), CURB, Math.max(az, bz), { scale: 2, skip: 'd' })
        }
    }


  // ---------- Meridian Avenue ----------
  // A boulevard between building faces: walks, two three-lane carriageways,
  // a median under the expressway, and full-width crossings at each street.
  const W0 = AVENUE * BLOCK - WALK,
    W1 = (AVENUE + 1) * BLOCK + WALK,
    AV_WALK = 9,
    MEDIAN = 1.5
  // Plain asphalt comes from a narrow atlas band, so lay it in strips.
  function asphalt(M, x0, z0, x1, z1, alongZ) {
    const across = alongZ ? x1 - x0 : z1 - z0
    const n = Math.ceil(across / 2.3)
    for (let i = 0; i < n; i++) {
      const a = i / n,
        b = (i + 1) / n
      if (alongZ) {
        const xa = x0 + across * a,
          xb = x0 + across * b
        M.quad('asphalt', [xa, 0, z0], [xa, 0, z1], [xb, 0, z1], [xb, 0, z0], [z0 / 26, 0.012, z1 / 26, 0.012, z1 / 26, 0.1, z0 / 26, 0.1])
      } else {
        const za = z0 + across * a,
          zb = z0 + across * b
        M.quad('asphalt', [x0, 0, zb], [x1, 0, zb], [x1, 0, za], [x0, 0, za], [x0 / 26, 0.012, x1 / 26, 0.012, x1 / 26, 0.1, x0 / 26, 0.1])
      }
    }
  }
  const paintZ = (M, x0, x1, z0, z1) => M.quad('paint', [x0, 0.012, z0], [x0, 0.012, z1], [x1, 0.012, z1], [x1, 0.012, z0])
  for (let j = -HALF; j <= HALF; j++) {
    const zc = j * BLOCK
    const M = mesher(AVENUE_X, zc)
    // Crossing with the side street.
    asphalt(M, W0, zc - ROAD, W1, zc + ROAD, false)
    if (j === HALF) continue
    const z0 = zc + ROAD,
      z1 = (j + 1) * BLOCK - ROAD
    const S = mesher(AVENUE_X, (z0 + z1) / 2)
    for (const [x0, x1] of [
      [W0 + AV_WALK, AVENUE_X - MEDIAN],
      [AVENUE_X + MEDIAN, W1 - AV_WALK],
    ]) {
      asphalt(S, x0, z0, x1, z1, true)
      // Lane lines: solid edges, dashed dividers.
      paintZ(S, x0 + 0.25, x0 + 0.4, z0, z1)
      paintZ(S, x1 - 0.4, x1 - 0.25, z0, z1)
      for (const lx of [x0 + 3.5, x0 + 7])
        for (let z = z0 + 2; z + 3 < z1; z += 9) paintZ(S, lx - 0.07, lx + 0.07, z, z + 3)
      // Zebra crossings at both ends of the block.
      for (const end of [z0 + 1.4, z1 - 1.4])
        for (let x = x0 + 0.8; x < x1 - 0.6; x += 1.1) paintZ(S, x, x + 0.6, end - 0.9, end + 0.9)
    }
    // Walks and the median island.
    S.box('floor', W0, 0, z0, W0 + AV_WALK, CURB, z1, { scale: 2, skip: 'd' })
    S.box('floor', W1 - AV_WALK, 0, z0, W1, CURB, z1, { scale: 2, skip: 'd' })
    S.box('floor', AVENUE_X - MEDIAN, 0, z0, AVENUE_X + MEDIAN, CURB + 0.06, z1, { scale: 2, skip: 'd' })
    S.box('tech', AVENUE_X - 0.3, CURB, z0 + 1, AVENUE_X + 0.3, CURB + 0.85, z1 - 1, { scale: 3, skip: 'd' })
    // Lamps on alternating walks, arms reaching over the traffic.
    lamps.push({ x: W0 + AV_WALK - 0.55, z: zc + 8, axis: 0, side: -1, along: zc + 8 })
    lamps.push({ x: W1 - AV_WALK + 0.55, z: zc + 22, axis: 0, side: 1, along: zc + 22 })
    // Rovers parked in the kerb lanes.
    for (const [lane, rot] of [
      [W0 + AV_WALK + 1.75, 0],
      [W1 - AV_WALK - 1.75, Math.PI],
    ])
      if (rnd() < 0.55) place('car', lane, 0, z0 + 4 + rnd() * (z1 - z0 - 8), rot + (rnd() - 0.5) * 0.06, 0.33)
    // Street furniture on the walks.
    if (rnd() < 0.5) place(pick(['barrier', 'transitBarrier', 'crateLid']), W0 + 3 + rnd() * 3, CURB, z0 + 3 + rnd() * 17, rnd() * 3, 1)
    if (rnd() < 0.5) place(pick(['barrel', 'tankTriple', 'machine']), W1 - 3 - rnd() * 3, CURB, z0 + 3 + rnd() * 17, rnd() * 3, 1)
  }

  // ---------- Buildings ----------
  function glow(M, x0, y0, z0, x1, y1, z1, rgb, skip = 'd') {
    M.box('glow', x0, y0, z0, x1, y1, z1, { col: rgb, skip, detail: true })
  }
  const neon = [
    [0.3, 2.6, 3.2],
    [3.4, 0.5, 0.25],
    [3.2, 1.6, 0.3],
    [2.8, 0.5, 2.2],
    [2.2, 2.6, 3.4],
  ]
  // Curtain wall facade between y0 and y1 on a rectangular footprint.
  function curtain(M, x0, z0, x1, z1, y0, y1, frame) {
    M.box('glass', x0, y0, z0, x1, y1, z1, { skip: 'td' })
    // Floor slabs and vertical fins.
    for (let y = y0 + FLOOR; y < y1 - 0.5; y += FLOOR)
      M.box(frame, x0 - 0.22, y - 0.2, z0 - 0.22, x1 + 0.22, y + 0.2, z1 + 0.22, { scale: 2, skip: 'd', detail: true })
    const fins = (a, b, fixed, along, out) => {
      const n = Math.max(1, Math.round((b - a) / 2.6))
      const f0 = Math.min(fixed, fixed + out * 0.42),
        f1 = Math.max(fixed, fixed + out * 0.42)
      for (let i = 1; i < n; i++) {
        const t = a + ((b - a) * i) / n
        if (along === 'x') M.box(frame, t - 0.07, y0, f0, t + 0.07, y1, f1, { scale: 2, skip: 'dt', detail: true })
        else M.box(frame, f0, y0, t - 0.07, f1, y1, t + 0.07, { scale: 2, skip: 'dt', detail: true })
      }
    }
    fins(x0, x1, z1, 'x', 1)
    fins(x0, x1, z0, 'x', -1)
    fins(z0, z1, x1, 'z', 1)
    fins(z0, z1, x0, 'z', -1)
    // Corner columns.
    for (const [cx, cz] of [
      [x0, z0],
      [x1, z0],
      [x0, z1],
      [x1, z1],
    ])
      M.box(frame, cx - 0.45, y0, cz - 0.45, cx + 0.45, y1, cz + 0.45, { scale: 2, skip: 'd' })
  }
  // Clad facade with recessed ribbon windows on every floor.
  function ribbon(M, x0, z0, x1, z1, y0, y1, clad) {
    const r = 0.35
    M.box('glass', x0 + r, y0, z0 + r, x1 - r, y1, z1 - r, { skip: 'td' })
    for (let y = y0; y < y1 - 0.01; y += FLOOR) {
      const top = Math.min(y1, y + FLOOR)
      const sill = y + 1.05,
        head = y + 3.05
      // Spandrel below and lintel above the glass band.
      M.box(clad, x0, y, z0, x1, Math.min(sill, top), z1, { scale: 9, skip: 'd' })
      if (head < top) M.box(clad, x0, head, z0, x1, top, z1, { scale: 9, skip: 'd' })
      // Sill and head reveals return into the recess.
      M.box('gunmetal', x0 - 0.06, sill - 0.08, z0 - 0.06, x1 + 0.06, sill, z1 + 0.06, { scale: 2, skip: 'd', detail: true })
      // Mullions inside the recess.
      for (const [a, b, fixed, axis] of [
        [x0, x1, z1 - r, 'x'],
        [x0, x1, z0 + r, 'x'],
        [z0, z1, x1 - r, 'z'],
        [z0, z1, x0 + r, 'z'],
      ]) {
        const n = Math.max(1, Math.round((b - a) / 2.6))
        for (let i = 1; i < n; i++) {
          const t = a + ((b - a) * i) / n
          if (axis === 'x') M.box('gunmetal', t - 0.06, sill, fixed - 0.12, t + 0.06, head, fixed + 0.12, { scale: 2, skip: 'dt', detail: true })
          else M.box('gunmetal', fixed - 0.12, sill, t - 0.06, fixed + 0.12, head, t + 0.06, { scale: 2, skip: 'dt', detail: true })
        }
      }
    }
  }
  function roof(M, x0, z0, x1, z1, y, trimColor, big) {
    M.box('antislip', x0, y - 0.3, z0, x1, y, z1, { scale: 3, skip: 'dfblr' })
    // Parapet with a strip of the trim atlas.
    const t = 0.4,
      h = 1.2
    for (const [a, b, c, d] of [
      [x0, z0, x1, z0 + t],
      [x0, z1 - t, x1, z1],
      [x0, z0 + t, x0 + t, z1 - t],
      [x1 - t, z0 + t, x1, z1 - t],
    ])
      M.box('trim', a, y, b, c, y + h, d, { strip: [0, 0.865, 0, 1], tile: 6 })
    if (trimColor) glow(M, x0 - 0.05, y + h - 0.12, z0 - 0.05, x1 + 0.05, y + h, z1 + 0.05, trimColor, 'dt')
    // Rooftop plant: from the prop library.
    const cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2,
      w = x1 - x0,
      d = z1 - z0
    const r = () => (rnd() - 0.5)
    if (w > 7) {
      place(pick(['machine', 'reactor', 'machine', 'containerB']), cx + r() * w * 0.4, y, cz + r() * d * 0.4, Math.floor(rnd() * 4) * Math.PI / 2, big ? 1.4 : 1)
      if (rnd() < 0.7) place(pick(['tankTriple', 'tank', 'tankTall']), x0 + 1.4, y, z0 + 1.4 + rnd() * (d - 3), 0, 1.6)
      if (rnd() < 0.6) place('machine', x1 - 2, y, z1 - 2, Math.PI, 1)
      if (rnd() < 0.5) place('pipe', cx, y + 0.45, z0 + 1.2, Math.PI / 2, 1)
    }
    // Antenna mast with an aviation beacon.
    if (rnd() < 0.55) {
      const ax = x0 + 1 + rnd() * (w - 2),
        az = z0 + 1 + rnd() * (d - 2),
        ah = 6 + rnd() * 12
      M.box('gunmetal', ax - 0.12, y, az - 0.12, ax + 0.12, y + ah, az + 0.12, { scale: 1, detail: true })
      M.box('gunmetal', ax - 0.5, y + ah * 0.6, az - 0.05, ax + 0.5, y + ah * 0.6 + 0.1, az + 0.05, { scale: 1, detail: true })
      glow(M, ax - 0.2, y + ah, az - 0.2, ax + 0.2, y + ah + 0.4, az + 0.2, [6, 0.25, 0.15], '')
    }
  }
  function storefront(M, x0, z0, x1, z1, h, color) {
    // Recessed shop glazing, a cladding band, and a lit awning.
    const r = 0.5
    M.box('shop', x0 + r, CURB, z0 + r, x1 - r, h - 1.2, z1 - r, { skip: 'td' })
    M.box('tech', x0, h - 1.2, z0, x1, h, z1, { scale: 4.5, skip: 'd' })
    M.box('tech', x0, CURB, z0, x1, 0.75, z1, { scale: 4.5, skip: 'dt' })
    for (const [cx, cz] of [
      [x0, z0],
      [x1, z0],
      [x0, z1],
      [x1, z1],
    ])
      M.box('pillar', cx - 0.55, CURB, cz - 0.55, cx + 0.55, h, cz + 0.55, { scale: 3 })
    // Awnings over each street face.
    const y = h - 1.25,
      o = 1.6
    M.box('carbon', x0 - o, y, z1, x1 + o, y + 0.25, z1 + o, { scale: 2, detail: true })
    M.box('carbon', x0 - o, y, z0 - o, x1 + o, y + 0.25, z0, { scale: 2, detail: true })
    M.box('carbon', x1, y, z0, x1 + o, y + 0.25, z1, { scale: 2, detail: true })
    M.box('carbon', x0 - o, y, z0, x0, y + 0.25, z1, { scale: 2, detail: true })
    glow(M, x0 - o, y - 0.06, z1 + o - 0.12, x1 + o, y, z1 + o, color)
    glow(M, x0 - o, y - 0.06, z0 - o, x1 + o, y, z0 - o + 0.12, color)
    // Lit fascia signs above the awnings, cropped from the neon atlas.
    for (let f = 0; f < 4; f++) {
      if (rnd() < 0.3) continue
      const index = Math.floor(rnd() * 16)
      const u = (index % 4) * 0.25 + 0.01,
        v = 0.99 - Math.floor(index / 4) * 0.25 - 0.08
      const uv = [u, v - 0.075, u + 0.23, v - 0.075, u + 0.23, v, u, v]
      const along = f < 2 ? x1 - x0 : z1 - z0
      const w = Math.min(along - 3, 5 + rnd() * 3),
        c = f < 2 ? (x0 + x1) / 2 + (rnd() - 0.5) * (along - w - 2) : (z0 + z1) / 2 + (rnd() - 0.5) * (along - w - 2)
      const sy = h - 1.1,
        sh = w * 0.3 > 1 ? 1 : w * 0.3,
        e = 0.06
      if (f === 0) M.quad('sign', [c - w / 2, sy, z1 + e], [c + w / 2, sy, z1 + e], [c + w / 2, sy + sh, z1 + e], [c - w / 2, sy + sh, z1 + e], uv)
      if (f === 1) M.quad('sign', [c + w / 2, sy, z0 - e], [c - w / 2, sy, z0 - e], [c - w / 2, sy + sh, z0 - e], [c + w / 2, sy + sh, z0 - e], uv)
      if (f === 2) M.quad('sign', [x1 + e, sy, c + w / 2], [x1 + e, sy, c - w / 2], [x1 + e, sy + sh, c - w / 2], [x1 + e, sy + sh, c + w / 2], uv)
      if (f === 3) M.quad('sign', [x0 - e, sy, c - w / 2], [x0 - e, sy, c + w / 2], [x0 - e, sy + sh, c + w / 2], [x0 - e, sy + sh, c - w / 2], uv)
    }
  }
  function blade(M, x, y, z, nx, nz, h, index) {
    // Vertical neon sign projecting from the facade, double sided.
    const w = 1.6,
      t = 0.18
    const ex = nz !== 0 ? 0 : nx * w,
      ez = nx !== 0 ? 0 : nz * w
    const u = (index % 4) * 0.25 + 0.01,
      v = 0.99 - Math.floor(index / 4) * 0.25
    const uv = [u, v - 0.235, u + 0.235, v - 0.235, u + 0.235, v, u, v]
    const a = [x, y, z],
      b = [x + ex, y, z + ez],
      c = [x + ex, y + h, z + ez],
      d = [x, y + h, z]
    const side = (k) => k.map((v, i) => v + (i === 0 ? (nz ? t : 0) : i === 2 ? (nx ? t : 0) : 0))
    M.quad('sign', a, b, c, d, uv, null, true)
    M.quad('sign', side(b), side(a), side(d), side(c), uv, null, true)
    M.box('gunmetal', Math.min(x, x + ex) - 0.05, y - 0.1, Math.min(z, z + ez) - 0.05, Math.max(x, x + ex) + 0.05 + (nz ? t : 0), y, Math.max(z, z + ez) + 0.05 + (nx ? t : 0), { scale: 1, detail: true })
  }
  function billboard(M, x0, z0, x1, z1, y, h, face, index) {
    const u = (index % 4) * 0.25 + 0.005,
      v = 0.995 - Math.floor(index / 4) * 0.25
    const uv = [u, v - 0.24, u + 0.24, v - 0.24, u + 0.24, v, u, v]
    const o = 0.6
    if (face === 0) M.quad('sign', [x0, y, z1 + o], [x1, y, z1 + o], [x1, y + h, z1 + o], [x0, y + h, z1 + o], uv)
    if (face === 1) M.quad('sign', [x1, y, z0 - o], [x0, y, z0 - o], [x0, y + h, z0 - o], [x1, y + h, z0 - o], uv)
    if (face === 2) M.quad('sign', [x1 + o, y, z1], [x1 + o, y, z0], [x1 + o, y + h, z0], [x1 + o, y + h, z1], uv)
    if (face === 3) M.quad('sign', [x0 - o, y, z0], [x0 - o, y, z1], [x0 - o, y + h, z1], [x0 - o, y + h, z0], uv)
  }

  const towers = []
  for (let i = -HALF; i < HALF; i++)
    for (let j = -HALF; j < HALF; j++) {
      const x0 = i * BLOCK + WALK,
        z0 = j * BLOCK + WALK,
        x1 = (i + 1) * BLOCK - WALK,
        z1 = (j + 1) * BLOCK - WALK
      if (i === AVENUE) continue
      const cx = (x0 + x1) / 2,
        cz = (z0 + z1) / 2
      const M = mesher(cx, cz)
      if (open(i, j)) {
        // Arena plaza: deck plating with a lit ring.
        M.box('floor', x0 - WALK + ROAD, 0, z0 - WALK + ROAD, x1 + WALK - ROAD, CURB, z1 + WALK - ROAD, { scale: 2.5, skip: 'd' })
        continue
      }
      const d = Math.hypot(cx, cz) / (HALF * BLOCK)
      const landmark = (i === -2 && j === -2) || (i === -4 && j === 3) || (i === 4 && j === -4) || (i === -5 && j === -5)
      let H = 22 + Math.pow(Math.max(0, 1 - d), 1.3) * 105 * (0.45 + 0.9 * rnd())
      if (landmark) H = i === -2 ? 172 : 128 + rnd() * 20
      H = Math.min(H, caps.get(i + ',' + j) ?? Infinity)
      H = Math.max(16, Math.floor((H - 8) / FLOOR) * FLOOR + 8)
      const style = landmark ? 0 : pick([0, 0, 1, 1, 2])
      const trimColor = landmark ? [0.35, 2.2, 3] : rnd() < 0.22 ? pick([[0.3, 1.9, 2.6], [2.6, 0.45, 0.3], [2.4, 2.1, 1.7]]) : null
      const podium = 8
      storefront(M, x0, z0, x1, z1, podium, pick(neon))
      solid(cx, cz, x1 - x0 + 3.2, z1 - z0 + 3.2, podium - 1)
      // Tiers step back as the tower rises.
      let a0 = x0 + 0.6,
        b0 = z0 + 0.6,
        a1 = x1 - 0.6,
        b1 = z1 - 0.6
      let y = podium
      const tiers = landmark ? 3 : H > 70 ? 2 : 1
      const clad = pick(['cladLight', 'cladDark', 'cladBronze', 'cladDark', 'tech'])
      for (let k = 0; k < tiers; k++) {
        const top = k === tiers - 1 ? H : Math.round((y + (H - y) * (landmark ? 0.5 : 0.62)) / FLOOR) * FLOOR + podium % FLOOR
        if (style === 0) curtain(M, a0, b0, a1, b1, y, top, 'gunmetal')
        else ribbon(M, a0, b0, a1, b1, y, top, clad)
        solid(cx, cz, a1 - a0 + 1, b1 - b0 + 1, top)
        // Light strips up the corners of some towers.
        if (trimColor && landmark)
          for (const [px, pz] of [
            [a0, b0],
            [a1, b0],
            [a0, b1],
            [a1, b1],
          ])
          {
            // A thin lit seam on the outer edge of each corner column.
            const ex = px + (px === a0 ? -0.47 : 0.47),
              ez = pz + (pz === b0 ? -0.47 : 0.47)
            glow(M, ex - 0.07, y, ez - 0.07, ex + 0.07, top, ez + 0.07, trimColor, 'dt')
          }
        if (k < tiers - 1) {
          roof(M, a0, b0, a1, b1, top, trimColor, false)
          const inset = landmark ? 2.4 : 2
          a0 += inset
          b0 += inset
          a1 -= inset
          b1 -= inset
        } else roof(M, a0, b0, a1, b1, top, trimColor, true)
        y = top
      }
      towers.push({ x: cx, z: cz, h: H, landmark })
      // Towers lining the avenue carry stacked giant screens toward it.
      const facing = i === AVENUE - 1 ? 2 : i === AVENUE + 1 ? 3 : -1
      if (facing >= 0)
        for (let by = podium + 2, n = 0; by + 12 < Math.min(H, 70) && n < 3; by += 16 + rnd() * 10, n++)
          if (rnd() < 0.75) billboard(M, x0 + 0.6, z0 + 2, x1 - 0.6, z1 - 2, by, 10 + rnd() * 4, facing, Math.floor(rnd() * 16))
      // Vertical blade signs at street corners and large billboards.
      const index = Math.floor(rnd() * 16)
      if (rnd() < 0.75) blade(M, x1, podium + 1, z1 - 0.4, 1, 0, 7 + rnd() * 5, index)
      if (rnd() < 0.5) blade(M, x0 - 1.6, podium + 1.5, z0 + 0.4, 1, 0, 6 + rnd() * 4, (index + 5) % 16)
      if (rnd() < 0.6) blade(M, x1, podium + 0.5, (z0 + z1) / 2, 1, 0, 5 + rnd() * 6, (index + 9) % 16)
      if (rnd() < 0.6) blade(M, (x0 + x1) / 2, podium + 0.5, z1, 0, 1, 5 + rnd() * 6, (index + 11) % 16)
      if (rnd() < 0.4) blade(M, x0 - 1.6, podium + 0.5, (z0 + z1) / 2, 1, 0, 4 + rnd() * 5, (index + 13) % 16)
      if (H > 40 && rnd() < 0.55) {
        const by = podium + 6 + rnd() * Math.min(30, H - podium - 22)
        billboard(M, a0 + 1.5, b0 + 1.5, a1 - 1.5, b1 - 1.5, by, Math.min(12, (a1 - a0) * 0.7), Math.floor(rnd() * 4), (index + 3) % 16)
      }
      // Street clutter around the podium.
      if (rnd() < 0.5) place(pick(['crateTall', 'crate', 'barrel', 'crateLid']), x0 + 0.8, CURB, z1 + 1.6, rnd() * 3, 1)
      if (rnd() < 0.35) place('barrel', x1 - 0.6, CURB, z0 - 1.5, rnd() * 3, 1)
      if (rnd() < 0.2) place('extinguisher', x1 + 0.3, CURB, z1 - 1.2, -Math.PI / 2, 1)
    }

  // Skybridges link some neighbouring towers across the streets.
  for (let n = 0; n < 14; n++) {
    const t = towers[Math.floor(rnd() * towers.length)]
    const axis = rnd() < 0.5
    const other = towers.find((o) => (axis ? o.x === t.x + BLOCK && o.z === t.z : o.z === t.z + BLOCK && o.x === t.x))
    if (!other) continue
    const y = 24 + Math.floor(rnd() * Math.max(1, (Math.min(t.h, other.h) - 40) / FLOOR)) * FLOOR
    if (y > Math.min(t.h, other.h) - 12) continue
    const M = mesher(t.x, t.z)
    const w = 2.2
    const [x0, z0, x1, z1] = axis
      ? [t.x + 9, t.z - w, other.x - 9, t.z + w]
      : [t.x - w, t.z + 9, t.x + w, other.z - 9]
    M.box('gunmetal', x0, y - 0.6, z0, x1, y, z1, { scale: 2 })
    M.box('glass', x0, y, z0, x1, y + 3, z1, { skip: 'd' })
    M.box('gunmetal', x0, y + 3, z0, x1, y + 3.4, z1, { scale: 2 })
    glow(M, x0, y - 0.66, z0 + (axis ? 0.3 : 0), x1, y - 0.6, z1 - (axis ? 0.3 : 0), [0.25, 2.2, 3])
    solid((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, y + 3.4, y - 0.6)
  }


  // ---------- Expressway over the avenue median ----------
  {
    const x0 = AVENUE_X - DECK.half,
      x1 = AVENUE_X + DECK.half
    for (let j = -HALF; j < HALF; j++) {
      const z0 = j * BLOCK,
        z1 = (j + 1) * BLOCK,
        zc = z0 + BLOCK / 2
      const M = mesher(AVENUE_X, zc)
      // Box girder with a lit soffit edge and two carriageways on top.
      M.box('gunmetal', x0, DECK.y, z0, x1, DECK.top, z1, { scale: 3, skip: 'tfb' })
      for (const c of [AVENUE_X - 3.5, AVENUE_X + 3.5])
        M.quad('asphalt', [c - 3.5, DECK.top, z0], [c - 3.5, DECK.top, z1], [c + 3.5, DECK.top, z1], [c + 3.5, DECK.top, z0], [z0 / 29, 0.758, z1 / 29, 0.758, z1 / 29, 0.995, z0 / 29, 0.995])
      for (const [a, b] of [
        [x0 - 0.1, x0 + 0.35],
        [x1 - 0.35, x1 + 0.1],
      ])
        M.box('trim', a, DECK.top, z0, b, DECK.top + 1.1, z1, { strip: [0, 0.865, 0, 1], tile: 6, skip: 'fb' })
      for (const [a, s] of [
        [x0, -1],
        [x1, 1],
      ]) {
        glow(M, a + s * 0.12 - 0.06, DECK.y - 0.05, z0, a + s * 0.12 + 0.06, DECK.y + 0.04, z1, [0.25, 2.1, 3], 'tfb')
        glow(M, a + s * 0.1 - 0.04, DECK.top + 0.86, z0, a + s * 0.1 + 0.04, DECK.top + 0.94, z1, [3.4, 0.35, 0.25], 'fb')
      }
      // Hammerhead pier mid-block, clear of the crossings.
      M.box('cladDark', AVENUE_X - 0.9, CURB, zc - 0.9, AVENUE_X + 0.9, DECK.y - 0.8, zc + 0.9, { scale: 4 })
      M.box('gunmetal', x0 + 1, DECK.y - 0.8, zc - 1.1, x1 - 1, DECK.y, zc + 1.1, { scale: 2 })
      solid(AVENUE_X, zc, 1.8, 1.8, DECK.y)
      solid(AVENUE_X, zc, x1 - x0, BLOCK, DECK.top, DECK.y - 0.8)
    }
  }

  // Street lamps: steel pole, outreach arm and a lit head; the light pool on
  // the road is an additive decal so dozens of lamps cost one draw.
  const poolCanvas = document.createElement('canvas')
  poolCanvas.width = poolCanvas.height = 128
  const pc = poolCanvas.getContext('2d')
  const grad = pc.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.35, 'rgba(255,255,255,.45)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  pc.fillStyle = grad
  pc.fillRect(0, 0, 128, 128)
  const poolMaterial = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(poolCanvas),
    color: 0xffb070,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  const pools = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolMaterial, lamps.length)
  const dummy = new T.Object3D()
  lamps.forEach((l, n) => {
    const M = mesher(l.x, l.z)
    const h = 7.5,
      reach = 2.2
    const dir = -l.side
    const hx = l.axis ? l.x : l.x + dir * reach,
      hz = l.axis ? l.z + dir * reach : l.z
    M.box('gunmetal', l.x - 0.12, CURB, l.z - 0.12, l.x + 0.12, CURB + h, l.z + 0.12, { scale: 1, detail: true })
    M.box('gunmetal', Math.min(l.x, hx) - 0.08, CURB + h - 0.15, Math.min(l.z, hz) - 0.08, Math.max(l.x, hx) + 0.08, CURB + h, Math.max(l.z, hz) + 0.08, { scale: 1, detail: true })
    M.box('gunmetal', hx - 0.35, CURB + h - 0.35, hz - 0.35, hx + 0.35, CURB + h - 0.12, hz + 0.35, { scale: 1, detail: true })
    glow(M, hx - 0.28, CURB + h - 0.38, hz - 0.28, hx + 0.28, CURB + h - 0.35, hz + 0.28, [5, 3.4, 2.1], 't')
    dummy.position.set(hx, 0.03, hz)
    dummy.scale.setScalar(9)
    dummy.updateMatrix()
    pools.setMatrixAt(n, dummy.matrix)
  })
  pools.renderOrder = 1
  scene.add(pools)

  // Light falling through rain and haze: a soft additive cone under each
  // lamp head, brightest at the lamp and fading to the street.
  const coneMaterial = new T.ShaderMaterial({
    uniforms: { strength: { value: 0 }, tint: { value: new T.Color(1, 0.7, 0.45) } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    vertexShader: `
      varying float vH, vDist;
      varying vec3 vN, vV;
      void main(){
        vH=1.+position.y/7.4;
        vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);
        vN=normalize(normalMatrix*mat3(instanceMatrix)*normal);
        vV=-mv.xyz;
        vDist=length(mv.xyz);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform float strength;
      uniform vec3 tint;
      varying float vH, vDist;
      varying vec3 vN, vV;
      void main(){
        float edge=pow(abs(dot(normalize(vN),normalize(vV))),2.2);
        float a=strength*edge*mix(.04,1.,vH*vH)*smoothstep(1.5,7.,vDist)*(1.-smoothstep(110.,200.,vDist));
        gl_FragColor=vec4(tint*a,1.);
      }`,
  })
  const cones = new T.InstancedMesh(new T.CylinderGeometry(0.28, 3.3, 7.4, 20, 1, true).translate(0, -3.7, 0), coneMaterial, lamps.length)
  lamps.forEach((l, n) => {
    const dir = -l.side
    dummy.position.set(l.axis ? l.x : l.x + dir * 2.2, CURB + 7.5 - 0.36, l.axis ? l.z + dir * 2.2 : l.z)
    dummy.scale.setScalar(1)
    dummy.updateMatrix()
    cones.setMatrixAt(n, dummy.matrix)
  })
  cones.renderOrder = 2
  cones.frustumCulled = false
  scene.add(cones)

  // ---------- Build meshes ----------
  const meshes = []
  for (const [key, M] of sectors) {
    for (const [name, p] of M.parts) {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(p.pos, 3))
      g.setAttribute('normal', new T.Float32BufferAttribute(p.nrm, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(p.uv, 2))
      if (p.col.length) g.setAttribute('color', new T.Float32BufferAttribute(p.col, 3))
      g.setIndex(p.low.concat(p.idx))
      g.computeBoundingBox()
      g.computeBoundingSphere()
      const mesh = new T.Mesh(g, materials[name])
      mesh.name = 'district:' + key + ':' + name
      const isGlow = name === 'glow' || name === 'paint'
      mesh.castShadow = !isGlow && name !== 'asphalt' && name !== 'sign'
      mesh.receiveShadow = name !== 'glow'
      // Fine detail drops out beyond 260 m, the silhouette stays.
      const low = p.low.length,
        full = low + p.idx.length
      if (p.idx.length) {
        const bounds = g.boundingBox
        mesh.onBeforeRender = (_, __, camera) => {
          g.setDrawRange(0, bounds.distanceToPoint(camera.position) > 260 ? low : full)
        }
      }
      scene.add(mesh)
      meshes.push(mesh)
    }
  }

  // Instanced props from the library.
  const groups = new Map()
  for (const p of placements) {
    if (!groups.has(p.type)) groups.set(p.type, [])
    groups.get(p.type).push(p)
  }
  for (const [type, list] of groups) {
    const source = assets.props[type]
    if (!source) continue
    const box = new T.Box3().setFromObject(source)
    const offset = new T.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2)
    source.updateMatrixWorld(true)
    source.traverse((o) => {
      if (!o.isMesh) return
      const local = offset.clone().multiply(o.matrixWorld)
      const inst = new T.InstancedMesh(o.geometry, o.material, list.length)
      list.forEach((p, n) => {
        dummy.position.set(p.x, p.y, p.z)
        dummy.rotation.set(0, p.rot, 0)
        dummy.scale.setScalar(p.scale)
        dummy.updateMatrix()
        inst.setMatrixAt(n, dummy.matrix.clone().multiply(local))
      })
      inst.castShadow = inst.receiveShadow = true
      inst.computeBoundingSphere()
      scene.add(inst)
    })
  }

  const damage = []
  function scar(pos, radius) {
    // Scorch decals are drawn by the effects system; keep a short list here
    // for systems that ask where recent impacts were.
    damage.push({ pos: pos.clone(), radius })
    if (damage.length > 8) damage.shift()
  }
  function update(t, night, storm = 0) {
    coneMaterial.uniforms.strength.value = night * (0.1 + 0.26 * storm)
    cones.visible = night > 0.05
    uniforms.uNight.value = night
    uniforms.uTime.value = t
    materials.sign.emissiveIntensity = 1.5 + 2.8 * night
    materials.lights.emissiveIntensity = 2 + 3 * night
    poolMaterial.opacity = 0.12 + 0.5 * night
  }
  update(0, 0)
  const landmark = towers.find((t) => t.landmark)
  return {
    buildings,
    update,
    scar,
    damage,
    towers,
    materials,
    start: (() => {
      const t = towers.find((t) => t.x === BLOCK * 1.5 && t.z === BLOCK / 2)
      return new V(t.x - 1.5, t.h, t.z - 4.5)
    })(),
    landmark,
  }
}
