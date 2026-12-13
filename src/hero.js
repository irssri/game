import * as THREE from 'three'

// Panels, seams and light strips share one vertex buffer per moving joint.
const rubber = 0x111626,
  graphite = 0x242d3d,
  gunmetal = 0x364459,
  edge = 0x58677b
const red = 0xba1720,
  scarlet = 0xff3216,
  heat = 0xff5525,
  core = 0xfff1ca

function armor() {
  // Brushed metal plates that reflect the sky and city around them.
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.62,
    roughness: 0.34,
    envMapIntensity: 1.25,
    side: THREE.DoubleSide,
  })
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute vec3 lightStrip; varying vec3 lit;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlit=lightStrip;')
    s.fragmentShader =
      'varying vec3 lit;\n' +
      s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\nfloat rim = pow(clamp(1.-abs(dot(normal, normalize(vViewPosition))),0.,1.), 3.);\ntotalEmissiveRadiance += lit + mix(vec3(.07,.14,.26), vec3(.32,.105,.047), smoothstep(-.2,.2,normal.x))*rim;',
      )
  }
  return mat
}

function bone(parent, material, x, y, z, design) {
  const pos = [],
    col = [],
    lit = []
  function tri(c, a, b, d) {
    pos.push(...a, ...b, ...d)
    const color = new THREE.Color(c)
    const light = color
      .clone()
      .multiplyScalar(c === scarlet || c === core || c === heat ? 2.4 : c === red ? 0.32 : 0.14)
    for (let i = 0; i < 3; i++) {
      col.push(color.r, color.g, color.b)
      lit.push(light.r, light.g, light.b)
    }
  }
  function face(c, ...points) {
    for (let i = 2; i < points.length; i++) tri(c, points[0], points[i - 1], points[i])
  }
  function panel(c, ...points) {
    face(c, ...points)
    // Return the edges into the underlying shell so the plates have
    // thickness when the camera orbits to a grazing angle.
    const lower = points.map(([x, y, z]) => [x * 0.89, y, z * 0.67])
    for (let i = 0; i < points.length; i++) {
      const j = (i + 1) % points.length
      face(c === scarlet || c === heat ? red : rubber, points[i], lower[i], lower[j], points[j])
    }
  }
  // Cross sections [height, radius X, radius Z, center X, center Z].
  function shell(c, rows, n = 12) {
    let prev
    rows.forEach(([h, w, d, cx = 0, cz = 0], i) => {
      const row = Array.from({ length: n }, (_, j) => {
        const a = (2 * Math.PI * (j + 0.5)) / n
        return [cx + w * Math.sin(a), h, cz + d * Math.cos(a)]
      })
      const tint = Array.isArray(c) ? c[Math.max(0, i - 1)] : c
      if (prev)
        for (let j = 0; j < n; j++) {
          const k = (j + 1) % n
          face(tint, prev[j], prev[k], row[k], row[j])
        }
      if (i === 0 || i === rows.length - 1) face(tint, ...row)
      prev = row
    })
  }
  design(shell, panel)
  const g = new THREE.BufferGeometry()
  for (const [key, arr] of [
    ['position', pos],
    ['color', col],
    ['lightStrip', lit],
  ])
    g.setAttribute(key, new THREE.Float32BufferAttribute(arr, 3))
  g.computeVertexNormals()
  const m = new THREE.Mesh(g, material)
  m.position.set(x, y, z)
  parent.add(m)
  return m
}

function haloTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.24, 'rgba(255,120,64,.53)')
  g.addColorStop(0.55, 'rgba(255,50,20,.16)')
  g.addColorStop(1, 'rgba(255,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(canvas)
}

