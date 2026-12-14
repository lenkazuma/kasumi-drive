import * as T from 'three/webgpu'

export function seed(n) {
  return () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296
}
export function paper(w, h = w) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d')
}
export function map(c, repeat = false) {
  const m = new T.CanvasTexture(c.canvas)
  m.colorSpace = T.SRGBColorSpace
  if (repeat) m.wrapS = m.wrapT = T.RepeatWrapping
  m.anisotropy = 4
  return m
}
const shopNames = [
  '珈琲 音羽',
  'らーめん 天空',
  '東都電機',
  '花咲薬局',
  'ミライカメラ',
  '焼肉 風林',
  '寿司 海舟',
  'カラオケ',
  '中央書店',
  'ほしマート',
  '楽園遊戯',
  '餃子酒場',
  '極楽温泉',
  '純喫茶 月',
  '東京ストア',
  '居酒屋 一番',
]
const en = [
  'OTOWA COFFEE',
  'TENKŪ RAMEN',
  'TOTO ELECTRIC',
  'HANA PHARMACY',
  'MIRAI CAMERA',
  'FURIN GRILL',
  'KAI SHU SUSHI',
  'KARAOKE',
  'BOOKS',
  'HOSHI MART',
  'GAME CITY',
  'GYOZA BAR',
  'GOKURAKU',
  'CAFE LUNA',
  'TOKYO STORE',
  'IZAKAYA',
]
const vertical = [
  '歌舞伎町',
  '居酒屋',
  'ネオン街',
  'ラーメン',
  '新宿会館',
  'カラオケ',
  '天ぷら',
  '焼肉',
  '夜行列車',
  '免税店',
  'ゲーム',
  '珈琲館',
  '楽園',
  '大黒市場',
  '村田酒店',
  '東京電気',
]
const palette = [
  '#fb2056',
  '#ff6730',
  '#1388ff',
  '#34ede7',
  '#ffd157',
  '#ed263b',
  '#fff2c9',
  '#e62b8b',
  '#5943d9',
  '#04bda4',
  '#fa3c56',
  '#ff9e39',
  '#fe395f',
  '#5b74fb',
  '#3cb5ff',
  '#ff5032',
]
const jp = '"Noto Sans JP","Yu Gothic","Microsoft YaHei",sans-serif'
export function makeAtlas() {
  const r = seed(55),
    c = paper(4096)
  const rect = (x, y, w, h, col) => {
    c.fillStyle = col
    c.fillRect(x, y, w, h)
  }
  const text = (str, x, y, size, color, w, font = jp) => {
    c.font = `900 ${size}px ${font}`
    c.fillStyle = color
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(str, x, y, w)
  }
  const grad = (y, h, a, b) => {
    const g = c.createLinearGradient(0, y, 0, y + h)
    g.addColorStop(0, a)
    g.addColorStop(1, b)
    return g
  }
  const regions = {}
  function draw(key, x, y, w, h, fn) {
    c.save()
    c.translate(x, y)
    c.beginPath()
    c.rect(0, 0, w, h)
    c.clip()
    fn()
    c.restore()
    regions[key] = [(x + 2) / 4096, 1 - (y + h - 2) / 4096, (x + w - 2) / 4096, 1 - (y + 2) / 4096]
  }
  rect(0, 0, 4096, 4096, '#1a1c2a')
  for (let i = 0; i < 16; i++) {
    draw('face' + i, (i % 8) * 512, Math.floor(i / 8) * 1024, 512, 1024, () => {
      const col = ['#464353', '#20304a', '#414961', '#7a7279', '#272b40', '#474855', '#635b62', '#214060'][
        i % 8
      ]
      rect(0, 0, 512, 1024, col)
      const cols = 4 + (i % 5),
        rows = 10,
        cw = 512 / cols,
        ch = 1024 / rows
      const dx = [10, 3, 6, 17][i % 4],
        dy = [28, 7, 15, 35][i % 4]
      for (let row = 0; row < rows; row++) {
        const y = row * ch,
          on = r() > 0.72
        rect(0, y, 512, 4, '#11182e')
        rect(0, y + 5, 512, 3, '#ffffff35')
        for (let j = 0; j < cols; j++) {
          const x = j * cw,
            lit = r() < (on ? 0.86 : 0.21),
            warm = r() < 0.48
          const w = cw - dx,
            h = ch - dy
          rect(x + dx / 2 - 3, y + 6, w + 5, h + 5, '#14182a')
          rect(
            x + dx / 2,
            y + 8,
            w,
            h,
            lit
              ? grad(y, h, warm ? '#fff0d0' : '#d2f7ff', warm ? '#9a6351' : '#506084')
              : grad(y, h, '#263047', r() < 0.5 ? '#384d70' : '#141c30'),
          )
          if (lit) {
            rect(x + dx / 2 + 6, y + 13, w * 0.72, 3, '#fff')
            for (let k = 0; k < 5; k++)
              rect(x + dx / 2 + r() * w * 0.75, y + 8 + h * 0.65, r() * w * 0.25, h * 0.35, '#12172a80')
            if (r() < 0.27) for (let k = 0; k < h; k += 5) rect(x + dx / 2, y + 8 + k, w, 2, '#191a3255')
          }
          rect(x + dx / 2, y + 8, w, h, `rgba(11,17,37,${r() * 0.44})`)
          rect(x + cw / 2, y + 8, 3, h, '#1b2237')
          rect(x + dx / 2, y + 8 + h * 0.32, w, 2, '#14192c')
          if (i % 4 === 3) {
            rect(x, y + ch - 30, cw, 25, '#343243')
            for (let k = 0; k < cw; k += 8) rect(x + k, y + ch - 30, 3, 25, '#161728')
            rect(x, y + ch - 31, cw, 3, '#998b8e')
          }
        }
      }
      rect(0, 0, 512, 1024, grad(0, 1024, '#54658930', '#090e23a0'))
    })
    const p = palette[i],
      bg = i % 3 === 0 ? '#101735' : p,
      ink = i % 3 === 0 ? p : i % 4 === 0 ? '#1a1227' : '#fffbe7'
    draw('v' + i, i * 128, 2048, 128, 512, () => {
      rect(0, 0, 128, 512, bg)
      c.lineWidth = 3
      c.strokeStyle = ink
      c.strokeRect(8, 8, 112, 496)
      const s = vertical[i]
      c.shadowBlur = 11
      c.shadowColor = ink
      for (let j = 0; j < s.length; j++)
        text(s[j], 64, 16 + ((j + 0.5) * 430) / s.length, Math.min(97, 418 / s.length), ink, 105)
      text(i % 2 ? 'B1F' : '24H', 64, 474, 26, ink, 99, 'Arial')
    })
    draw('s' + i, (i % 4) * 1024, 2560 + Math.floor(i / 4) * 128, 1024, 128, () => {
      rect(0, 0, 1024, 128, bg)
      rect(0, 6, 1024, 4, ink)
      rect(0, 118, 1024, 4, ink)
      text(shopNames[i], 396, 61, 83, ink, 700)
      text(en[i], 867, 58, 26, ink, 265, 'Arial')
      text('●  OPEN  24  ●', 867, 90, 15, ink, 242, 'Arial')
    })
    draw('store' + i, (i % 8) * 512, 3072 + Math.floor(i / 8) * 256, 512, 256, () => {
      const detail = seed(117 + i)
      const warm = r() > 0.47
      rect(0, 0, 512, 256, grad(0, 256, warm ? '#bd7953' : '#7692b3', '#16182b'))
      for (let k = 0; k < 7; k++) {
        const x = k * 74
        rect(x, 20, 68, 5, '#ffedca')
        for (let l = 0; l < 4; l++) {
          for (let m = 0; m < 9; m++)
            rect(
              x + 8 * m,
              68 + l * 37,
              4 + r() * 6,
              15 + r() * 15,
              r() < 0.65 ? palette[Math.floor(r() * 16)] : '#f4d694',
            )
          rect(x, 91 + l * 37, 69, 9, '#241e2a')
        }
        rect(x, 32, 68, 219, '#292f4977')
        if (r() < 0.5) {
          rect(x + 8, 66, 48, 79, p)
          text('祭', x + 32, 91, 29, 'white', 42)
          text('¥680', x + 32, 124, 14, 'white', 41)
        }
        rect(x, 0, 7, 256, '#181b29')
        rect(x + 6, 0, 2, 256, '#87848c')
      }
      if (i % 4 !== 2) {
        const wood = i % 2 === 1
        rect(0, 0, 512, 256, grad(0, 256, wood ? '#472429' : '#101931', wood ? '#a05737' : '#475170'))
        for (let k = 0; k < 12; k++) {
          const x = k * 43
          rect(x, 0, 3, 256, '#151621')
          rect(x + 4, 30, 37, 162, grad(30, 162, wood ? '#ffcb83' : '#7797bc', wood ? '#85412e' : '#213150'))
          for (let l = 0; l < 6; l++) {
            const h = detail() * 57
            rect(x + detail() * 30, 192 - h, 5 + detail() * 8, h, '#1c1429af')
          }
          for (let y = 38; y < 168; y += 29) rect(x, y, 42, 2, '#25111f72')
          if (k % 4 === 0) {
            rect(x + 8, 43, 72, 92, '#222338')
            rect(x + 11, 46, 66, 86, p)
            text(shopNames[i][k / 4], x + 45, 80, 40, 'white', 55)
            text('OPEN', x + 45, 115, 13, 'white', 52, 'Arial')
          }
          rect(x, 205, 42, 5, '#222330')
        }
        rect(0, 6, 512, 8, wood ? '#ff9b58' : '#d9f6ff')
      }
      rect(0, 35, 512, 8, '#262238')
      rect(0, 225, 512, 31, '#191c28')
      rect(215, 42, 82, 210, '#16182cbd')
      rect(230, 60, 47, 108, '#9d766e')
      rect(280, 122, 4, 40, '#bbb')
    })
  }
  for (let i = 0; i < 8; i++)
    draw('ad' + i, 2048 + (i % 4) * 512, 2048 + Math.floor(i / 4) * 256, 512, 256, () => {
      const p = palette[i]
      rect(0, 0, 512, 256, grad(0, 256, p, '#20144c'))
      c.fillStyle = '#fff0d2'
      c.beginPath()
      c.arc(365, 118, 89, 0, 7)
      c.fill()
      for (let j = 0; j < 6; j++) {
        c.fillStyle = `rgba(18,22,58,${0.3 + j * 0.12})`
        c.beginPath()
        c.moveTo(0, 256)
        for (let k = 0; k <= 520; k += 13) c.lineTo(k, 140 + j * 18 + Math.sin(k * 0.03 + j) * 18 + r() * 9)
        c.lineTo(520, 256)
        c.fill()
      }
      text(
        ['東京', '旅路', '未来', '光速', '桜花', '夜空', '霞', '疾走'][i],
        140,
        108,
        103,
        'white',
        247,
        '"Noto Serif JP",serif',
      )
      text(
        ['CITY LIGHTS', 'JOURNEY', 'A NEW ERA', 'VELOCITY', 'BLOSSOM', 'MIDNIGHT', 'KASUMI', 'RUN FREE'][i],
        145,
        205,
        25,
        'white',
        250,
        'Arial',
      )
    })
  draw('blue', 0, 3584, 1024, 384, () => {
    rect(0, 0, 1024, 384, '#1554b4')
    c.strokeStyle = '#eaffff'
    c.lineWidth = 9
    c.strokeRect(11, 11, 1002, 362)
    text('新 宿    渋 谷', 512, 65, 68, 'white', 570)
    text('Shinjuku     Shibuya', 512, 129, 37, 'white', 540, 'Arial')
    text('池 袋', 151, 198, 53, 'white', 257)
    text('上 野', 869, 198, 53, 'white', 257)
    text('Ikebukuro', 151, 253, 32, 'white', 257, 'Arial')
    text('Ueno', 869, 253, 32, 'white', 257, 'Arial')
    text('← ─ ↑ ─ →', 512, 279, 123, 'white', 600)
  })
  draw('white', 1100, 3660, 128, 128, () => rect(0, 0, 128, 128, '#fff'))
  draw('tile', 1280, 3584, 512, 512, () => {
    rect(0, 0, 512, 512, '#282735')
    for (let j = 0; j < 512; j += 32)
      for (let k = 0; k < 512; k += 64) rect(k, j, 62, 30, `hsl(224 10% ${34 + r() * 13}%)`)
  })
  return { texture: map(c), regions }
}

