import * as T from 'three'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Cinematic finishing: HDR glow, sun shafts through the skyline, a filmic
// grade with split toning, lens falloff and grain.
//
// The city, sky and effects shaders write display-referred colour directly,
// while the built-in materials tone map themselves only when they draw to the
// canvas. Flagging the scene target like an XR framebuffer makes three.js apply
// the same tone mapping and sRGB output there, so every material lands in one
// consistent space and the frame matches the unprocessed look before grading.
// The float buffer keeps values above 1 for the bloom.
const quad = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`

export function createPost(renderer, scene, camera, sky) {
  const target = (w, h, samples = 0, depth = false) => {
    const rt = new T.WebGLRenderTarget(w, h, {
      type: T.HalfFloatType,
      samples,
      depthTexture: depth ? new T.DepthTexture(w, h) : null,
    })
    rt.texture.generateMipmaps = false
    return rt
  }
  let samples = -1,
    sceneRT,
    raysRT
  const bloom = new UnrealBloomPass(new T.Vector2(256, 256), 0.45, 0.5, 0.97)
  const sunUv = new T.Vector2(),
    sunPos = new T.Vector3(),
    forward = new T.Vector3(),
    moonlight = new T.Color(0.55, 0.7, 1)

  const rays = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms: {
        color: { value: null },
        depth: { value: null },
        sun: { value: sunUv },
        strength: { value: 0 },
      },
      vertexShader: quad,
      fragmentShader: `
      uniform sampler2D color, depth;
      uniform vec2 sun;
      uniform float strength;
      varying vec2 vUv;
      float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){
        if(strength<=0.){gl_FragColor=vec4(0.);return;}
        // Radial blur of the open sky toward the sun. Geometry occludes it.
        vec2 delta=(vUv-sun)*(.92/40.);
        vec2 uv=vUv-delta*hash(vUv*913.);
        float decay=1.;
        vec3 sum=vec3(0.);
        for(int i=0;i<40;i++){
          vec2 q=clamp(uv,0.,1.);
          float open=step(.9999995,texture2D(depth,q).r);
          vec3 c=texture2D(color,q).rgb;
          float l=dot(c,vec3(.3,.55,.15));
          sum+=c*open*smoothstep(1.05,2.2,l)*decay;
          decay*=.962;
          uv-=delta;
        }
        float edge=1.-smoothstep(.35,1.4,length((vUv-sun)*vec2(1.6,1.)));
        gl_FragColor=vec4(sum*(strength/40.)*edge,1.);
      }`,
      depthTest: false,
      depthWrite: false,
    }),
  )

  const grade = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms: {
        scene: { value: null },
        rays: { value: null },
        texel: { value: new T.Vector2() },
        time: { value: 0 },
        night: { value: 0 },
        aspect: { value: 1 },
        rayTint: { value: new T.Color() },
      },
      vertexShader: quad,
      fragmentShader: `
      uniform sampler2D scene, rays;
      uniform vec2 texel;
      uniform float time, night, aspect;
      uniform vec3 rayTint;
      varying vec2 vUv;
      float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      void main(){
        vec2 c=vUv-.5;
        float r2=dot(c*vec2(aspect,1.),c*vec2(aspect,1.));
        // Slight lateral colour fringe toward the frame edges.
        vec2 shift=c*r2*.0026;
        vec3 col;
        col.r=texture2D(scene,vUv-shift).r;
        col.g=texture2D(scene,vUv).g;
        col.b=texture2D(scene,vUv+shift).b;
        col+=texture2D(rays,vUv).rgb*rayTint;
        // Roll highlights off smoothly instead of clipping.
        vec3 over=max(col-.78,0.);
        col=min(col,.78)+.22*(1.-exp(-over/.22));
        float l=dot(col,vec3(.2126,.7152,.0722));
        // Filmic contrast around a mid-grey pivot.
        col=mix(col,col*col*(3.-2.*col),.32);
        // Split toning: cool steel shadows, amber light.
        vec3 shadowTone=mix(vec3(.88,.98,1.08),vec3(.9,.95,1.12),night);
        vec3 lightTone=mix(vec3(1.06,1.,.9),vec3(1.,1.,1.04),night);
        col*=mix(shadowTone,lightTone,smoothstep(.08,.72,l));
        col=mix(vec3(dot(col,vec3(.2126,.7152,.0722))),col,1.1);
        // Lens falloff.
        col*=mix(.42,1.,smoothstep(1.05,.12,r2));
        // Fine grain, weighted to the shadows, also breaks up gradient banding.
        float g=hash(gl_FragCoord.xy+fract(time*7.3)*1733.)-.5;
        col+=g*(.042-.026*l);
        gl_FragColor=vec4(max(col,0.),1.);
      }`,
      depthTest: false,
      depthWrite: false,
    }),
  )

  function setSize(width, height, msaa) {
    if (msaa !== samples) {
      sceneRT?.dispose()
      sceneRT = target(width, height, msaa, true)
      sceneRT.texture.colorSpace = T.SRGBColorSpace
      sceneRT.isXRRenderTarget = true
      samples = msaa
    } else sceneRT.setSize(width, height)
    const w = Math.max(1, width >> 1),
      h = Math.max(1, height >> 1)
    if (raysRT) raysRT.setSize(w, h)
    else raysRT = target(w, h)
    bloom.setSize(width, height)
    grade.material.uniforms.texel.value.set(1 / width, 1 / height)
    grade.material.uniforms.aspect.value = width / height
  }

  function render(t, night, storm) {
    renderer.setRenderTarget(sceneRT)
    renderer.render(scene, camera)
    // HDR glow: bright windows, neon, energy blasts and the sun corona.
    bloom.strength = 0.42 + 0.4 * night
    bloom.threshold = 0.97 - 0.14 * night
    bloom.render(renderer, null, sceneRT, 0, false)

    // Project the sun to the screen for the light shafts.
    camera.getWorldDirection(forward)
    sunPos.copy(sky.sun).multiplyScalar(1000).add(camera.position)
    const facing = forward.dot(sky.sun)
    sunPos.project(camera)
    sunUv.set(sunPos.x * 0.5 + 0.5, sunPos.y * 0.5 + 0.5)
    const strength = T.MathUtils.smoothstep(facing, 0.1, 0.6) * (1 - 0.55 * night) * (1 - storm)
    rays.material.uniforms.color.value = sceneRT.texture
    rays.material.uniforms.depth.value = sceneRT.depthTexture
    rays.material.uniforms.strength.value = strength * 0.7
    renderer.setRenderTarget(raysRT)
    rays.render(renderer)

    const u = grade.material.uniforms
    u.scene.value = sceneRT.texture
    u.rays.value = raysRT.texture
    u.time.value = t
    u.night.value = night
    u.rayTint.value.setRGB(1, 0.72, 0.48).lerp(moonlight, night)
    renderer.setRenderTarget(null)
    grade.render(renderer)
  }

  // Shader variants depend on the target, so precompile against the HDR one.
  async function compile() {
    const previous = renderer.getRenderTarget()
    renderer.setRenderTarget(sceneRT)
    await renderer.compileAsync(scene, camera).catch(() => {})
    renderer.setRenderTarget(previous)
  }
  return { setSize, render, compile }
}