export function createHero() {
  const root = new THREE.Group(),
    mat = armor(),
    tex = haloTexture()
  function glow(parent, x, y, z, size) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    s.position.set(x, y, z)
    s.scale.setScalar(size)
    parent.add(s)
    return s
  }
  const hips = bone(root, mat, 0, 1.13, 0, (shell, panel) => {
    shell(graphite, [
      [-0.13, 0.1, 0.12],
      [-0.05, 0.226, 0.177],
      [0.063, 0.21, 0.151],
      [0.118, 0.17, 0.132],
    ])
    shell(
      [gunmetal, rubber, gunmetal],
      [
        [0.016, 0.188, 0.164],
        [0.03, 0.227, 0.17],
        [0.089, 0.215, 0.164],
        [0.102, 0.17, 0.145],
      ],
    )
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const x = s * (0.064 + 0.05 * i),
          z = 0.18 - i * 0.021
        panel(
          gunmetal,
          [x, 0.024, z],
          [x + s * 0.041, 0.028, z - 0.011],
          [x + s * 0.047, 0.083, z - 0.011],
          [x, 0.088, z],
        )
      }
    }
    panel(heat, [-0.032, 0.061, 0.18], [0, 0.036, 0.18], [0.032, 0.061, 0.18], [0, 0.075, 0.18])
  })
  const chest = bone(hips, mat, 0, 0.08, 0, (shell, panel) => {
    shell(rubber, [
      [0, 0.153, 0.132],
      [0.14, 0.17, 0.123],
      [0.36, 0.278, 0.157],
      [0.51, 0.31, 0.183],
      [0.617, 0.248, 0.142],
      [0.706, 0.111, 0.088],
    ])
    for (let i = 0; i < 4; i++) {
      const y = 0.016 + i * 0.067,
        w = 0.175 + i * 0.018,
        d = 0.143 + i * 0.007
      shell(
        [gunmetal, graphite],
        [
          [y, w - 0.03, d - 0.017],
          [y + 0.017, w, d],
          [y + 0.077, w + 0.009, d - 0.005],
        ],
      )
      panel(
        gunmetal,
        [-0.054, y + 0.059, d],
        [0, y + 0.016, d + 0.018],
        [0.054, y + 0.059, d],
        [0, y + 0.085, d + 0.015],
      )
      panel(
        edge,
        [-0.024, y + 0.055, d + 0.013],
        [0, y + 0.039, d + 0.019],
        [0.024, y + 0.055, d + 0.013],
      )
    }
    shell(
      [graphite, gunmetal, graphite],
      [
        [0.225, 0.192, 0.145],
        [0.398, 0.29, 0.188],
        [0.557, 0.327, 0.196],
        [0.662, 0.175, 0.139],
      ],
      14,
    )
    for (const s of [-1, 1]) {
      const p = (c, ...points) => panel(c, ...points.map(([x, y, z]) => [x * s, y, z]))
      // Floating scapular plates framing the reactor.
      p(
        graphite,
        [0, 0.288, 0.192],
        [0.203, 0.4, 0.152],
        [0.307, 0.573, 0.094],
        [0.153, 0.634, 0.174],
        [0, 0.565, 0.2],
      )
      p(
        gunmetal,
        [0.097, 0.546, 0.207],
        [0.306, 0.579, 0.106],
        [0.224, 0.638, 0.108],
        [0.135, 0.677, 0.121],
      )
      p(edge, [0.166, 0.58, 0.192], [0.306, 0.579, 0.107], [0.224, 0.602, 0.151])
      p(rubber, [0.013, 0.31, 0.198], [0.225, 0.463, 0.167], [0.29, 0.574, 0.132], [0.01, 0.468, 0.213])
      p(red, [0.014, 0.349, 0.205], [0.224, 0.47, 0.17], [0.289, 0.571, 0.14], [0.014, 0.445, 0.217])
      p(
        scarlet,
        [0.025, 0.383, 0.217],
        [0.23, 0.487, 0.173],
        [0.285, 0.563, 0.143],
        [0.025, 0.443, 0.22],
      )
      p(heat, [0.029, 0.394, 0.222], [0.217, 0.493, 0.179], [0.026, 0.422, 0.222])
      p(
        gunmetal,
        [0.045, 0.267, 0.186],
        [0.181, 0.339, 0.153],
        [0.217, 0.434, 0.165],
        [0.041, 0.326, 0.2],
      )
      p(
        scarlet,
        [0.066, 0.31, 0.204],
        [0.187, 0.376, 0.167],
        [0.197, 0.397, 0.167],
        [0.067, 0.326, 0.206],
      )
      p(rubber, [0.052, 0.506, 0.218], [0.158, 0.683, 0.13], [0.114, 0.689, 0.132], [0.012, 0.53, 0.21])
      p(edge, [0.058, 0.51, 0.22], [0.118, 0.609, 0.174], [0.068, 0.56, 0.21])
      p(
        graphite,
        [0.012, 0.329, -0.196],
        [0.193, 0.37, -0.161],
        [0.264, 0.527, -0.146],
        [0.053, 0.56, -0.218],
      )
      p(gunmetal, [0.024, 0.566, -0.21], [0.211, 0.609, -0.148], [0.104, 0.671, -0.128])
      p(
        scarlet,
        [0.022, 0.404, -0.223],
        [0.22, 0.523, -0.174],
        [0.258, 0.588, -0.151],
        [0.018, 0.477, -0.237],
      )
      p(heat, [0.022, 0.439, -0.235], [0.181, 0.522, -0.189], [0.017, 0.47, -0.238])
      p(red, [0.028, 0.36, -0.216], [0.163, 0.398, -0.183], [0.184, 0.429, -0.181])
      p(edge, [0.014, 0.135, -0.169], [0.128, 0.185, -0.142], [0.017, 0.148, -0.17])
      p(edge, [0.014, 0.202, -0.179], [0.141, 0.252, -0.149], [0.017, 0.217, -0.184])
    }
    function diamond(color, rx, ry, z) {
      panel(color, [0, 0.399 - ry, z], [-rx, 0.399, z], [0, 0.399 + ry, z], [rx, 0.399, z])
    }
    diamond(rubber, 0.105, 0.153, 0.223)
    diamond(gunmetal, 0.086, 0.128, 0.228)
    diamond(scarlet, 0.078, 0.119, 0.235)
    diamond(rubber, 0.061, 0.094, 0.24)
    diamond(heat, 0.047, 0.077, 0.245)
    diamond(core, 0.023, 0.053, 0.249)
    diamond(rubber, 0.06, 0.108, -0.24)
    diamond(scarlet, 0.04, 0.08, -0.245)
    diamond(core, 0.016, 0.044, -0.249)
    shell(graphite, [
      [0.644, 0.124, 0.126],
      [0.777, 0.095, 0.1],
    ])
    shell(
      [red, 0x7f101d, red],
      [
        [0.617, 0.18, 0.155],
        [0.654, 0.179, 0.159],
        [0.699, 0.157, 0.153],
        [0.722, 0.139, 0.124],
      ],
    )
  })
  const reactor = glow(chest, 0, 0.399, 0.26, 0.46)
  const head = bone(chest, mat, 0, 0.738, -0.006, (shell, panel) => {
    shell(
      [rubber, graphite, graphite, gunmetal, edge],
      [
        [-0.038, 0.076, 0.104, 0, -0.029],
        [0.03, 0.115, 0.136, 0, -0.016],
        [0.122, 0.13, 0.158],
        [0.194, 0.118, 0.147],
        [0.239, 0.075, 0.091],
        [0.249, 0.043, 0.061],
      ],
    )
    for (const s of [-1, 1]) {
      shell(
        [rubber, gunmetal, graphite],
        [
          [-0.006, 0.019, 0.055, 0.1 * s],
          [0.044, 0.039, 0.092, 0.103 * s],
          [0.115, 0.033, 0.073, 0.107 * s],
          [0.137, 0.019, 0.044, 0.1 * s],
        ],
        8,
      )
      const p = (c, ...points) => panel(c, ...points.map(([x, y, z]) => [x * s, y, z]))
      p(rubber, [0, 0.025, -0.164], [0.09, 0.059, -0.126], [0.123, 0.152, -0.086], [0, 0.127, -0.166])
      p(heat, [0.01, 0.074, -0.17], [0.083, 0.08, -0.14], [0.109, 0.12, -0.11], [0.01, 0.095, -0.17])
      p(
        core,
        [0.021, 0.083, -0.169],
        [0.081, 0.089, -0.145],
        [0.091, 0.103, -0.137],
        [0.025, 0.089, -0.169],
      )
      p(
        gunmetal,
        [0.017, -0.026, -0.139],
        [0.071, 0.015, -0.14],
        [0.081, 0.068, -0.131],
        [0.027, 0.018, -0.159],
      )
      p(
        red,
        [0.047, 0.051, 0.15],
        [0.099, 0.08, 0.115],
        [0.135, 0.153, 0.058],
        [0.114, 0.155, 0.08],
        [0.053, 0.085, 0.15],
      )
      p(
        scarlet,
        [0.053, 0.074, 0.155],
        [0.097, 0.097, 0.124],
        [0.137, 0.153, 0.062],
        [0.063, 0.092, 0.148],
      )
      p(
        rubber,
        [0.023, 0.012, 0.132],
        [0.076, 0.147, 0.146],
        [0.049, 0.214, 0.123],
        [0.018, 0.222, 0.124],
      )
      p(gunmetal, [0.018, 0.042, 0.153], [0.051, 0.139, 0.158], [0.027, 0.198, 0.142])
    }
    panel(
      heat,
      [-0.012, 0.037, 0.149],
      [0.012, 0.037, 0.149],
      [0.009, 0.108, 0.163],
      [-0.009, 0.108, 0.163],
    )
  })
  const limbs = [-1, 1].map((s) => {
    const arm = bone(chest, mat, s * 0.319, 0.541, 0, (shell, panel) => {
      shell(rubber, [
        [-0.376, 0.081, 0.078],
        [-0.21, 0.093, 0.097],
        [0.01, 0.11, 0.124],
        [0.062, 0.072, 0.091],
      ])
      shell(
        [graphite, gunmetal],
        [
          [-0.315, 0.079, 0.082],
          [-0.186, 0.102, 0.122],
          [-0.102, 0.097, 0.11],
        ],
      )
      shell(
        [graphite, gunmetal, edge],
        [
          [-0.129, 0.101, 0.113],
          [-0.063, 0.142, 0.157, s * 0.013],
          [0.065, 0.128, 0.144],
          [0.107, 0.073, 0.096],
        ],
        10,
      )
      panel(
        graphite,
        [-s * 0.074, 0.048, 0.134],
        [s * 0.036, -0.111, 0.145],
        [s * 0.13, -0.038, 0.081],
        [s * 0.115, 0.048, 0.086],
        [s * 0.026, 0.096, 0.122],
      )
      panel(
        red,
        [-s * 0.039, 0.034, 0.148],
        [s * 0.043, -0.077, 0.156],
        [s * 0.129, -0.036, 0.093],
        [s * 0.132, 0.008, 0.08],
        [s * 0.048, -0.015, 0.158],
      )
      panel(
        scarlet,
        [-s * 0.01, 0.009, 0.151],
        [s * 0.047, -0.065, 0.159],
        [s * 0.122, -0.037, 0.101],
        [s * 0.12, -0.021, 0.1],
        [s * 0.048, -0.037, 0.16],
      )
      panel(
        graphite,
        [-s * 0.058, 0.06, -0.14],
        [s * 0.038, -0.088, -0.158],
        [s * 0.131, -0.04, -0.094],
        [s * 0.078, 0.077, -0.123],
      )
      panel(
        red,
        [-s * 0.024, 0.058, -0.151],
        [s * 0.033, -0.036, -0.154],
        [s * 0.127, 0.012, -0.099],
        [s * 0.05, 0.04, -0.146],
      )
      panel(
        graphite,
        [0, -0.316, 0.09],
        [s * 0.071, -0.23, 0.077],
        [s * 0.03, -0.156, 0.122],
        [-s * 0.039, -0.18, 0.115],
      )
      panel(edge, [0.01 * s, -0.251, 0.117], [s * 0.048, -0.205, 0.108], [s * 0.02, -0.191, 0.124])
    })
    const fore = bone(arm, mat, 0, -0.355, 0, (shell, panel) => {
      shell(
        [graphite, rubber, gunmetal, graphite, rubber],
        [
          [-0.363, 0.056, 0.067],
          [-0.294, 0.072, 0.079],
          [-0.243, 0.073, 0.085],
          [-0.098, 0.097, 0.103],
          [-0.041, 0.085, 0.1],
          [0.04, 0.074, 0.075],
        ],
        10,
      )
      shell(scarlet, [
        [-0.292, 0.075, 0.08],
        [-0.268, 0.076, 0.084],
      ])
      panel(
        gunmetal,
        [-0.045, -0.266, 0.074],
        [0.038, -0.246, 0.079],
        [0.072, -0.079, 0.083],
        [0.024, -0.035, 0.108],
        [-0.077, -0.111, 0.079],
      )
      panel(heat, [-0.017, -0.243, 0.084], [0.017, -0.22, 0.09], [0.025, -0.089, 0.109])
      panel(
        gunmetal,
        [-0.072, -0.086, -0.082],
        [0.036, -0.068, -0.107],
        [0.059, -0.185, -0.085],
        [0, -0.251, -0.095],
      )
      panel(red, [0, -0.247, -0.102], [0.011, -0.117, -0.11], [-0.017, -0.118, -0.11])
      shell(
        graphite,
        [
          [-0.51, 0.053, 0.068, 0, -0.018],
          [-0.452, 0.079, 0.091, 0, -0.024],
          [-0.376, 0.072, 0.087],
          [-0.34, 0.059, 0.064],
        ],
        8,
      )
      shell(
        rubber,
        [
          [-0.484, 0.034, 0.04, -s * 0.053, -0.062],
          [-0.445, 0.043, 0.041, -s * 0.057, -0.06],
          [-0.393, 0.027, 0.038, -s * 0.04, -0.052],
        ],
        8,
      )
      for (let i = 0; i < 4; i++) {
        const z = 0.042 - i * 0.042
        shell(
          gunmetal,
          [
            [-0.502, 0.032, 0.017, s * 0.041, z],
            [-0.47, 0.037, 0.023, s * 0.045, z],
            [-0.446, 0.034, 0.019, s * 0.044, z],
          ],
          6,
        )
      }
    })
    const palm = glow(fore, 0, -0.493, 0, 0.39)
    const thigh = bone(hips, mat, s * 0.129, -0.036, 0, (shell, panel) => {
      shell(rubber, [
        [-0.49, 0.092, 0.098],
        [-0.195, 0.131, 0.149],
        [-0.016, 0.113, 0.155],
        [0.042, 0.075, 0.098],
      ])
      shell(
        [gunmetal, graphite, graphite],
        [
          [-0.419, 0.088, 0.089],
          [-0.369, 0.107, 0.118],
          [-0.173, 0.139, 0.161],
          [-0.121, 0.114, 0.154],
        ],
      )
      panel(
        gunmetal,
        [s * 0.045, -0.372, 0.117],
        [s * 0.102, -0.296, 0.088],
        [s * 0.13, -0.164, 0.078],
        [s * 0.084, -0.122, 0.125],
        [s * 0.027, -0.175, 0.158],
      )
      panel(
        rubber,
        [s * 0.079, -0.316, 0.108],
        [s * 0.103, -0.261, 0.108],
        [s * 0.093, -0.171, 0.125],
        [s * 0.069, -0.216, 0.142],
      )
      panel(red, [s * 0.081, -0.262, 0.128], [s * 0.1, -0.176, 0.125], [s * 0.079, -0.19, 0.134])
      panel(
        graphite,
        [s * 0.016, -0.396, -0.113],
        [s * 0.11, -0.275, -0.096],
        [s * 0.052, -0.147, -0.155],
        [-s * 0.078, -0.254, -0.134],
      )
      panel(
        gunmetal,
        [s * 0.016, -0.392, -0.119],
        [s * 0.074, -0.296, -0.115],
        [s * 0.051, -0.211, -0.151],
      )
      shell(graphite, [
        [-0.503, 0.089, 0.093],
        [-0.468, 0.101, 0.102],
        [-0.411, 0.094, 0.1],
      ])
    })
    const shin = bone(thigh, mat, 0, -0.484, 0, (shell, panel) => {
      shell(rubber, [
        [-0.514, 0.061, 0.08],
        [-0.322, 0.074, 0.093],
        [-0.07, 0.094, 0.109],
        [0.036, 0.077, 0.083],
      ])
      shell(
        [gunmetal, graphite, gunmetal],
        [
          [-0.459, 0.079, 0.09],
          [-0.393, 0.081, 0.1],
          [-0.144, 0.113, 0.129, 0, 0.014],
          [-0.083, 0.093, 0.115],
        ],
      )
      shell(
        graphite,
        [
          [-0.113, 0.084, 0.079, 0, -0.048],
          [-0.005, 0.109, 0.107, 0, -0.039],
          [0.071, 0.061, 0.072, 0, -0.034],
        ],
        8,
      )
      panel(
        graphite,
        [-0.044, -0.391, 0.086],
        [0.037, -0.39, 0.094],
        [0.084, -0.174, 0.116],
        [0.022, -0.117, 0.145],
        [-0.081, -0.156, 0.112],
      )
      panel(scarlet, [0, -0.343, 0.113], [0.023, -0.159, 0.152], [-0.021, -0.159, 0.152])
      panel(heat, [0, -0.289, 0.123], [0.007, -0.164, 0.155], [-0.008, -0.164, 0.155])
      panel(
        graphite,
        [-0.076, -0.03, -0.136],
        [0, -0.12, -0.123],
        [0.076, -0.03, -0.136],
        [0, 0.052, -0.141],
      )
      panel(
        red,
        [-0.052, -0.009, -0.147],
        [0, -0.054, -0.142],
        [0.052, -0.009, -0.147],
        [0, -0.028, -0.147],
      )
      panel(
        gunmetal,
        [-0.073, -0.134, -0.103],
        [0, -0.413, -0.107],
        [0.071, -0.134, -0.103],
        [0, -0.181, -0.123],
      )
    })
    const boot = bone(shin, mat, 0, -0.475, 0, (shell) => {
      shell(
        [rubber, graphite, gunmetal, graphite],
        [
          [-0.136, 0.107, 0.191, 0, -0.081],
          [-0.095, 0.113, 0.195, 0, -0.084],
          [-0.059, 0.107, 0.192, 0, -0.081],
          [0.034, 0.08, 0.11, 0, -0.008],
          [0.084, 0.069, 0.091],
        ],
        10,
      )
      shell(
        red,
        [
          [-0.087, 0.092, 0.071, 0, 0.049],
          [-0.061, 0.09, 0.073, 0, 0.048],
        ],
        8,
      )
      shell(
        heat,
        [
          [-0.141, 0.048, 0.071, 0, -0.001],
          [-0.133, 0.05, 0.074],
        ],
        8,
      )
    })
    const jet = glow(boot, 0, -0.152, 0, 0.53)
    return { arm, fore, thigh, shin, boot, palm, jet, s }
  })

  const tails = [scarf(chest, 1), scarf(chest, -1)]
  let run = 0,
    phase = 0,
    flight = 0,
    dive = 0,
    air = 0,
    aim = 0,
    impact = 0
  function update({
    t = 0,
    dt = 0.016,
    speed = 0,
    flying = false,
    boost = false,
    grounded = true,
    shoot = 0,
    slam = 0,
    pitch = 0,
    vy = 0,
  }) {
    const damp = (a, b, k = 13) => THREE.MathUtils.damp(a, b, k, dt)
    run = damp(run, grounded ? Math.min(speed / 8, 1) : 0)
    flight = damp(flight, flying ? 1 : 0)
    dive = damp(dive, flying ? (boost ? 1 : Math.min(speed / 22, 1) * 0.87) : 0, 8)
    air = damp(air, !grounded && !flying ? 1 : 0)
    aim = damp(aim, Math.min(1, shoot * 2.4), 24)
    impact = damp(impact, slam, 21)
    phase += dt * (9 + Math.min(speed, 16) * 0.67) * run
    const step = Math.sin(phase),
      breath = Math.sin(t * 2.4)
    const angle = dive * (-1.18 + pitch)
    const stance = 0.113 * (1 - Math.max(run, flight, air, impact))
    hips.position.y =
      1.123 -
      0.17 * stance +
      0.008 * breath +
      run * (Math.abs(step) * 0.045 - 0.049) -
      impact * 0.37 +
      flight * 0.046 * Math.sin(t * 3)
    hips.rotation.set(
      angle,
      0.14 * run * step + 0.046 * (1 - run) - 0.19 * aim,
      0.07 * dive * Math.sin(t * 2),
    )
    chest.rotation.set(
      -0.042 - 0.017 * breath - 0.21 * run - 0.33 * impact - 0.12 * air,
      -0.24 * run * step - 0.12 * aim,
      0.037 * run * step,
    )
    head.rotation.set(
      0.068 + 0.015 * breath + 0.24 * run + 1.01 * dive + pitch * (1 - dive) * 0.57,
      0.07 * Math.sin(t * 0.84) + 0.27 * aim + 0.1 * run * step,
      0,
    )
    reactor.material.opacity = 0.71 + 0.12 * Math.sin(t * 4) + 0.18 * aim
    for (const { arm, fore, thigh, shin, boot, palm, jet, s } of limbs) {
      const reach = s === 1 ? aim : 0
      const swing = s * step
      const runningArm = (-swing * 1.02 - 0.41) * run
      const windup = s === 1 ? 1.17 : -0.76
      const armRest = -0.17 + runningArm - 0.58 * air - 0.36 * flight + 0.34 * dive + windup * impact
      const spread =
        0.151 +
        0.64 * stance +
        0.023 * breath +
        0.147 * air +
        0.31 * flight -
        0.26 * dive +
        0.29 * impact
      arm.rotation.set(
        THREE.MathUtils.lerp(armRest, 1.47 + pitch - angle, reach),
        0.2 * reach,
        s * spread * (1 - reach * 0.84),
      )
      fore.rotation.x = THREE.MathUtils.lerp(
        0.34 + 0.82 * run + 0.09 * air + 0.33 * flight - 0.48 * dive + 0.51 * impact,
        0.14,
        reach,
      )
      const bentLeg = s < 0 ? air * 0.81 + flight * (1 - dive) * 0.67 : air * 0.19 + flight * 0.08
      const kneeLift = run * Math.max(0, -s * Math.cos(phase))
      thigh.rotation.set(
        s * 0.082 +
          0.058 +
          run * (swing * 0.94 + 0.26 - s * 0.082) +
          bentLeg +
          impact * 1.01 +
          flight * (-0.24 + s * 0.096) +
          dive * 0.12,
        0,
        s * (0.114 + stance - 0.085 * run + 0.34 * impact - 0.065 * dive),
      )
      shin.rotation.x =
        -0.123 -
        0.4 * run -
        0.94 * kneeLift -
        0.95 * bentLeg -
        0.19 * air -
        0.14 * flight -
        1.39 * impact
      boot.rotation.set(
        0.065 - s * 0.082 - 0.62 * flight - 0.38 * air + 0.25 * run + 0.39 * impact,
        -s * (0.127 + stance),
        -s * (0.104 + stance - 0.091 * run),
      )
      palm.material.opacity = Math.min(1, 0.09 + reach * 0.95 + flight * 0.36 + impact * 0.63)
      jet.material.opacity = flight * (boost ? 1 : 0.55)
      jet.scale.setScalar(0.38 + dive * 0.28)
    }
    for (const tail of tails) tail(t, run, flight, dive, vy)
  }
  update({})
  return { root, update }
}

