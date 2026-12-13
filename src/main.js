import './style.css'
import './atmosphere'
import * as T from 'three'
import { createHero } from './hero'
import { createDistrict } from './district'
import { createBackdrop } from './backdrop'
import { loadAssets } from './assets'
import { chapters } from './story'
import { createWind } from './wind'
import { createSky } from './sky'
import { createEffects } from './effects'
import { createAudio } from './audio'
import { createGame } from './game'
import { createPost } from './post'
const $ = (s) => document.querySelector(s)
const view = $('#view'),
  menu = $('#menu'),
  panel = $('#panel'),
  hud = $('#hud')
const mobile = matchMedia('(pointer:coarse)').matches
let renderer
try {
  renderer = new T.WebGLRenderer({
    canvas: view,
    antialias: !mobile,
    powerPreference: 'high-performance',
  })
} catch (error) {
  $('#loading').innerHTML =
    '<b>WebGL 2 unavailable</b><p>Enable browser graphics acceleration or try a WebGL 2 browser.</p>'
  throw error
}
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.15
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(45, 1, 0.08, 1800)
camera.rotation.order = 'YXZ'
const audio = createAudio(),
  sound = audio.sound
const bar = $('#loading progress')
const status = $('#status')
const assets = await loadAssets(renderer, (p) => {
  bar.value = p
  status.textContent = 'Streaming Meridian district  ' + Math.round(p * 100) + '%'
})
status.textContent = 'Building district'
const sky = createSky(scene, camera, mobile, renderer),
  backdrop = createBackdrop(scene),
  city = createDistrict(scene, assets, chapters),
  hero = createHero(assets),
  fx = createEffects(scene, assets)
const wind = createWind(scene, camera)
// The sun casts real shadows in a box that follows the camera.
const sun = sky.key
sun.castShadow = true
sun.shadow.bias = -0.0004
sun.shadow.normalBias = 0.04
const shadowCam = sun.shadow.camera
scene.add(sun.target)
function shadowSize() {
  const size = settings.quality === 'High' ? 4096 : mobile ? 1024 : 2048
  if (sun.shadow.mapSize.x !== size) {
    sun.shadow.mapSize.set(size, size)
    sun.shadow.map?.dispose()
    sun.shadow.map = null
  }
  renderer.shadowMap.enabled = settings.quality !== 'Low'
}
const focus = new T.Vector3(),
  lightView = new T.Matrix4(),
  snap = new T.Vector3()
function placeShadow() {
  const range = 110
  Object.assign(shadowCam, { left: -range, right: range, top: range, bottom: -range, near: 1, far: 900 })
  shadowCam.updateProjectionMatrix()
  // Centre ahead of the camera and snap to whole texels to stop shimmering.
  camera.getWorldDirection(focus)
  focus.y = 0
  focus.normalize().multiplyScalar(range * 0.55).add(camera.position)
  lightView.lookAt(sky.sun, new T.Vector3(), T.Object3D.DEFAULT_UP)
  snap.copy(focus).applyMatrix4(lightView.clone().invert())
  const texel = (2 * range) / sun.shadow.mapSize.x
  snap.x = Math.round(snap.x / texel) * texel
  snap.y = Math.round(snap.y / texel) * texel
  focus.copy(snap.applyMatrix4(lightView))
  sun.target.position.copy(focus)
  sun.position.copy(sky.sun).multiplyScalar(450).add(focus)
}
const post = createPost(renderer, scene, camera, sky)
const buffer = new T.Vector2()
// Low graphics draws straight to the canvas. Other levels add the cinematic pass.
const cinematic = () => settings.quality !== 'Low'
const player = hero.root.position
scene.add(hero.root)
// Character fill, as a film set would: a soft key from just off the camera so
// the hero reads against dusk and night backdrops without lighting the city.
const fill = new T.PointLight(0xdde6ff, 0, 5.5, 2)
scene.add(fill)
const fillDir = new T.Vector3()
function placeFill(night) {
  fillDir.subVectors(camera.position, player).setY(0).normalize()
  fill.position.copy(player).addScaledVector(fillDir, 2.6)
  fill.position.y += 2.4
  fillDir.set(-fillDir.z, 0, fillDir.x)
  fill.position.addScaledVector(fillDir, 1.2)
  fill.intensity = 7 + 1 * night
}
let frameCount = 0,
  frameDuration = 0
let state = 'title',
  t = 0,
  last = performance.now(),
  ratio = 1
