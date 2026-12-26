import type * as THREE_NS from 'three'

export interface LabelDef {
  text: string
  anchor: [number, number, number]
  pos: [number, number, number]
  partId?: string
  accent?: string
}

export function build3DLabelGroup(THREE: typeof THREE_NS, defs: LabelDef[]): THREE_NS.Group {
  const group = new THREE.Group()
  if (typeof document === 'undefined') return group

  for (const d of defs) {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) continue

    const fontSize = 26
    ctx.font = `600 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`
    const textW = Math.ceil(ctx.measureText(d.text).width)
    const padX = 22
    const w = textW + padX * 2
    const h = 50
    canvas.width = w
    canvas.height = h

    // Warm parchment badge with dark ink border & accent bar
    ctx.fillStyle = 'rgba(250, 246, 237, 0.94)'
    ctx.strokeStyle = d.accent || '#2d5a4c'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.roundRect(2, 2, w - 4, h - 4, 10)
    ctx.fill()
    ctx.stroke()

    // Left accent stripe
    ctx.fillStyle = d.accent || '#2d5a4c'
    ctx.beginPath()
    ctx.roundRect(2, 2, 10, h - 4, [10, 0, 0, 10])
    ctx.fill()

    // Crisp dark ink label text
    ctx.font = `700 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`
    ctx.fillStyle = '#241e18'
    ctx.textBaseline = 'middle'
    ctx.fillText(d.text, padX + 4, h / 2 + 1)

    const tex = new THREE.CanvasTexture(canvas)
    tex.needsUpdate = true

    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false
    })
    const sprite = new THREE.Sprite(mat)
    sprite.position.set(d.pos[0], d.pos[1], d.pos[2])
    const scaleH = 0.44
    sprite.scale.set((w / h) * scaleH, scaleH, 1)
    sprite.renderOrder = 999
    if (d.partId) {
      sprite.userData.partId = d.partId
      sprite.userData.isLabel = true
    }
    group.add(sprite)

    // Thin 3D leader stem line + anchor dot
    const pts = [
      new THREE.Vector3(d.anchor[0], d.anchor[1], d.anchor[2]),
      new THREE.Vector3(d.pos[0], d.pos[1] - 0.16, d.pos[2])
    ]
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts)
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xd9cbb5,
      transparent: true,
      opacity: 0.82
    })
    const line = new THREE.Line(lineGeo, lineMat)
    group.add(line)

    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xe6b450 })
    )
    dot.position.set(d.anchor[0], d.anchor[1], d.anchor[2])
    group.add(dot)
  }

  return group
}