// The split scarf bends along its length, following the apparent wind.
function scarf(parent, s) {
  const g = new THREE.BufferGeometry(),
    count = 21
  const p = new THREE.BufferAttribute(new Float32Array(count * 9), 3)
  const indices = [],
    colors = []
  for (let i = 0; i < count; i++) {
    const j = i * 3
    if (i) indices.push(j - 3, j - 2, j, j, j - 2, j + 1, j - 2, j - 1, j + 1, j + 1, j - 1, j + 2)
    colors.push(1, 0.052, 0.006, 0.86, 0.013, 0.007, 0.43, 0.003, 0.011)
  }
  g.setIndex(indices)
  g.setAttribute('position', p)
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const m = new THREE.Mesh(
    g,
    // Woven fabric: a soft sheen along the folds instead of a plastic gloss.
    new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.62,
      sheen: 1,
      sheenRoughness: 0.42,
      sheenColor: 0xff7a52,
      emissive: 0x5a0604,
      envMapIntensity: 0.5,
    }),
  )
  m.frustumCulled = false
  parent.add(m)
  return (t, run, flight, dive, vy) => {
    const stream = Math.min(1, run + dive + 0.27 * flight)
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < 3; j++) {
        const u = i / (count - 1)
        const v = u * (s === 1 ? 1.19 : 0.81) * (1 - Math.pow(u, 7) * (0.032 * j + 0.051 * (j === 1)))
        const w = (1 - j) * (0.077 + s * 0.013) * (1 - 0.47 * u)
        const wave = t * (5 + stream * 4) - v * 8 + s * 0.76
        const x =
          0.097 +
          (1 - stream * 0.78) * (v * 0.859 + v * 0.088 * Math.sin(t * 2.1)) +
          v * (s * 0.136 + 0.048 * Math.sin(wave)) +
          w * 0.34
        const y =
          0.673 +
          v *
            (s * 0.107 -
              0.081 * (1 - stream) +
              0.099 * Math.sin(wave) +
              0.052 * Math.cos(t * 2) -
              dive * 0.91 -
              Math.min(1, Math.max(-1, vy / 15)) * 0.54 * (1 - dive)) +
          w * (1 - dive)
        const z =
          0.124 +
          v * (0.29 + stream * 0.62 - dive * 0.64) +
          0.056 * Math.sin(v * 8) +
          0.044 * Math.sin(wave) * v +
          w * (Math.sin(wave) + dive) +
          (j === 1 ? 0.019 : 0)
        p.setXYZ(i * 3 + j, x, y, z)
      }
    }
    p.needsUpdate = true
    g.computeVertexNormals()
  }
}
