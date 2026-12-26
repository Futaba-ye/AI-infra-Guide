import type * as THREE_NS from 'three'
import { build3DLabelGroup } from './gpu3dLabels'

export interface BoardBuildResult {
  group: THREE_NS.Group
  updateExplode: (amount: number) => void
  setLabelsVisible: (show: boolean) => void
  spinFans: (timeSec: number) => void
}

function tagPart(obj: THREE_NS.Object3D, partId: string, extra?: Record<string, any>) {
  obj.traverse((child) => {
    child.userData.partId = partId
    if (extra) Object.assign(child.userData, extra)
  })
}

export function buildGraphicsCardBoard(THREE: typeof THREE_NS): BoardBuildResult {
  const root = new THREE.Group()

  // 1. Host Motherboard Base + CPU + DDR5 DIMMs + PCIe Slot
  const hostGroup = new THREE.Group()
  const mobo = new THREE.Mesh(
    new THREE.BoxGeometry(13.4, 0.18, 4.2),
    new THREE.MeshStandardMaterial({ color: 0x2a312c, roughness: 0.72, metalness: 0.18 })
  )
  mobo.position.set(0, -2.05, 0)
  hostGroup.add(mobo)

  const cpuIhs = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.18, 1.3),
    new THREE.MeshStandardMaterial({ color: 0xc5ccd3, roughness: 0.28, metalness: 0.88 })
  )
  cpuIhs.position.set(-4.75, -1.88, -0.75)
  hostGroup.add(cpuIhs)

  const dimmMat = new THREE.MeshStandardMaterial({ color: 0x234b6e, roughness: 0.38, metalness: 0.35 })
  for (let d = 0; d < 2; d++) {
    const dimm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.82, 2.2), dimmMat)
    dimm.position.set(-3.45 + d * 0.36, -1.56, -0.55)
    hostGroup.add(dimm)
  }

  const slotPlastic = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, 0.32, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.55 })
  )
  slotPlastic.position.set(0.6, -1.82, 0)
  hostGroup.add(slotPlastic)
  tagPart(hostGroup, 'host')
  root.add(hostGroup)

  // 2. Main PCB Board + Metal Backplate (with core cutout) + Copper Bus Traces + Left L-Bracket
  const card = new THREE.Group()
  const pcbMat = new THREE.MeshStandardMaterial({ color: 0x152922, roughness: 0.62, metalness: 0.22 })
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(10.8, 4.3, 0.16), pcbMat)
  pcb.position.set(0, 0.65, 0)
  card.add(pcb)

  // Anodized Metal Backplate (-Z side) with central core capacitor cutout
  const bpMat = new THREE.MeshStandardMaterial({ color: 0x2c3137, roughness: 0.38, metalness: 0.78 })
  const bpLeft = new THREE.Mesh(new THREE.BoxGeometry(3.8, 4.2, 0.06), bpMat)
  bpLeft.position.set(-3.45, 0.65, -0.12)
  const bpRight = bpLeft.clone()
  bpRight.position.set(3.45, 0.65, -0.12)
  const bpTop = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.15, 0.06), bpMat)
  bpTop.position.set(0, 2.18, -0.12)
  const bpBot = bpTop.clone()
  bpBot.position.set(0, -0.88, -0.12)
  card.add(bpLeft, bpRight, bpTop, bpBot)

  // Golden Copper Bus Traces on PCB Front (PCIe -> GPU -> HBM & NVLink -> GPU)
  const traceMat = new THREE.MeshStandardMaterial({ color: 0xc99738, roughness: 0.35, metalness: 0.85 })
  for (let t = -2; t <= 2; t++) {
    const vTrace = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.1, 0.015), traceMat)
    vTrace.position.set(0.3 + t * 0.22, -1.05, 0.09)
    const nvTrace = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.75, 0.015), traceMat)
    nvTrace.position.set(t * 0.35, 2.45, 0.09)
    card.add(vTrace, nvTrace)
  }

  // Left Stainless I/O Bracket with Top L-Flange & Grille Slots
  const bracketMat = new THREE.MeshStandardMaterial({ color: 0xcbd0d6, roughness: 0.28, metalness: 0.88 })
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.95, 0.82), bracketMat)
  bracket.position.set(-5.48, 0.52, 0.12)
  const lFlange = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 0.82), bracketMat)
  lFlange.position.set(-5.72, 2.98, 0.12)
  const ventMat = new THREE.MeshBasicMaterial({ color: 0x16181a })
  for (let v = 0; v < 5; v++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.16), ventMat)
    slot.position.set(-5.48, -0.5 + v * 0.62, 0.18)
    card.add(slot)
  }
  card.add(bracket, lFlange)

  // 3. Bottom PCIe x16 Gold Fingers + Top NVLink Gold Fingers
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6b83c, roughness: 0.22, metalness: 0.94 })
  const pcieGroup = new THREE.Group()
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.38, 0.14), pcbMat)
  tongue.position.set(0.6, -1.62, 0)
  pcieGroup.add(tongue)
  for (let i = 0; i < 24; i++) {
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.17), goldMat)
    pin.position.set(-1.95 + i * 0.22, -1.64, 0)
    pcieGroup.add(pin)
  }
  tagPart(pcieGroup, 'pcie')
  card.add(pcieGroup)

  const nvGroup = new THREE.Group()
  for (let b = 0; b < 2; b++) {
    const baseX = -1.55 + b * 2.3
    const nvTab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 0.15), pcbMat)
    nvTab.position.set(baseX, 2.92, 0)
    nvGroup.add(nvTab)
    for (let k = 0; k < 8; k++) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.18), goldMat)
      f.position.set(baseX - 0.6 + k * 0.17, 2.93, 0)
      nvGroup.add(f)
    }
  }
  tagPart(nvGroup, 'nvlink')
  card.add(nvGroup)

  // 4. VRM Inductors/Capacitors + Top-Right 16-Pin (12VHPWR) External Power Header
  const vrmGroup = new THREE.Group()
  const chokeMat = new THREE.MeshStandardMaterial({ color: 0x484d54, roughness: 0.42, metalness: 0.68 })
  const capMat = new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.24, metalness: 0.9 })
  const capGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.24, 16)
  capGeo.rotateX(Math.PI / 2)
  for (const sideX of [-3.35, 3.35]) {
    for (let r = 0; r < 6; r++) {
      const yPos = -0.75 + r * 0.56
      const choke = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.26), chokeMat)
      choke.position.set(sideX, yPos, 0.22)
      const cap = new THREE.Mesh(capGeo, capMat)
      cap.position.set(sideX + (sideX < 0 ? -0.52 : 0.52), yPos, 0.21)
      vrmGroup.add(choke, cap)
    }
  }
  // 16-Pin 12VHPWR Power Socket at Top-Right Edge
  const pwrHousing = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.48, 0.46),
    new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.5 })
  )
  pwrHousing.position.set(4.25, 2.68, 0.22)
  vrmGroup.add(pwrHousing)
  for (let px = 0; px < 6; px++) {
    const pPin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.22), goldMat)
    pPin.position.set(3.88 + px * 0.15, 2.74, 0.28)
    vrmGroup.add(pPin)
  }
  tagPart(vrmGroup, 'vrm_heatsink')
  card.add(vrmGroup)

  // 5. Central Package + Metal Frame + Silicon Interposer + Mirror GPU Core Die ('gpu_die')
  const substrate = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 3.1, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x224032, roughness: 0.55 })
  )
  substrate.position.set(0, 0.65, 0.13)
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xc2c8ce, roughness: 0.28, metalness: 0.88 })
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.18, 0.14), ringMat)
  topBar.position.set(0, 2.1, 0.19)
  const botBar = topBar.clone()
  botBar.position.set(0, -0.8, 0.19)
  const interposer = new THREE.Mesh(
    new THREE.BoxGeometry(3.05, 2.35, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x3b4550, roughness: 0.35, metalness: 0.62 })
  )
  interposer.position.set(0, 0.65, 0.2)
  card.add(substrate, topBar, botBar, interposer)

  const gpuDie = new THREE.Mesh(
    new THREE.BoxGeometry(1.58, 1.98, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x1d3b58, roughness: 0.1, metalness: 0.94 })
  )
  gpuDie.position.set(0, 0.65, 0.31)
  tagPart(gpuDie, 'gpu_die')
  card.add(gpuDie)

  // 6. Six Multi-Layer Stacked HBM3 Cubes ('vram')
  const hbmGroup = new THREE.Group()
  const hbmMat = new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.28, metalness: 0.58 })
  for (const hx of [-1.14, 1.14]) {
    for (const hy of [0.0, 0.65, 1.3]) {
      for (let l = 0; l < 4; l++) {
        const zOff = 0.25 + l * 0.05
        const slice = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.52, 0.035), hbmMat)
        slice.position.set(hx, hy, zOff)
        hbmGroup.add(slice)
        if (l < 3) {
          const bump = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.013), goldMat)
          bump.position.set(hx, hy, zOff + 0.024)
          hbmGroup.add(bump)
        }
      }
    }
  }
  tagPart(hbmGroup, 'vram')
  card.add(hbmGroup)

  // 7. Explodable Heatsink + Copper Coldplate/Pipes + Dual Axial Cooling Fans (isHeatsink = true!)
  const heatsinkGroup = new THREE.Group()
  const finMat = new THREE.MeshStandardMaterial({ color: 0xb6bec6, roughness: 0.32, metalness: 0.82, transparent: true, opacity: 0.92 })
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xc2753a, roughness: 0.26, metalness: 0.88, transparent: true, opacity: 0.95 })
  const shroudMat = new THREE.MeshStandardMaterial({ color: 0x282c32, roughness: 0.48, metalness: 0.52, transparent: true, opacity: 0.9 })

  const coldplate = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.1, 0.08), copperMat)
  coldplate.position.set(0, 0.65, 0.44)
  heatsinkGroup.add(coldplate)

  const pipeGeo = new THREE.CylinderGeometry(0.08, 0.08, 9.6, 14)
  pipeGeo.rotateZ(Math.PI / 2)
  for (const py of [0.05, 0.65, 1.25]) {
    const pipe = new THREE.Mesh(pipeGeo, copperMat)
    pipe.position.set(0, py, 0.52)
    heatsinkGroup.add(pipe)
  }
  for (let f = 0; f < 26; f++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 3.5, 0.52), finMat)
    fin.position.set(-4.65 + f * 0.372, 0.65, 0.66)
    heatsinkGroup.add(fin)
  }

  // Shroud Rails & Dual Axial Fans
  const railTop = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.28, 0.66), shroudMat)
  railTop.position.set(0, 2.5, 0.72)
  const railBot = railTop.clone()
  railBot.position.set(0, -1.2, 0.72)
  heatsinkGroup.add(railTop, railBot)

  const fanRotors: THREE_NS.Group[] = []
  for (const fx of [-2.45, 2.45]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.09, 12, 32), shroudMat)
    ring.position.set(fx, 0.65, 0.96)
    heatsinkGroup.add(ring)

    const rotor = new THREE.Group()
    rotor.position.set(fx, 0.65, 0.96)
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 18), shroudMat)
    hub.rotation.x = Math.PI / 2
    rotor.add(hub)
    for (let b = 0; b < 9; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.03), shroudMat)
      const ang = (b / 9) * Math.PI * 2
      blade.position.set(Math.cos(ang) * 0.82, Math.sin(ang) * 0.82, 0)
      blade.rotation.z = ang + 0.35
      blade.rotation.x = 0.32
      rotor.add(blade)
    }
    fanRotors.push(rotor)
    heatsinkGroup.add(rotor)
  }
  tagPart(heatsinkGroup, 'vrm_heatsink', { isHeatsink: true })
  card.add(heatsinkGroup)

  // 8. 3D Floating Callout Labels for Board & Heatsink
  const boardLabels = build3DLabelGroup(THREE, [
    { text: 'GPU 核心裸晶 (Die)', anchor: [0, 0.75, 0.4], pos: [0, 1.85, 0.95], partId: 'gpu_die', accent: '#1d4e6e' },
    { text: 'HBM3 显存堆栈 ×6', anchor: [-1.14, 0.65, 0.42], pos: [-2.1, 1.45, 0.95], partId: 'vram', accent: '#2d5a4c' },
    { text: 'PCIe ×16 金手指', anchor: [0.8, -1.64, 0.12], pos: [1.6, -2.35, 0.85], partId: 'pcie', accent: '#b8861b' },
    { text: 'NVLink 金手指', anchor: [-1.4, 2.95, 0.1], pos: [-2.0, 3.65, 0.4], partId: 'nvlink', accent: '#2d5a4c' },
    { text: 'VRM 供电阵列', anchor: [-3.4, 0.4, 0.32], pos: [-4.4, 0.4, 1.0], partId: 'vrm_heatsink', accent: '#6e5239' },
    { text: '16-Pin 外接供电口', anchor: [4.25, 2.72, 0.35], pos: [4.35, 3.55, 0.55], partId: 'vrm_heatsink', accent: '#6e5239' },
    { text: 'Host CPU + DDR5', anchor: [-4.4, -1.8, -0.65], pos: [-4.5, -2.55, 0.4], partId: 'host', accent: '#3d5a73' }
  ])
  const heatsinkLabel = build3DLabelGroup(THREE, [
    { text: '双风扇散热鳍片总成', anchor: [2.45, 2.05, 0.96], pos: [2.8, 2.85, 1.2], partId: 'vrm_heatsink', accent: '#5a626a' }
  ])
  card.add(boardLabels)
  heatsinkGroup.add(heatsinkLabel)
  root.add(card)

  const updateExplode = (amount: number) => {
    const t = Math.max(0, Math.min(1, amount))
    heatsinkGroup.position.set(0, t * 1.65, t * 2.9)
    const translucent = t > 0.2
    ;[finMat, copperMat, shroudMat].forEach((m, idx) => {
      m.opacity = (idx === 0 ? 0.92 : idx === 1 ? 0.95 : 0.9) - t * 0.72
      m.depthWrite = !translucent
    })
    heatsinkGroup.visible = t < 0.98
  }
  updateExplode(0.72)

  return {
    group: root,
    updateExplode,
    setLabelsVisible: (show: boolean) => {
      boardLabels.visible = show
      heatsinkLabel.visible = show
    },
    spinFans: (timeSec: number) => {
      fanRotors.forEach((r) => {
        r.rotation.z = -timeSec * 2.2
      })
    }
  }
}
