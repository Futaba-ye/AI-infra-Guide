import type * as THREE_NS from 'three'
import type { FlowMode, ViewLevel } from './gpu3dSpecs'
import { build3DLabelGroup } from './gpu3dLabels'

function tagPart(obj: THREE_NS.Object3D, partId: string) {
  obj.traverse((c) => {
    c.userData.partId = partId
  })
}

export function buildGpuDieArchitecture(THREE: typeof THREE_NS) {
  const root = new THREE.Group()

  // Silicon Die Base Wafer
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(11.4, 0.24, 7.8),
    new THREE.MeshStandardMaterial({ color: 0x1f2833, roughness: 0.45, metalness: 0.65 })
  )
  base.position.set(0, -0.15, 0)
  root.add(base)

  // Top Back: GigaThread Engine Global Hardware Dispatcher
  const giga = new THREE.Mesh(
    new THREE.BoxGeometry(8.2, 0.55, 0.85),
    new THREE.MeshStandardMaterial({ color: 0xb87b2e, roughness: 0.32, metalness: 0.7 })
  )
  giga.position.set(0, 0.25, -3.2)
  tagPart(giga, 'gigathread')
  root.add(giga)

  // Front Edge: PCIe Gen5 Interface & DMA Copy Engine
  const pcieDma = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 0.42, 0.65),
    new THREE.MeshStandardMaterial({ color: 0xd4a438, roughness: 0.3, metalness: 0.85 })
  )
  pcieDma.position.set(-1.6, 0.18, 3.35)
  tagPart(pcieDma, 'pcie')
  root.add(pcieDma)

  // Front Right: NVLink High-Speed Serializer Links
  const nvIo = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.42, 0.65),
    new THREE.MeshStandardMaterial({ color: 0x3b7a62, roughness: 0.35, metalness: 0.75 })
  )
  nvIo.position.set(2.8, 0.18, 3.35)
  tagPart(nvIo, 'nvlink')
  root.add(nvIo)

  // Left & Right Perimeter: 6 Multi-Layer HBM3 Memory Stacks + Memory Controllers
  const hbmGroup = new THREE.Group()
  const hbmMat = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.3, metalness: 0.6 })
  const goldBump = new THREE.MeshStandardMaterial({ color: 0xd4a438, roughness: 0.3, metalness: 0.9 })
  for (const sx of [-5.0, 5.0]) {
    for (const sz of [-1.9, 0, 1.9]) {
      for (let l = 0; l < 4; l++) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 1.35), hbmMat)
        slab.position.set(sx, 0.08 + l * 0.2, sz)
        hbmGroup.add(slab)
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.03, 1.37), goldBump)
        seam.position.set(sx, 0.17 + l * 0.2, sz)
        hbmGroup.add(seam)
      }
    }
  }
  tagPart(hbmGroup, 'vram')
  root.add(hbmGroup)

  // Center Spine: Twin Raised L2 Cache High-Speed SRAM Corridors
  const l2Group = new THREE.Group()
  const l2Mat = new THREE.MeshStandardMaterial({ color: 0x2f6878, roughness: 0.28, metalness: 0.72 })
  for (const lz of [-0.32, 0.32]) {
    const bank = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.58, 0.46), l2Mat)
    bank.position.set(0, 0.26, lz)
    l2Group.add(bank)
  }
  tagPart(l2Group, 'l2')
  root.add(l2Group)

  // North & South Arrays: 24 Sculpted 3D Physical SM Workshop Blocks (6 cols x 4 rows)
  const smArray = new THREE.Group()
  const smBodyMat = new THREE.MeshStandardMaterial({ color: 0x2f5d50, roughness: 0.4, metalness: 0.5 })
  const tcCapMat = new THREE.MeshStandardMaterial({ color: 0xd49b35, roughness: 0.28, metalness: 0.85 })
  const zRows = [-2.25, -1.32, 1.32, 2.25]
  for (const rz of zRows) {
    for (let c = 0; c < 6; c++) {
      const cx = -3.5 + c * 1.4
      const smTile = new THREE.Group()
      const podium = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.38, 0.74), smBodyMat)
      podium.position.set(cx, 0.16, rz)
      smTile.add(podium)

      const tcJewel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.32), tcCapMat)
      tcJewel.position.set(cx + 0.24, 0.4, rz)
      smTile.add(tcJewel)
      smArray.add(smTile)
    }
  }
  tagPart(smArray, 'sm_subcore')
  root.add(smArray)

  const labels = build3DLabelGroup(THREE, [
    { text: 'GigaThread 全局调度器', anchor: [0, 0.55, -3.2], pos: [0, 1.55, -3.2], partId: 'gigathread', accent: '#b87b2e' },
    { text: '中央 L2 Cache 总线走廊', anchor: [0, 0.58, 0], pos: [0.4, 1.62, 0], partId: 'l2', accent: '#2f6878' },
    { text: '物理 SM 阵列 (×24)', anchor: [-2.1, 0.48, -1.32], pos: [-2.3, 1.38, -1.55], partId: 'sm_subcore', accent: '#2f5d50' },
    { text: 'HBM3 显存颗粒与控制器', anchor: [-5.0, 0.88, 0], pos: [-5.1, 1.85, 0], partId: 'vram', accent: '#3d4856' },
    { text: 'PCIe DMA 引擎', anchor: [-1.6, 0.42, 3.35], pos: [-2.1, 1.32, 3.55], partId: 'pcie', accent: '#b8861b' },
    { text: 'NVLink IO', anchor: [2.8, 0.42, 3.35], pos: [3.0, 1.32, 3.55], partId: 'nvlink', accent: '#3b7a62' }
  ])
  root.add(labels)

  return { group: root, setLabelsVisible: (show: boolean) => { labels.visible = show } }
}

