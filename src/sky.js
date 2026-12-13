import * as T from 'three'
const clamp = T.MathUtils.clamp
const color = (n) => new T.Color(n)

export function createSky(scene, camera, mobile, renderer) {
  const noise = new Uint8Array(256 * 256)
  for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 255
  const map = new T.DataTexture(noise, 256, 256, T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  const sun = new T.Vector3(0.26, 0.3, -1).normalize()
  const uniforms = {
    cloud: { value: map },
    sun: { value: sun },
    clock: { value: 0 },
    night: { value: 0 },
    rain: { value: 0 },
  }
  const sky = new T.Mesh(
    new T.SphereGeometry(1300, 48, 32),
    new T.ShaderMaterial({
      uniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
    uniform sampler2D cloud;
    uniform vec3 sun;
    uniform float night,rain,clock;
    varying vec3 v;
    float fbm(vec2 uv){
      float f=0.,a=.52;
      for(int i=0;i<6;i++){
        f+=texture2D(cloud,uv/256.).r*a;
        uv=mat2(1.53,1.25,-1.25,1.53)*uv+13.;
        a*=.505;
      }
      return f;
    }
    void main(){
      vec3 d=normalize(v);
      float y=max(0.,d.y);
      float r=length(d-sun);
      float toward=pow(max(0.,dot(d,sun)),4.);
      vec3 c=mix(vec3(1.,.54,.44),vec3(.52,.35,.58),smoothstep(.01,.32,y));
      c=mix(c,vec3(.038,.12,.29),smoothstep(.18,.65,y));
      c=mix(c,vec3(.01,.03,.09),smoothstep(.6,1.,y));
      c=mix(c,mix(vec3(.17,.18,.38),vec3(.006,.012,.052),smoothstep(0.,.47,y)),night);
      vec2 uv=d.xz/(.09+y);
      float stars=texture2D(cloud,uv*.84).r;
      c+=smoothstep(.92,1.,stars)*smoothstep(.12,.65,y)*(.18+night);
      vec2 p=uv*vec2(4.,9.)+vec2(clock*.042,1.);
      float n=fbm(p);
      float a=smoothstep(.42,.78,n+.09*rain)*smoothstep(.0,.17,y);
      vec3 cc=mix(vec3(1.,.62,.45),vec3(.23,.14,.32),smoothstep(.43,.71,n));
      // Thin cloud edges facing the sun catch a bright silver lining.
      float lining=smoothstep(.42,.52,n)*(1.-smoothstep(.52,.68,n));
      cc+=vec3(1.,.66,.38)*lining*(.35+1.6*exp(-r*3.2))*(1.-night)*(1.-rain*.7);
      cc=mix(cc,vec3(.07,.065,.18),night);
      c=mix(c,cc,a*.86);
      c+=vec3(.34,.12,.014)*toward*(1.-night);
      float light=1.-rain*.65;
      vec3 sunTint=mix(vec3(1.,.48,.14),vec3(.18,.38,.73),night);
      c+=light*sunTint*(.65*exp(-r*5.)+1.14*exp(-r*13.))*(1.-a*.72);
      c+=light*(1.-smoothstep(.083,.085,r))*mix(vec3(1.,.92,.66),vec3(.6,.85,1.),night)*(1.-a*.52);
      c=mix(c,vec3(.12,.17,.28),rain*.56);
      c+=.012*(texture2D(cloud,gl_FragCoord.xy/256.).r-.5);
      gl_FragColor=vec4(c,1.);
    }`,
    }),
  )
  scene.add(sky)
  // A small copy of the sky over a dark city floor, prefiltered into the
  // reflection map that armour and machines pick up.
  const pmrem = renderer && new T.PMREMGenerator(renderer)
  const envScene = new T.Scene()
  envScene.add(new T.Mesh(new T.SphereGeometry(50, 32, 16), sky.material))
  const floor = new T.Mesh(
    new T.CircleGeometry(90, 24).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x141a28 }),
  )
  floor.position.y = -9
  envScene.add(floor)
  let envRT,
    envNight = -1,
    envStorm = -1
  const ambient = new T.HemisphereLight(0xffe4ff, 0x666698, 1.55)
  const key = new T.DirectionalLight(0xffbc83, 3.2)
  const rim = new T.DirectionalLight(0x85d8ff, 1.1)
  rim.position.set(-1, 0.45, 0.22)
  scene.add(ambient, key, rim)
  scene.fog = new T.FogExp2(0xee9994, 0.0038)
  const count = mobile ? 420 : 1100
  const drops = new Float32Array(count * 6)
  for (let i = 0; i < drops.length; i += 6) {
    drops[i] = Math.random() * 50 - 25
    drops[i + 1] = Math.random() * 40 - 20
    drops[i + 2] = drops[i + 5] = Math.random() * 50 - 25
    drops[i + 3] = drops[i] + 0.12
    drops[i + 4] = drops[i + 1] - 0.87
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(drops, 3))
  const rain = new T.LineSegments(
    g,
    new T.LineBasicMaterial({ color: 0xcceeff, transparent: true, depthWrite: false }),
  )
  scene.add(rain)
  function update(t, dt, menu) {
    const phase = menu ? 0 : t * 0.021
    const night = clamp(0.38 - 0.62 * Math.cos(phase + 0.86), 0, 1)
    // Deep night brings rain over the district, so its streets run wet with neon.
    const storm = menu
      ? 0
      : Math.max(clamp((Math.sin(phase * 1.5 - 2) - 0.6) * 2.5, 0, 1), T.MathUtils.smoothstep(night, 0.72, 0.95) * 0.8)
    uniforms.clock.value = t
    uniforms.night.value = night
    uniforms.rain.value = storm
    sun.set(0.26 + 0.33 * Math.sin(phase), 0.3 + 0.1 * Math.sin(phase * 2), -1).normalize()
    sky.position.copy(camera.position)
    key.position.copy(sun).multiplyScalar(4)
    key.position.y += 1.1
    key.color.set(0xffbc86).lerp(color(0x95bcff), night)
    key.intensity = 3.5 - 1.7 * night - storm * 0.7
    ambient.intensity = 1.55 - night * 0.76
    scene.fog.color
      .set(0xe79898)
      .lerp(color(0x24505a), night)
      .lerp(color(0x3d5a63), storm * 0.6 * (1 - night * 0.5))
    scene.fog.density = 0.00335 + storm * 0.00165 + night * 0.0012
    rain.visible = storm > 0.01
    if (rain.visible) {
      rain.material.opacity = storm * 0.29
      rain.position.copy(camera.position)
      for (let i = 0; i < drops.length; i += 6) {
        drops[i + 1] -= dt * 32
        if (drops[i + 1] < -20) drops[i + 1] += 40
        drops[i + 4] = drops[i + 1] - 0.87
      }
      g.attributes.position.needsUpdate = true
    }
    if (pmrem && (Math.abs(night - envNight) > 0.035 || Math.abs(storm - envStorm) > 0.08)) {
      envNight = night
      envStorm = storm
      floor.material.color.set(0x161b2b).lerp(color(0x070a16), night)
      envRT?.dispose()
      envRT = pmrem.fromScene(envScene, 0, 0.1, 100, { size: mobile ? 64 : 128 })
      scene.environment = envRT.texture
      scene.environmentIntensity = 0.75 - 0.25 * night
    }
    update.storm = storm
    return night
  }
  update.sun = sun
  update.key = key
  update.storm = 0
  return update
}