const settings = { sound: true, sensitivity: 1, quality: 'Auto', shake: true, guide: true }
try {
  Object.assign(settings, JSON.parse(localStorage.getItem('odSettings')))
} catch {}
function saveSettings() {
  try {
    localStorage.setItem('odSettings', JSON.stringify(settings))
  } catch {}
}
function resize() {
  shadowSize()
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(
    Math.min(
      devicePixelRatio,
      settings.quality === 'High' ? 2 : settings.quality === 'Low' ? 0.67 : mobile ? 1 : 1.4,
    ) * ratio,
  )
  renderer.setSize(innerWidth, innerHeight, false)
  renderer.getDrawingBufferSize(buffer)
  if (cinematic()) post.setSize(buffer.x, buffer.y, mobile && settings.quality !== 'High' ? 0 : 4)
}
addEventListener('resize', resize)
resize()
if (import.meta.env.DEV) window.__three = { renderer, scene, camera, T }
const game = createGame({
  assets,
  scene,
  camera,
  city,
  hero,
  player,
  fx,
  sound,
  mobile,
  settings,
  playing: () => state === 'play',
  show,
})
const icons = {
  play: '<path d="M6 4l13 8-13 8z" fill="currentColor"/>',
  next: '<path d="M5 5l7 7-7 7M13 5l7 7-7 7" stroke-width="2.5"/>',
  controls:
    '<path d="M8 5h8q4 0 5 6l1 6q-1 5-6-1H8q-5 6-6 1l1-6q1-6 5-6Z M6 11h4m-2-2v4m7-1h.1m2-2h.1"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M10 2h4l.7 2.6 2 .9 2.5-1L21.5 8 20 10v4l1.5 2-2.3 3.5-2.5-1-2 .9L14 22h-4l-.7-2.6-2-.9-2.5 1L2.5 16 4 14v-4L2.5 8l2.3-3.5 2.5 1 2-.9Z"/>',
  back: '<path d="M21 12H3m7-7-7 7 7 7"/>',
  audio: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>',
  silent: '<path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6"/>',
}
const svg = (name) => '<svg viewBox="0 0 24 24">' + icons[name] + '</svg>'
function setSound() {
  audio.mute(!settings.sound)
  $('#audio').innerHTML =
    svg(settings.sound ? 'audio' : 'silent') + 'Sound ' + (settings.sound ? 'on' : 'off')
}
setSound()
$('#audio').onclick = () => {
  settings.sound = !settings.sound
  setSound()
  audio.start()
  sound('click')
  saveSettings()
}
if (!document.fullscreenEnabled) $('#fullscreen').hidden = true
$('#fullscreen').onclick = () =>
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
const title = '<div class="logo"><div class="project">PROJECT</div><h1>OVER<em>DRIVE</em></h1></div>'
function show(page) {
  if (state === 'play' && page !== 'play') {
    game.release()
    if (document.pointerLockElement) document.exitPointerLock()
  }
  state = page
  hud.hidden = page !== 'play'
  menu.hidden = !hud.hidden
  if (page === 'play') {
    document.activeElement.blur()
    return
  }
  menu.classList.toggle('sub', page !== 'title')
  menu.scrollTop = 0
  const heading = (x) => '<h2>' + x + '</h2>'
  const buttons = []
  const button = (icon, label, fn) => buttons.push({ icon, label, fn })
  const sub = (icon, label, html) => {
    button(icon, label, () => {
      menu.classList.add('sub')
      panel.innerHTML =
        heading(label) +
        html +
        '<div class="nav"><button id="back">' +
        svg('back') +
        'Back</button></div>'
      $('#back').onclick = () => show(page)
      if (icon === 'settings') initSettings()
    })
  }
  const start = () => {
    game.start()
    resume()
  }
  function resume() {
    show('play')
    if (!mobile) game.lock()
  }
  if (page === 'title') {
    player.copy(city.start)
    hero.root.rotation.set(0, Math.PI - 0.5, 0)
    panel.innerHTML = title
    button('play', game.saved ? 'Continue' : 'Start game', start)
  } else if (page === 'pause') {
    panel.innerHTML = heading('Paused') + game.stats()
    button('play', 'Resume', resume)
  } else {
    panel.innerHTML =
      heading(page === 'win' ? 'City liberated' : 'Signal lost') +
      (page === 'win'
        ? '<p>The archive opens. Millions of voices fill the airwaves, and for the first time in decades the lights of Nova City answer to its people.</p>'
        : '') +
      game.stats()
    button('play', page === 'win' ? 'Free roam' : 'Retry checkpoint', () => {
      game.retry()
      resume()
    })
  }
  if (page === 'pause' || page === 'title') {
    sub('controls', 'Controls', game.guide)
    sub('settings', 'Settings', '<div id="options"></div>')
  }
  if (page !== 'title')
    button('back', 'Main menu', () => {
      game.end()
      show('title')
    })
  panel.insertAdjacentHTML(
    'beforeend',
    '<div class="nav">' +
      buttons
        .map(
          ({ icon, label }, i) =>
            '<button class="' +
            (i ? '' : 'primary') +
            '">' +
            svg(icon) +
            label +
            (i ? '' : svg('next')) +
            '</button>',
        )
        .join('') +
      '</div>',
  )
  panel.querySelectorAll('button').forEach(
    (el, i) =>
      (el.onclick = () => {
        audio.start()
        sound('click')
        buttons[i].fn()
      }),
  )
  function initSettings() {
    const options = $('#options')
    options.innerHTML = ''
    function row(label, value, fn) {
      const b = document.createElement('button')
      b.className = 'row'
      b.innerHTML = label + '<strong>' + value + '</strong>'
      b.onclick = () => {
        sound('click')
        fn()
        saveSettings()
        initSettings()
      }
      options.append(b)
    }
    row('Graphics', settings.quality, () => {
      settings.quality = { Auto: 'High', High: 'Low', Low: 'Auto' }[settings.quality]
      ratio = 1
      resize()
    })
    row(
      'Look speed',
      settings.sensitivity + '×',
      () => (settings.sensitivity = settings.sensitivity >= 2 ? 0.5 : settings.sensitivity + 0.25),
    )
    row('Gate assist', settings.guide ? 'On' : 'Off', () => (settings.guide = !settings.guide))
    row('Camera shake', settings.shake ? 'On' : 'Off', () => (settings.shake = !settings.shake))
    if (game.saved)
      row('Reset progress', 'New game', () => {
        if (confirm('Erase your campaign and start over?')) {
          game.reset()
          show('title')
        }
      })
  }
}
addEventListener('keydown', (e) => {
  if (e.repeat) return
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (state === 'play') show('pause')
    else if ($('#back')) $('#back').click()
    else if (state === 'pause') $('.primary').click()
  }
  if (e.code === 'Enter' && document.activeElement.tagName !== 'BUTTON')
    panel.querySelector('button')?.click()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'play') show('pause')
})
show('title')
function frame(now) {
  const dt = Math.min(0.05, (now - last) * 0.001)
  if (settings.quality === 'Auto' && !document.hidden) {
    frameDuration += Math.min(120, now - last)
    if (++frameCount === 55) {
      const average = frameDuration / frameCount,
        previous = ratio
      if (average > 29) ratio = Math.max(0.62, ratio - 0.13)
      else if (average < 18) ratio = Math.min(1, ratio + 0.04)
      if (ratio !== previous) resize()
      frameDuration = frameCount = 0
    }
  }
  last = now
  t += dt
  let flags = {}
  if (state === 'title') {
    const portrait = camera.aspect < 1
    camera.fov = portrait ? 60 : 42
    const distance = portrait ? Math.max(4.6, 2.5 / camera.aspect) : 4.1
    camera.rotation.set(portrait ? -0.16 : 0.015, -0.115 + Math.sin(t * 0.13) * 0.016, 0)
    camera.position.copy(player)
    camera.position.y += portrait ? 0.26 : 1.06
    camera.position.addScaledVector(new T.Vector3(0, 0, 1).applyQuaternion(camera.quaternion), distance)
    camera.position.addScaledVector(
      new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion),
      -distance * (portrait ? 0.16 : 0.183) * camera.aspect,
    )
    camera.updateProjectionMatrix()
    hero.update({ t, dt })
    fx.update(dt)
  } else if (state === 'play') flags = game.step(dt)
  audio.update({ ...flags, paused: state !== 'play' })
  const night = sky(state === 'title' ? t : game.time, dt, state === 'title')
  city.update(t, night, sky.storm)
  backdrop.update(t, night)
  if (renderer.shadowMap.enabled) placeShadow()
  placeFill(night)
  wind(t, state === 'title', flags.boost && flags.flight, flags.fast, night)
  game.shade()
  if (cinematic()) post.render(t, night, sky.storm)
  else renderer.render(scene, camera)
  $('#loading').hidden = true
  requestAnimationFrame(frame)
}
// Compile every material up front so the first seconds of play never hitch.
status.textContent = 'Compiling shaders'
if (cinematic()) await post.compile()
else await renderer.compileAsync(scene, camera).catch(() => {})
requestAnimationFrame(frame)
