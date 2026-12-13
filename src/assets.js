import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

// Surface sets converted from the Godot TPS demo (CC-BY 3.0). Each has albedo,
// normal and packed occlusion-roughness-metal maps; some add emission.
const surfaces = {
  rivet: 'tile_rivet_panels',
  tech: 'tile_tech_panels',
  techColor: 'tile_tech_panels_color',
  gunmetal: 'tile_painted_gun_metal',
  metal: 'tile_default_metal',
  antislip: 'tile_anti_slip_metal',
  floor: 'tile_simple_floor',
  deck: 'tile_scifi_floor_panel',
  carbon: 'tile_carbon_fiber',
  grate: 'floor_grate_wholes',
  lights: 'trim_emission_lights',
  trim: 'trim_misc_1',
  trim2: 'trim_misc_2',
  asphalt: 'set_asphalt',
  pillar: 'tile_metal_pillars',
}
const emissive = new Set(['lights'])
const transparent = new Set(['grate'])

export async function loadAssets(renderer, progress = () => {}) {
  const base = import.meta.env.BASE_URL + 'assets/'
  const manager = new T.LoadingManager()
  let pending = true
  const settled = new Promise((resolve) => (manager.onLoad = resolve)).then(() => (pending = false))
  manager.onProgress = (_, loaded, total) => progress(loaded / total)
  const gltf = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder)
  const loader = new T.TextureLoader(manager)
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const texture = (file, color) => {
    const map = loader.load(base + 'tex/' + file + '.webp')
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = anisotropy
    if (color) map.colorSpace = T.SRGBColorSpace
    return map
  }
  const tex = {}
  for (const [key, name] of Object.entries(surfaces)) {
    tex[key] = {
      map: texture(name + '_albedo', true),
      normalMap: texture(name + '_normal'),
      orm: texture(name + '_orm'),
      emissiveMap: emissive.has(key) ? texture(name + '_emission', true) : null,
      alpha: transparent.has(key),
    }
  }
  const [hero, sentinel, props, drone, carLow] = await Promise.all(
    ['hero', 'sentinel', 'props', 'drone', 'car_low'].map((n) => gltf.loadAsync(base + n + '.glb')),
  )
  // Wait for every texture as well, so the first frame is complete.
  if (pending) await settled
  const library = {}
  for (const group of [...props.scene.children]) library[group.name] = normalize(group)
  // The rover LOD ships geometry only and borrows the full model's materials.
  const shared = {}
  library.car.traverse((o) => o.isMesh && (shared[o.material.name] = o.material))
  carLow.scene.traverse((o) => o.isMesh && (o.material = shared[o.material.name] || o.material))
  // Reuse the full rover's alignment so switching detail never shifts it.
  const low = new T.Group()
  const inner = carLow.scene.children[0]
  inner.position.copy(library.car.children[0].position)
  inner.rotation.copy(library.car.children[0].rotation)
  inner.scale.set(1, 1, 1)
  low.add(inner)
  low.userData.size = library.car.userData.size
  library.carLow = low
  return { hero, sentinel, drone, props: library, tex, anisotropy }
}

// Rotate a prop so its footprint is axis-aligned with the long side on Z,
// centred on the origin with its base at y = 0.
function normalize(group) {
  group.updateMatrixWorld(true)
  const points = []
  const v = new T.Vector3()
  group.traverse((o) => {
    if (!o.isMesh) return
    const a = o.geometry.attributes.position
    const step = Math.max(1, Math.floor(a.count / 400))
    for (let i = 0; i < a.count; i += step) points.push(v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).clone())
  })
  let best = 0,
    area = Infinity
  for (let deg = 0; deg < 90; deg += 1) {
    const r = (deg * Math.PI) / 180,
      c = Math.cos(r),
      s = Math.sin(r)
    let x0 = Infinity,
      x1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity
    for (const p of points) {
      const x = p.x * c - p.z * s,
        z = p.x * s + p.z * c
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      z0 = Math.min(z0, z)
      z1 = Math.max(z1, z)
    }
    const a = (x1 - x0) * (z1 - z0)
    if (a < area) {
      area = a
      best = r
    }
  }
  const pivot = new T.Group()
  pivot.name = group.name
  pivot.add(group)
  group.position.set(0, 0, 0)
  group.rotation.set(0, -best, 0)
  group.scale.set(1, 1, 1)
  pivot.updateMatrixWorld(true)
  let box = new T.Box3().setFromObject(pivot)
  if (box.max.x - box.min.x > box.max.z - box.min.z) {
    group.rotation.y -= Math.PI / 2
    pivot.updateMatrixWorld(true)
    box = new T.Box3().setFromObject(pivot)
  }
  group.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2)
  pivot.updateMatrixWorld(true)
  pivot.userData.size = new T.Box3().setFromObject(pivot).getSize(new T.Vector3())
  return pivot
}