export function buildSingleSmArchitecture(THREE: typeof THREE_NS) {
  const root = new THREE.Group()

  // SM Silicon Floor Plate
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(10.6, 0.24, 8.4),
    new THREE.MeshStandardMaterial({ color: 0x212930, roughness: 0.5, metalness: 0.55 })
  )
  floor.position.set(0, -0.14, 0)
  root.add(floor)

  const schedMat = new THREE.MeshStandardMaterial({ color: 0xc87d28, roughness: 0.35, metalness: 0.65 })
  const regMat = new THREE.MeshStandardMaterial({ color: 0x2b5b84, roughness: 0.3, metalness: 0.72 })
  const cudaMat = new THREE.MeshStandardMaterial({ color: 0x2e7d5b, roughness: 0.35, metalness: 0.55 })
  const tensorMat = new THREE.MeshStandardMaterial({ color: 0xdfa635, roughness: 0.22, metalness: 0.9 })
  const padMat = new THREE.MeshStandardMaterial({ color: 0x2d3742, roughness: 0.55 })

  // 4 Independent Sub-core Quadrants (2x2 layout)
  const offsets = [
    [-2.5, -1.95],
    [2.5, -1.95],
    [-2.5, 1.15],
    [2.5, 1.15]
  ]

  offsets.forEach(([ox, oz]) => {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.14, 2.75), padMat)
    pad.position.set(ox, 0.05, oz)
    root.add(pad)

    // 1. Warp Scheduler Desk + Static 64KB Register File Towers (partId: 'sm_subcore')
    const subGroup = new THREE.Group()
    const sched = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.36, 0.42), schedMat)
    sched.position.set(ox, 0.28, oz - 1.02)
    subGroup.add(sched)

    // 3x2 Tall Blue Register File Banks
    for (let rx = 0; rx < 3; rx++) {
      for (let rz = 0; rz < 2; rz++) {
        const regTower = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.92, 0.55), regMat)
        regTower.position.set(ox - 1.75 + rx * 0.52, 0.56, oz - 0.25 + rz * 0.72)
        subGroup.add(regTower)
      }
    }
    tagPart(subGroup, 'sm_subcore')
    root.add(subGroup)

    // 2. Green CUDA Cores Pillar Array + Golden Tensor Core 3D Matrix Cubes (partId: 'compute_cores')
    const compGroup = new THREE.Group()
    for (let cx = 0; cx < 3; cx++) {
      for (let cz = 0; cz < 3; cz++) {
        const alu = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.65, 12), cudaMat)
        alu.position.set(ox - 0.15 + cx * 0.38, 0.44, oz - 0.35 + cz * 0.52)
        compGroup.add(alu)
      }
    }
    for (let tz = 0; tz < 2; tz++) {
      const tcCube = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 0.76), tensorMat)
      tcCube.position.set(ox + 1.48, 0.48, oz - 0.25 + tz * 0.92)
      compGroup.add(tcCube)
    }
    tagPart(compGroup, 'compute_cores')
    root.add(compGroup)
  })

  // Shared Bottom Corridor: 128~256KB Shared Memory / L1 Data Cache SRAM (shared across all 4 Sub-cores)
  const smem = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 0.56, 1.05),
    new THREE.MeshStandardMaterial({ color: 0x36757d, roughness: 0.3, metalness: 0.7 })
  )
  smem.position.set(0, 0.28, 3.35)
  tagPart(smem, 'smem')
  root.add(smem)

  // Rear Uplink Bus to Chip-wide L2 Cache
  const l2Port = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 0.44, 0.6),
    new THREE.MeshStandardMaterial({ color: 0x4b6375, roughness: 0.35, metalness: 0.75 })
  )
  l2Port.position.set(0, 0.22, -3.75)
  tagPart(l2Port, 'l2')
  root.add(l2Port)

  const labels = build3DLabelGroup(THREE, [
    { text: 'Warp 调度器', anchor: [-2.5, 0.48, -2.97], pos: [-2.8, 1.45, -3.05], partId: 'sm_subcore', accent: '#c87d28' },
    { text: '64KB 静态寄存器堆', anchor: [-3.73, 1.05, -1.9], pos: [-4.25, 1.92, -1.85], partId: 'sm_subcore', accent: '#2b5b84' },
    { text: 'CUDA Cores (标量柱阵)', anchor: [-2.1, 0.78, -1.8], pos: [-1.65, 1.72, -1.55], partId: 'compute_cores', accent: '#2e7d5b' },
    { text: 'Tensor Cores (矩阵核心)', anchor: [3.98, 0.86, -1.3], pos: [4.2, 1.85, -1.2], partId: 'compute_cores', accent: '#c99322' },
    { text: 'Shared Memory / L1 底座', anchor: [0, 0.58, 3.35], pos: [0, 1.5, 3.55], partId: 'smem', accent: '#36757d' },
    { text: 'L2 上行总线', anchor: [2.2, 0.46, -3.75], pos: [2.4, 1.38, -3.85], partId: 'l2', accent: '#4b6375' }
  ])
  root.add(labels)

  return { group: root, setLabelsVisible: (show: boolean) => { labels.visible = show } }
}

