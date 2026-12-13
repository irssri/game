import * as T from 'three'

// A 4 × 4 atlas of neon signs. Tubes are drawn with a blurred halo so the
// emission map carries its own glow before bloom.
export function makeSigns(size = 2048) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  const cell = size / 4
  const labels = ['ZENITH', 'RE:LAY', 'N / 07', 'SOLAR', 'APEX', 'ARC', 'NEON', 'KORA', 'NOX', 'HELIOS', 'NOVA', 'VOLT', 'PHASE', 'SYN', 'AERO', 'KAI']
  const sub = ['NIGHT MARKET', 'DATA BAR', 'CLINIC', 'ENERGY', 'HOTEL', 'TRANSIT', 'NOODLES', 'SYNTH', 'ARCADE', 'PHARMA', 'TOWER', 'CHARGE', 'LOUNGE', 'RECORDS', 'DOCK', 'TEA']
  const colors = ['#5ff7ff', '#ff4d6a', '#ffd36b', '#ff7a2f', '#ff5fd2', '#7ab8ff', '#9dff8a', '#e8f4ff']
  for (let i = 0; i < 16; i++) {
    const x = (i % 4) * cell,
      y = Math.floor(i / 4) * cell
    const color = colors[(i * 3) % colors.length]
    const accent = colors[(i * 5 + 2) % colors.length]
    ctx.save()
    ctx.translate(x, y)
    ctx.fillStyle = '#020306'
    ctx.fillRect(0, 0, cell, cell)
    // Frame tube.
    const tube = (draw, col, width) => {
      ctx.strokeStyle = col
      ctx.shadowColor = col
      for (const [blur, alpha, w] of [
        [cell * 0.06, 0.55, width * 2.2],
        [cell * 0.02, 0.9, width],
        [0, 1, width * 0.45],
      ]) {
        ctx.shadowBlur = blur
        ctx.globalAlpha = alpha
        ctx.lineWidth = w
        ctx.strokeStyle = blur ? col : '#ffffff'
        draw()
      }
      ctx.globalAlpha = 1
      ctx.shadowBlur = 0
    }
    const pad = cell * 0.07
    tube(() => {
      ctx.beginPath()
      ctx.roundRect(pad, pad, cell - pad * 2, cell - pad * 2, cell * 0.04)
      ctx.stroke()
    }, accent, cell * 0.012)
    // Emblem.
    tube(() => {
      ctx.beginPath()
      if (i % 3 === 0) ctx.arc(cell / 2, cell * 0.36, cell * 0.14, 0.3, Math.PI * 2 - 0.3)
      else if (i % 3 === 1) {
        ctx.moveTo(cell * 0.36, cell * 0.48)
        ctx.lineTo(cell * 0.5, cell * 0.22)
        ctx.lineTo(cell * 0.64, cell * 0.48)
        ctx.closePath()
      } else {
        for (let k = 0; k < 3; k++) {
          ctx.moveTo(cell * (0.34 + k * 0.1), cell * 0.48)
          ctx.lineTo(cell * (0.42 + k * 0.1), cell * 0.22)
        }
      }
      ctx.stroke()
    }, color, cell * 0.016)
    // Lettering.
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '700 ' + Math.round(cell * 0.15) + 'px sans-serif'
    for (const [blur, alpha, fill] of [
      [cell * 0.05, 0.8, color],
      [0, 1, '#fff7ee'],
    ]) {
      ctx.shadowColor = color
      ctx.shadowBlur = blur
      ctx.globalAlpha = alpha
      ctx.fillStyle = fill
      ctx.fillText(labels[i], cell / 2, cell * 0.68, cell * 0.8)
    }
    ctx.shadowBlur = 0
    ctx.globalAlpha = 0.85
    ctx.fillStyle = accent
    ctx.font = '600 ' + Math.round(cell * 0.055) + 'px sans-serif'
    ctx.fillText(sub[i].split('').join(' '), cell / 2, cell * 0.83, cell * 0.8)
    ctx.restore()
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}
