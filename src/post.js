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
    raysRT,
    wetRT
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

  // Wet streets: screen-space reflections on every upward-facing surface,
  // marched in view space against the depth buffer. Puddles mirror crisply,
  // damp asphalt streaks lights vertically, and rain rings ripple both.
  const wetPass = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms: {
        color: { value: null },
        depth: { value: null },
        proj: { value: camera.projectionMatrix },
        projInv: { value: camera.projectionMatrixInverse },
        view: { value: camera.matrixWorldInverse },
        viewInv: { value: camera.matrixWorld },
        texel: { value: new T.Vector2() },
        wet: { value: 0 },
        rain: { value: 0 },
        haze: { value: new T.Color() },
        time: { value: 0 },
      },
      vertexShader: quad,
      fragmentShader: `
      uniform sampler2D color, depth;
      uniform mat4 proj, projInv, view, viewInv;
      uniform vec2 texel;
      uniform float wet, rain, time;
      uniform vec3 haze;
      varying vec2 vUv;
      vec3 viewPos(vec2 uv){
        vec4 p=projInv*vec4(uv*2.-1.,texture2D(depth,uv).r*2.-1.,1.);
        return p.xyz/p.w;
      }
      float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);
      }
      // Expanding rain rings on a jittered grid.
      vec2 ripples(vec2 p){
        vec2 g=vec2(0.);
        for(int k=0;k<2;k++){
          vec2 q=p*(1.6+float(k)*.9)+float(k)*7.3;
          vec2 id=floor(q),f=fract(q)-.5;
          float t=fract(time*.9+h21(id));
          vec2 o=vec2(h21(id+3.1),h21(id+5.7))-.5;
          vec2 d=f-o*.6;
          float r=length(d);
          float ring=sin(clamp((r-t*.55)*40.,-3.14,3.14))*(1.-t)*step(r,t*.55+.08);
          g+=normalize(d+1e-4)*ring;
        }
        return g;
      }
      void main(){
        float d=texture2D(depth,vUv).r;
        if(d>.99999||wet<=0.){gl_FragColor=vec4(0.);return;}
        vec3 vp=viewPos(vUv);
        vec3 nv=normalize(cross(viewPos(vUv+vec2(texel.x,0.))-vp,viewPos(vUv+vec2(0.,texel.y))-vp));
        if(dot(nv,vp)>0.)nv=-nv;
        vec3 nw=mat3(viewInv)*nv;
        vec3 wp=(viewInv*vec4(vp,1.)).xyz;
        // Far away the depth normal gets noisy: trust street height there.
        bool level=wp.y>-.4&&wp.y<.25&&-vp.z>35.;
        if(nw.y<.94&&!level){gl_FragColor=vec4(0.);return;}
        vec3 eye=viewInv[3].xyz;
        float pud=smoothstep(.52,.72,noise(wp.xz*.09)*.7+noise(wp.xz*.37)*.3);
        float street=1.-smoothstep(.4,1.2,wp.y);
        float amount=wet*mix(.4,1.,street);
        vec2 rip=ripples(wp.xz)*rain;
        vec3 N=normalize(vec3(rip.x*.05,1.,rip.y*.05)+vec3(noise(wp.xz*2.1)-.5,0.,noise(wp.zx*2.3)-.5)*mix(.06,.01,pud));
        vec3 V=normalize(wp-eye);
        vec3 Rv=normalize(mat3(view)*reflect(V,N));
        float s=.25, prev=0.;
        vec2 hitUv=vec2(-1.);
        for(int i=0;i<36;i++){
          vec3 p=vp+Rv*s;
          vec4 c=proj*vec4(p,1.);
          vec2 uv=c.xy/c.w*.5+.5;
          if(c.w<=0.||uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)break;
          float diff=viewPos(uv).z-p.z;
          if(diff>0.&&diff<(s-prev)*1.6+.4){
            // Refine between the last two samples.
            float a=prev,b=s;
            for(int j=0;j<5;j++){
              float m=(a+b)*.5;
              vec4 cm=proj*vec4(vp+Rv*m,1.);
              vec2 um=cm.xy/cm.w*.5+.5;
              if(viewPos(um).z-(vp+Rv*m).z>0.)b=m;else a=m;
            }
            vec4 cb=proj*vec4(vp+Rv*b,1.);
            hitUv=cb.xy/cb.w*.5+.5;
            break;
          }
          prev=s;
          s=s*1.13+.12;
        }
        float cosT=clamp(dot(-V,N),0.,1.);
        float F=.02+.98*pow(1.-cosT,5.);
        // Game-wet: puddles stay mirror-like even when looking down at them.
        float k=amount*mix(.3,1.,pud)*mix(mix(.12,.45,pud),1.,F);
        vec3 refl=vec3(0.);
        if(hitUv.x>=0.){
          // Damp asphalt smears highlights downward like a long-exposure street.
          float smear=(1.-pud)*12.;
          vec3 c=texture2D(color,hitUv).rgb*.4;
          c+=texture2D(color,hitUv-vec2(0.,texel.y*smear)).rgb*.3;
          c+=texture2D(color,hitUv-vec2(0.,texel.y*smear*2.)).rgb*.2;
          c+=texture2D(color,hitUv+vec2(0.,texel.y*smear)).rgb*.1;
          vec2 e=smoothstep(0.,.12,hitUv)*smoothstep(1.,.88,hitUv);
          float fade=e.x*e.y*(1.-smoothstep(25.,70.,s));
          refl=mix(haze,c,fade);
        }else refl=haze;
        gl_FragColor=vec4(refl*k,amount*mix(.22,.42,pud));
      }`,
      depthTest: false,
      depthWrite: false,
    }),
  )

  // Composite: wet surfaces darken (alpha) and gain the reflection (rgb).
  const wetComposite = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms: { wet: { value: null } },
      vertexShader: quad,
      fragmentShader: `uniform sampler2D wet;varying vec2 vUv;void main(){gl_FragColor=texture2D(wet,vUv);}`,
      depthTest: false,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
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
    if (wetRT) wetRT.setSize(w, h)
    else wetRT = target(w, h)
    wetPass.material.uniforms.texel.value.set(1 / width, 1 / height)
    bloom.setSize(width, height)
    grade.material.uniforms.texel.value.set(1 / width, 1 / height)
    grade.material.uniforms.aspect.value = width / height
  }

  function render(t, night, storm) {
    renderer.setRenderTarget(sceneRT)
    renderer.render(scene, camera)
    // Reflect before the glow so neon smears stay sharp at their source.
    const wu = wetPass.material.uniforms
    wu.color.value = sceneRT.texture
    wu.depth.value = sceneRT.depthTexture
    wu.time.value = t
    wu.rain.value = storm
    wu.wet.value = Math.min(1, 0.22 + 0.5 * night + 0.8 * storm)
    // Rays that leave the screen pick up the lit haze above the street.
    wu.haze.value.copy(scene.fog.color).convertLinearToSRGB().multiplyScalar(0.7 + 0.5 * night)
    renderer.setRenderTarget(wetRT)
    wetPass.render(renderer)
    wetComposite.material.uniforms.wet.value = wetRT.texture
    renderer.setRenderTarget(sceneRT)
    const clear = renderer.autoClear
    renderer.autoClear = false
    wetComposite.render(renderer)
    renderer.autoClear = clear
    // HDR glow: bright windows, neon, energy blasts and the sun corona.
    bloom.strength = 0.42 + 0.4 * night
    bloom.threshold = 0.97 - 0.14 * night
    // Wider halos at night and in rain, as light scatters through the haze.
    bloom.radius = 0.5 + 0.25 * night + 0.15 * storm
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