export function createDataflowController(THREE: typeof THREE_NS) {
  const count = 84
  const positions = new Float32Array(count * 3)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))

  const mat = new THREE.PointsMaterial({
    color: 0xf5b041,
    size: 0.22,
    transparent: true,
    opacity: 0.92
  })
  const points = new THREE.Points(geo, mat)

  const tick = (timeSec: number, level: ViewLevel, mode: FlowMode) => {
    const arr = geo.attributes.position.array as Float32Array
    mat.color.setHex(mode === 'pcie' ? 0xe59838 : mode === 'hbm' ? 0x3caea3 : 0xf4c430)

    for (let i = 0; i < count; i++) {
      const lane = i % 6
      const p = ((timeSec * (mode === 'fusion' ? 1.5 : 0.75)) + i / count) % 1

      if (level === 'board') {
        if (mode === 'pcie') {
          // Host Motherboard -> Bottom PCIe Gold Fingers -> Central HBM Stacks
          const x = p < 0.45 ? -4.5 + (p / 0.45) * 5.1 : 0.6 + ((p - 0.45) / 0.55) * (lane % 2 === 0 ? -1.7 : 0.5)
          const y = p < 0.45 ? -1.85 : -1.7 + ((p - 0.45) / 0.55) * (2.35 + (lane % 3) * 0.4)
          arr[i * 3] = x
          arr[i * 3 + 1] = y
          arr[i * 3 + 2] = 0.42
        } else if (mode === 'hbm') {
          // 6 HBM Stacks -> Central Mirror GPU Die (thick wide parallel torrent)
          const side = lane < 3 ? -1.15 : 1.15
          const hy = (lane % 3) * 0.65
          arr[i * 3] = side * (1 - p)
          arr[i * 3 + 1] = hy + (0.65 - hy) * p
          arr[i * 3 + 2] = 0.48
        } else {
          // Tight on-die fusion swirl inside central GPU Die
          const ang = p * Math.PI * 2 + lane
          arr[i * 3] = Math.cos(ang) * 0.52
          arr[i * 3 + 1] = 0.65 + Math.sin(ang) * 0.65
          arr[i * 3 + 2] = 0.46
        }
      } else if (level === 'die') {
        if (mode === 'pcie') {
          arr[i * 3] = -1.6 + (p - 0.5) * 6.5
          arr[i * 3 + 1] = 0.58
          arr[i * 3 + 2] = 3.35 - p * 3.35
        } else if (mode === 'hbm') {
          // HBM Left/Right -> L2 Spine -> 24 SMs
          const fromLeft = lane % 2 === 0 ? -4.9 : 4.9
          arr[i * 3] = p < 0.5 ? fromLeft * (1 - p * 1.6) : (lane - 2.5) * 1.35
          arr[i * 3 + 1] = 0.62
          arr[i * 3 + 2] = p < 0.5 ? ((lane % 3) - 1) * 1.8 * (1 - p * 2) : (p - 0.5) * 4.4 * (lane % 2 === 0 ? 1 : -1)
        } else {
          // Local on-SM register loop across SM array
          const cx = -3.5 + lane * 1.4
          const cz = i % 2 === 0 ? -1.8 : 1.8
          arr[i * 3] = cx + Math.cos(p * Math.PI * 2) * 0.38
          arr[i * 3 + 1] = 0.55
          arr[i * 3 + 2] = cz + Math.sin(p * Math.PI * 2) * 0.25
        }
      } else {
        // Level 3: Single SM 3D Workshop
        const qx = lane % 2 === 0 ? -2.5 : 2.5
        const qz = lane < 3 ? -1.95 : 1.15
        if (mode === 'fusion') {
          // Tight Register (-1.3) <-> CUDA/Tensor Core (+1.1) loop inside Sub-core!
          const swing = Math.sin(p * Math.PI * 2)
          arr[i * 3] = qx + swing * 1.45
          arr[i * 3 + 1] = 0.98
          arr[i * 3 + 2] = qz + Math.cos(p * Math.PI * 2) * 0.35
        } else {
          // L2 Rear Port / Shared Memory Front Base <-> 4 Sub-cores
          const startZ = mode === 'hbm' ? -3.7 : 3.35
          arr[i * 3] = qx + ((i % 5) - 2) * 0.45
          arr[i * 3 + 1] = 0.88
          arr[i * 3 + 2] = startZ + (qz - startZ) * p
        }
      }
    }
    geo.attributes.position.needsUpdate = true
  }

  return { points, tick }
}
