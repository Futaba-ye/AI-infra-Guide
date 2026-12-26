export type ViewLevel = 'board' | 'die' | 'sm'
export type FlowMode = 'pcie' | 'hbm' | 'fusion'

export interface HardwarePartSpec {
  id: string
  name: string
  badge: string
  appearance: string
  bandwidth: string
  latency: string
  capacity: string
  role: string
  logicalMapping: string
  pitfall: string
}

export const HARDWARE_SPECS: Record<string, HardwarePartSpec> = {
  host: {
    id: 'host',
    name: 'Host 主机侧 (CPU + 系统 DDR 主内存)',
    badge: '主机控制端',
    appearance: '位于主板侧，经底部 PCIe 插槽与显卡相连',
    bandwidth: 'DDR5 ~ 80–120 GB/s',
    latency: '~ 80–100 ns',
    capacity: '32 GB – 1 TB',
    role: '运行操作系统与 C++/Python 宿主进程，采集相机/网络输入，并向 GPU 命令队列投递核函数描述工单。',
    logicalMapping: '宿主线程；存放可分页内存 (Pageable) 或锁页内存 (Pinned Memory)。',
    pitfall: 'CPU 发射核函数时绝不会把图像切成碎片发给各个 SM；数据先整块经 PCIe 拷入显存，CPU 仅投递几十字节指针与网格尺寸工单。'
  },
  pcie: {
    id: 'pcie',
    name: 'PCIe ×16 金手指与 DMA 搬运控制器',
    badge: '异构传输通道',
    appearance: 'PCB 底缘一排金黄色导电触片，插入主板插槽；芯片侧配独立 DMA 引擎',
    bandwidth: 'Gen4 ~ 32 GB/s | Gen5 ~ 64 GB/s (单向)',
    latency: '~ 2–8 μs 启动开销',
    capacity: '物理总线（无存储容量）',
    role: '连接主机内存与显卡全局显存的外部桥梁。由独立 DMA 硬件搬运工负责 H2D/D2H 拷贝，无需消耗 SM 算力。',
    logicalMapping: 'cudaMemcpy / cudaMemcpyAsync（需配合锁页内存与多 Stream 解锁重叠）。',
    pitfall: 'PCIe 带宽仅为显存内部带宽的 1/10～1/50；推理循环中严禁频繁调用 .cpu() 把中间张量拉回主机。'
  },
  nvlink: {
    id: 'nvlink',
    name: 'NVLink 高速互联金手指 / 接口',
    badge: '多卡超高速直连',
    appearance: '位于高端计算卡顶缘或尾端的高密度金手指/背板接口',
    bandwidth: 'A100: 600 GB/s | H100: 900 GB/s (双向)',
    latency: '亚微秒级显存直通',
    capacity: '机内多卡全互联通道',
    role: '绕过狭窄的 PCIe 树，通过底板 NVSwitch 让单机内 8 张 GPU 直接以近十倍于跨机网卡的带宽互访显存。',
    logicalMapping: 'NCCL 机内张量并行 (TP) 高频 AllReduce 专用高速路。',
    pitfall: '张量并行 (TP) 每层需两次强阻塞同步，必须锁在机内 NVLink 范围内，跨机走普通网线会导致算力暴跌。'
  },
  vrm_heatsink: {
    id: 'vrm_heatsink',
    name: 'VRM 多相供电阵列、16-Pin 供电口与双风扇散热总成',
    badge: '供电与热力学底座',
    appearance: 'PCB 两侧电感方块与固态电容柱、右上缘 16-Pin 外接供电口，上方覆盖带双轴流风扇的穿铜管铝鳍片散热器',
    bandwidth: '供电功率 70W (T4) ~ 700W (H100)',
    latency: '热响应毫秒～秒级',
    capacity: '决定持续满载核心频率稳定性',
    role: '将 12V 输入降压为数百安培低压大电流输送给核心，并通过铜底热管、铝鳍片与双风扇迅速排走热量。',
    logicalMapping: 'GPU 测速必须先做 50 次 Warmup 预热的核心硬件原因：消除冷启动节能低频，爬升并稳定在满血加速频率。',
    pitfall: '未做 Warmup 直接测首帧耗时，或机箱散热不良撞温度墙降频，会导致延迟测量结果严重失真。'
  },
  gpu_die: {
    id: 'gpu_die',
    name: 'GPU 核心裸晶 (Silicon Die · 芯片本体)',
    badge: '算力硅片心脏',
    appearance: '焊在显卡正中央硅中介层上的镜面暗蓝色硅晶片（集成百亿级晶体管），四周环绕 6 颗 HBM3 显存堆栈',
    bandwidth: '片内 L2 达数 TB/s | 寄存器达 >80 TB/s',
    latency: '片内运算 1~4 时钟周期',
    capacity: '内含数十至上百个物理 SM 流多处理器车间、统一 L2 Cache 与全局调度器',
    role: '整张显卡真正的计算大脑。外部数据经 PCIe 落入周边 HBM3 显存后，全部在此硅片内部的 SM 阵列中完成张量并行运算。',
    logicalMapping: '点击下方“深入查看该 GPU Die 内部微架构”即可放大进入硅片内部，查看 GigaThread、L2 与 24 座 SM 车间阵列！',
    pitfall: '裸晶面积受光刻掩模极限（约 800+ mm²）限制，塞不下大容量存储，因此大容量显存只能放在片外颗粒中，由此诞生了“内存墙”。'
  },
  vram: {
    id: 'vram',
    name: 'HBM 高带宽显存颗粒堆栈 (Global Memory)',
    badge: '片外大容量显存',
    appearance: '紧贴在中央 GPU 裸晶左右两侧硅中介层上的 6 颗多层垂直堆叠立体黑色颗粒',
    bandwidth: 'T4(GDDR6): 320 GB/s | A100: 2039 GB/s | H100: 3350 GB/s',
    latency: '~ 300 – 500 个时钟周期',
    capacity: '16 GB – 80 / 141 GB',
    role: '存放模型权重、KV Cache 及未融合算子落盘的中间特征图。最小物理突发传输粒度为 32 Bytes 扇区。',
    logicalMapping: 'cudaMalloc 设备指针；所有 SM 共访的全局显存空间。',
    pitfall: '算一次乘加仅需 1~4 周期，读一次显存却要等 400 周期（内存墙）。相邻线程必须连续对齐才能合并扇区事务。'
  },
  gigathread: {
    id: 'gigathread',
    name: 'GigaThread Engine (全芯片硬件 Block 调度器)',
    badge: '硅片全局派单机',
    appearance: '横跨 GPU Die 顶部的全局硬件控制逻辑带',
    bandwidth: '全芯片 SM 状态实时广播',
    latency: '纳秒级硬件派发',
    capacity: '管理整个 Grid 的待执行 Block 队列',
    role: '接收命令队列中的核函数工单，根据各物理 SM 剩余的寄存器与 Shared Memory 槽位动态派发 Thread Block。',
    logicalMapping: '将软件逻辑 Grid 映射到全卡几十～上百个物理 SM 上。',
    pitfall: '不同 Block 派发到哪个 SM、谁先谁后完全由硬件动态决定，核函数内绝不可假设 Block 间有固定执行顺序。'
  },
  l2: {
    id: 'l2',
    name: '全芯片统一 L2 Cache 高速缓存走廊',
    badge: '跨 SM 数据枢纽',
    appearance: '横贯 GPU Die 正中央的两条高密度片上 SRAM 存储走廊，上下连接全部 SM 阵列',
    bandwidth: '~ 4,000 – 12,000 GB/s',
    latency: '~ 150 – 200 个时钟周期',
    capacity: 'T4: 4 MB | L4: 48 MB | A100: 40 MB | H100: 50 MB',
    role: '缓冲所有 SM 对外部 HBM 显存的读写请求，吸收热点权重重复读取与跨 SM 原子归约流量。',
    logicalMapping: '硬件自动透明缓存（128B 缓存行 / 32B 扇区）。',
    pitfall: '当工作集（如中等模型权重或分块矩阵）能塞进 40~50MB L2 时，实测有效带宽会远超外部显存纸面带宽。'
  },
  sm_subcore: {
    id: 'sm_subcore',
    name: 'SM 子核车间 (Sub-core)：Warp 调度台 + 64KB 寄存器堆',
    badge: '零开销切换核心',
    appearance: '单个 SM 内四分天下之一：前端琥珀色调度台 + 深蓝色高耸静态寄存器矩阵柜',
    bandwidth: '寄存器带宽 > 80,000 GB/s (全芯片最快)',
    latency: '1 个时钟周期',
    capacity: '每子核 64 KB 寄存器，单 SM 4 子核合计固定 256 KB',
    role: '每个子核拥有独立 Warp Scheduler，每周期挑一个数据就绪的驻留 Warp 发射指令；各 Warp 独占静态划分的寄存器槽位。',
    logicalMapping: 'Warp (32 线程锁步执行单位) 绑定在某个子核上；核函数内的局部变量 `float r` 直接住在寄存器里。',
    pitfall: '因为各驻留 Warp 寄存器物理隔离无需压栈保存，当某 Warp 等显存时，调度器下个周期即可 0 开销切给其他就绪 Warp！'
  },
  compute_cores: {
    id: 'compute_cores',
    name: '计算阵列：翠绿 CUDA Cores (标量) vs 鎏金 Tensor Cores (矩阵)',
    badge: '算力执行引擎',
    appearance: '子核内整齐排列的绿色细密标量柱阵，以及一旁体积硕大的金色立体矩阵核心块',
    bandwidth: 'T4: FP32 8.1 TFLOPS vs FP16 Tensor Core 65 TFLOPS',
    latency: '1 – 4 个时钟周期流水线',
    capacity: '决定 Roofline 平屋顶的峰值算力高度',
    role: 'CUDA Core 每周期每通道算 1 次普通标量乘加；Tensor Core 是一块专用矩阵电路，1 条指令直接完成整块小矩阵混合精度乘加！',
    logicalMapping: '逐元素归一化/激活跑在 CUDA Core；FP16/BF16/INT8 的 Conv 与 MatMul 跑在 Tensor Core。',
    pitfall: '若保持默认 FP32 推理，算力强 8~16 倍的金色 Tensor Core 将全程闲置！'
  },
  smem: {
    id: 'smem',
    name: 'Shared Memory / L1 Data Cache (片上可编程共享底座)',
    badge: '车间协作高速 SRAM',
    appearance: '横跨在单个 SM 全部 4 个子核前底部的宽阔青铜色高速存储基座',
    bandwidth: '~ 15,000 – 30,000 GB/s',
    latency: '~ 20 – 30 个时钟周期',
    capacity: '单 SM 64 KB (T4) / 128 KB (L4) / 192 KB (A100) / 256 KB (H100)',
    role: '与 L1 共用物理 SRAM，但由程序员用 `__shared__` 手工掌控：同 Block 的多个 Warp 把显存块合并搬入此处协同复用或转置。',
    logicalMapping: '`__shared__ float tile[32][33]` + `__syncthreads()`（严格限于单 SM 单 Block 内部可见）。',
    pitfall: '单 Block 申请过多 Shared Memory 会限制单个 SM 可同时驻留的 Block 数量，导致活跃 Warp 不足、无法隐藏显存延迟。'
  }
}

