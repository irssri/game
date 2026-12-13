import * as T from 'three'
import { skills, icon } from './input'
const $ = (s) => document.querySelector(s)
const clamp = T.MathUtils.clamp
export function createHud({ camera, player, city, mobile }, army, save, story, input) {
  const minimap = $('#map').getContext('2d')
  const buttons = skills.map(([key, bind, name, chapter, path]) => {
    const b = document.createElement('button')
    b.innerHTML =
      icon(path) + '<span>' + (mobile ? name : bind) + '</span><small>' + name + '</small><b></b>'
    $('#skills').append(b)
    input.bind(b, key)
    b.title = name
    return b
  })
  const markers = $('#markers'),
    labels = []
  const gold = '#ffcb60',
    red = '#ff4058'
  let count = 0
  function label(pos, name, cls, edge = false) {
    const vec = pos.clone().project(camera)
    let x = vec.x,
      y = vec.y
    const behind = vec.z > 1 || vec.z < -1
    if (behind) {
      x = -x
      y = -y
      if (Math.abs(x) < 0.1) x = 1
    }
    const out = behind || Math.abs(x) > 0.87 || Math.abs(y) > 0.78
    if (!edge && out) return
    if (out) {
      const divisor = Math.max(Math.abs(x) / 0.86, Math.abs(y) / 0.76, 0.001)
      x /= divisor
      y /= divisor
    }
    if (!labels[count]) labels[count] = markers.appendChild(document.createElement('div'))
    const l = labels[count++]
    l.hidden = false
    l.className = cls + (out ? ' edge' : '')
    l.style.left = 50 * (1 + x) + '%'
    l.style.top = 50 * (1 - y) + '%'
    if (l.innerHTML !== name) l.innerHTML = name
    if (out) l.style.setProperty('--a', Math.atan2(-y * innerHeight, x * innerWidth) + 'rad')
  }
  function map(yaw) {
    const c = minimap
    c.clearRect(0, 0, 320, 320)
    c.save()
    // 1.8 px per metre: the dense district reads street by street.
    const k = 1.8,
      edge = 141 / k
    c.translate(160, 160)
    c.rotate(-yaw)
    c.scale(k, k)
    c.fillStyle = '#38506a'
    for (const b of city.buildings) {
      const x = b.x - player.x,
        z = b.z - player.z
      if (Math.abs(x) < 120 && Math.abs(z) < 120) c.fillRect(x - b.w / 2, z - b.d / 2, b.w, b.d)
    }
    function dot(p, color, r, reach = 0) {
      let x = p.x - player.x,
        z = p.z - player.z
      const d = Math.hypot(x, z)
      if (d > edge) {
        if (d > reach) return
        x *= edge / d
        z *= edge / d
      }
      c.beginPath()
      c.arc(x, z, r / k, 0, 7)
      c.fillStyle = color
      c.fill()
    }
    for (const b of story.sites) if (!save.cleared.includes(b.i)) dot(b.pos, '#cd83ff', 7, 260)
    for (const b of story.cache) if (b.mesh.visible) dot(b.pos, '#66ffed', 6, 140)
    for (const e of army.list) dot(e.pos, red, e.boss ? 12 : 6, 110)
    if (story.target) dot(story.target, gold, 9, Infinity)
    c.restore()
    c.fillStyle = 'white'
    c.beginPath()
    c.moveTo(160, 141)
    c.lineTo(173, 175)
    c.lineTo(160, 168)
    c.lineTo(147, 175)
    c.fill()
  }
  let queue = [],
    ttl = 0
  const toast = $('#toast')
  function notify(title, desc, duration = 3) {
    queue.push({ title, desc, duration })
    if (queue.length > 3) queue.shift()
  }
  function reset() {
    queue = []
    ttl = 0
    toast.hidden = true
  }
  let mapTick = 0
  function update(dt, { yaw, target, level, hp, maxHp, cool, slow, flying, held, speed, damage, hint }) {
    camera.updateMatrixWorld()
    count = 0
    const goal = story.target
    if (goal) {
      const distance = Math.round(goal.distanceTo(player))
      if (distance > 19 && !army.list.some((e) => e.pos === goal && distance < 120 && e.tracking)) {
        label(goal, '<i></i>' + distance + ' M', 'goal', true)
      }
    }
    for (const e of army.list) {
      const d = player.distanceTo(e.pos)
      if (d > 155 || !e.tracking) continue
      const point = e.pos.clone()
      point.y += e.radius * (e.boss ? 1.4 : 1.28)
      label(
        point,
        '<i style="width:' + Math.round((e.hp / e.maxHp) * 100) + '%"></i>',
        'enemy' + (e === target ? ' locked' : ''),
        d < 65,
      )
    }
    for (let i = count; i < labels.length; i++) labels[i].hidden = true
    $('#aim').hidden = story.event?.type === 'run' && !target
    $('#aim').className = target ? 'locked' : ''
    $('#hud').classList.toggle('warp', slow)
    $('#damage').style.opacity = damage
    $('#alt').hidden = !flying
    if (flying)
      $('#alt').textContent = Math.round(player.y) + ' M  /  ' + Math.round(3.6 * speed) + ' KM/H'
    $('#level').textContent = 'LV ' + level
    $('#hp').style.width = (hp / maxHp) * 100 + '%'
    $('#life').textContent = Math.ceil(hp)
    $('#xp').style.width = (save.xp % 600) / 6 + '%'
    const line =
      '<strong>' +
      String(Math.min(12, save.chapter + 1)).padStart(2, '0') +
      '  /  ' +
      story.title +
      '</strong>' +
      story.text
    if ($('#mission').innerHTML !== line) $('#mission').innerHTML = line
    const boss = army.list.find((e) => e.boss)
    $('#boss').hidden = !boss
    if (boss)
      $('#boss').innerHTML =
        story.event.name +
        (boss.shielded ? '  /  SHIELDED' : '  /  PHASE ' + boss.phase) +
        '<div><i style="width:' +
        (boss.hp / boss.maxHp) * 100 +
        '%"></i></div>'
    if ((mapTick -= dt) <= 0) {
      map(yaw)
      mapTick = 0.09
    }
    buttons.forEach((b, i) => {
      const [k, , name, ch] = skills[i]
      const cd = cool[k]
      const lock = save.chapter < ch
      b.className = lock ? 'blocked' : cd > 0 ? 'cool' : ''
      b.lastElementChild.textContent = lock ? 'CH ' + (ch + 1) : cd > 0 ? Math.ceil(cd) : ''
      if (k === 'grab') b.querySelector(mobile ? 'span' : 'small').textContent = held ? 'Throw' : name
    })
    if (mobile) $('#fly').classList.toggle('active', flying)
    $('#hint').textContent = hint
    if ((ttl -= dt) <= 0) {
      if (queue.length) {
        const m = queue.shift()
        toast.innerHTML = '<b>' + m.title + '</b>' + m.desc
        ttl = m.duration
      }
      toast.hidden = ttl <= 0
    }
  }
  return { notify, update, reset }
}