export function markings() {
  const c = paper(2048),
    s = 2048 / 120
  c.translate(1024, 1024)
  c.scale(s, s)
  const line = (x, y, w, h, color = '#e4e7ef') => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  line(-60, -60, 120, 120, '#000')
  for (let k = 0; k < 4; k++) {
    c.rotate(Math.PI / 2)
    line(-0.16, 11, 0.1, 50, '#ffae49')
    line(0.06, 11, 0.1, 50, '#ffae49')
    line(-8.65, 10, 0.17, 50)
    line(8.48, 10, 0.17, 50)
    for (let i = -8; i <= 8; i += 1) line(i - 0.31, 10, 0.62, 3.6)
    line(-8.6, 15, 8.6, 0.35)
    for (let i = 17; i < 60; i += 8) for (const x of [-4.6, 4.45]) line(x, i, 0.15, 4)
    for (const x of [-2.3, -6.5]) {
      line(x - 0.12, 22, 0.24, 4.7)
      c.beginPath()
      c.moveTo(x, 20)
      c.lineTo(x - 0.66, 22.6)
      c.lineTo(x + 0.66, 22.6)
      c.fill()
      if (x < -5) {
        line(x - 0.9, 23, 0.9, 0.2)
        line(x - 0.9, 21.5, 0.2, 1.55)
      }
    }
    for (let i = 16; i < 60; i += 6) line(-8.95, i, 0.29, 1.2, '#464450')
    c.fillStyle = '#f1aa50'
    c.font = 'bold 2.2px Arial'
    c.textAlign = 'center'
    c.save()
    c.scale(1, 2.2)
    c.fillText('50', -6.5, 17)
    c.restore()
  }
  return map(c, true)
}
