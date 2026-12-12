const $ = (s) => document.querySelector(s)
const binds = {
  Space: 'up',
  KeyC: 'down',
  KeyF: 'fly',
  KeyQ: 'slam',
  KeyE: 'grab',
  KeyR: 'arc',
  KeyT: 'slow',
  KeyJ: 'fire',
  ShiftLeft: 'boost',
  ShiftRight: 'boost',
}
export const skills = [
  ['slam', 'Q', 'Impact', 0, 'M4 12l8 8 8-8M4 5l8 8 8-8'],
  ['grab', 'E', 'Lift', 1, 'M12 3l9 6-9 5-9-5zM3 15l9 6 9-6'],
  ['arc', 'R', 'Arc', 2, 'M14 2L4 14h7l-1 8 10-13h-7z'],
  ['slow', 'T', 'Warp', 4, 'M12 3a9 9 0 1 1-7 3M3 3v5h5M12 7v6l4 2'],
]
export const icon = (d) => '<svg viewBox="0 0 24 24"><path d="' + d + '"/></svg>'
export function createInput({ mobile, playing, settings, show }) {
  const view = $('#view'),
    held = {},
    pressed = {}
  let dx = 0,
    dy = 0,
    x = 0,
    z = 0,
    lookId,
    stickId,
    sx,
    sy,
    tx,
    ty,
    locked = false
  const set = (k, on) => {
    if (on && !held[k]) pressed[k] = true
    held[k] = on
  }
  const look = (a, b) => {
    if (!playing()) return
    dx += a
    dy += b
  }
  function lock() {
    if (document.pointerLockElement || mobile) return
    try {
      view.requestPointerLock()?.catch(() => {})
    } catch {}
  }
  document.addEventListener('pointerlockchange', () => {
    const current = document.pointerLockElement === view
    if (locked && !current && playing()) show('pause')
    locked = current
  })
  function release() {
    for (const k in held) held[k] = false
    for (const k in pressed) pressed[k] = false
    dx = dy = x = z = 0
    stickId = lookId = null
    $('#stick i').style.transform = ''
  }
  addEventListener('blur', release)
  addEventListener('keydown', (e) => {
    if (!playing() || e.ctrlKey || e.metaKey || e.altKey) return
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault()
    if (!e.repeat) set(binds[e.code] || e.code, true)
  })
  addEventListener('keyup', (e) => set(binds[e.code] || e.code, false))
  addEventListener('contextmenu', (e) => e.preventDefault())
  view.onpointerdown = (e) => {
    if (!playing()) return
    if (e.pointerType === 'mouse') {
      set(e.button === 2 ? 'arc' : 'fire', true)
      lock()
    }
    if (!locked) {
      lookId = e.pointerId
      tx = e.clientX
      ty = e.clientY
      view.setPointerCapture(lookId)
    }
  }
  addEventListener('pointermove', (e) => {
    if (locked) look(e.movementX, e.movementY)
    else if (e.pointerId === lookId) {
      look((e.clientX - tx) * 2.3, (e.clientY - ty) * 2.3)
      tx = e.clientX
      ty = e.clientY
    }
  })
  function up(e) {
    if (e.pointerType === 'mouse') set(e.button === 2 ? 'arc' : 'fire', false)
    if (e.pointerId === lookId) lookId = null
  }
  addEventListener('pointerup', up)
  addEventListener('pointercancel', up)
  $('#pause').onclick = () => show('pause')
  if (mobile) {
    document.body.classList.add('mobile')
    const stick = $('#stick')
    stick.onpointerdown = (e) => {
      stickId = e.pointerId
      stick.setPointerCapture(stickId)
      const rect = stick.getBoundingClientRect()
      sx = rect.left + rect.width / 2
      sy = rect.top + rect.height / 2
      stick.onpointermove(e)
    }
    stick.onpointermove = (e) => {
      if (e.pointerId !== stickId) return
      const a = e.clientX - sx,
        b = e.clientY - sy,
        r = stick.offsetWidth * 0.35
      const f = 1 / Math.max(r, Math.hypot(a, b))
      x = a * f
      z = -b * f
      stick.firstChild.style.transform = 'translate(' + x * r + 'px,' + -z * r + 'px)'
    }
    stick.onlostpointercapture = () => {
      x = z = 0
      stickId = null
      stick.firstChild.style.transform = ''
    }
    for (const [key, label] of [
      ['fly', 'Fly'],
      ['boost', 'Boost'],
      ['up', '↑'],
      ['down', '↓'],
      ['fire', 'Blast'],
    ]) {
      const b = document.createElement('button')
      b.textContent = label
      b.id = key
      $('#actions').append(b)
      bind(b, key)
    }
  }
  function bind(b, key) {
    b.onpointerdown = (e) => {
      b.setPointerCapture(e.pointerId)
      set(key, true)
    }
    b.onlostpointercapture = () => set(key, false)
  }
  function read(dt) {
    const l = settings.sensitivity
    const inp = {
      held,
      tap: { ...pressed },
      x: x + (held.KeyD ? 1 : 0) - (held.KeyA ? 1 : 0),
      z: z + (held.KeyW ? 1 : 0) - (held.KeyS ? 1 : 0),
      yaw: l * (dx * 0.0027 + dt * 2.3 * ((held.ArrowRight ? 1 : 0) - (held.ArrowLeft ? 1 : 0))),
      pitch: l * (dy * 0.0027 + dt * 1.55 * ((held.ArrowDown ? 1 : 0) - (held.ArrowUp ? 1 : 0))),
    }
    dx = dy = 0
    for (const k in pressed) pressed[k] = false
    return inp
  }
  return { read, bind, lock, release }
}
export function guide(mobile) {
  const rows = mobile
    ? [
        ['Move / Look', 'Left stick / Swipe'],
        ['Toggle flight / Jump', 'Fly / ↑'],
        ['Ascend / Descend', 'Hold ↑ / ↓'],
        ['Supersonic flight', 'Hold Boost'],
        ['Energy blast', 'Hold Blast'],
        ['Powers', 'Tap icons'],
      ]
    : [
        ['Move / Look', 'WASD / Mouse or arrows'],
        ['Jump / Toggle flight', 'Space / F'],
        ['Ascend / Descend', 'Space / C'],
        ['Sprint / Supersonic flight', 'Hold Shift'],
        ['Energy blast', 'Hold left click or J'],
        ['Impact / Aerial slam', 'Q'],
        ['Telekinesis', 'E to lift, E to throw'],
        ['Chain lightning', 'R or right click'],
        ['Time warp', 'T'],
        ['Pause / Resume', 'P or Esc'],
      ]
  return (
    '<div class="guide">' +
    rows.map(([a, b]) => '<div>' + a + '<b>' + b + '</b></div>').join('') +
    '</div><p>Follow gold markers. Hold boost above 160 m for supersonic flight. Aim near a target to lock on. Clear chapters to unlock Lift, Arc and Warp. Recover health by avoiding damage. Purple patrols and cyan memory shards grant extra XP.</p>'
  )
}