export function simulateWarpLatencyHiding(residentWarps: number) {
  const totalSlots = 16
  const memLatencySlots = 6
  const phases = Array.from({ length: residentWarps }, () => ({ pc: 0, wait: 0 }))
  const grid: string[][] = Array.from({ length: residentWarps }, () => Array(totalSlots).fill('ready'))
  const aluOwner: (number | null)[] = Array(totalSlots).fill(null)

  for (let t = 0; t < totalSlots; t++) {
    let issued: number | null = null
    for (let w = 0; w < residentWarps; w++) {
      if (phases[w].wait === 0) {
        issued = w
        break
      }
    }
    for (let w = 0; w < residentWarps; w++) {
      if (phases[w].wait > 0) {
        grid[w][t] = 'mem_wait'
        phases[w].wait--
      } else if (w === issued) {
        aluOwner[t] = w
        if (phases[w].pc === 1) {
          grid[w][t] = 'issue_load'
          phases[w].wait = memLatencySlots
          phases[w].pc = 2
        } else {
          grid[w][t] = 'compute'
          phases[w].pc = (phases[w].pc + 1) % 5
        }
      } else {
        grid[w][t] = 'ready'
      }
    }
  }
  const util = Math.round((aluOwner.filter((x) => x !== null).length / totalSlots) * 100)
  return { grid, aluOwner, utilization: util }
}
