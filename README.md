# AI Infra 导论（交互式电子教材）

> **硬件架构、编译优化、推理服务与分布式系统。**  
> 一本面向初学者的 **第一性原理 + 三维硬件建模** AI Infrastructure 电子教材。

---

## 为什么写这本教材？

大多数初学者踏入 **AI Infra（人工智能系统与基础设施）** 时，容易陷入两种极端：
1. **碎片化工具说明书**：背诵几十个 `trtexec`、`vLLM`、`DeepSpeed` 的命令行参数，却不知道算力究竟卡在显存带宽、PCIe 总线还是 CPU 解释器发射上，工具一升级便无所适从；
2. **脱离物理直觉的纯理论罗列**：听说过 `Warp`、`Roofline`、`算子融合`、`PagedAttention`、`ZeRO-3`，却在脑海里拼不出芯片内部模块长什么样、数据在硅片上究竟走了哪条通路。

本教材采用 **“一条贯穿始终的真实工程主线 + 自底向上六层物理建模 + 交互式仿真沙盘”** 编写：
- **主线问题驱动**：开篇设定两个真实的工业交付困局（**端侧 `40ms → 2ms` 硬实时控制危机** 与 **云端 `70B` 大模型显存爆炸与高并发吞吐危机**），每一章都从上一章遗留的真实物理瓶颈抛出核心追问；
- **硬核交互建模**：内置 **7 座可交互硬件与系统仿真台**（GPU 硅片解剖与 Warp 零开销切换、Roofline 与浮点位宽溢出探测、DRAM 扇区合并访存与异步流、编译器四级 Pass 与乒乓显存池、KV Cache 账本与 PagedAttention、双机八卡 NVLink/RDMA 拓扑与 NCCL 原语、Nsight Systems 火焰图排障）；
- **二八分层边界**：严格区分 **20% 跨框架十年不变的物理与系统规律（必吃透）** 与 **80% 随用随查的生态 API（不死背）**。

---

## 全书章节目录（可直接点击阅读 Markdown，或启动交互式 Web 版）

| 章节 | 所属层级 | 核心解决的主线问题 | 内置交互建模沙盘 |
| :--- | :--- | :--- | :--- |
| **[序章](./docs/chapters/00-preface.md)** | 导论 | 为什么实验室跑通的 `model(x)` 难以直接上线？AI Infra 的核心标尺与学习方法是什么？ | 六层知识演进图 |
| **[第 1 章](./docs/chapters/01-gpu-architecture.md)** | **L1 硬件底座** | 标称 `65 TFLOPS` 的显卡为何跑出不到 `5%` 有效算力？真实显卡与芯片内部长什么样？ | `Three.js 3D 显卡与 SM 解剖台` + `Roofline/浮点溢出台` |
| **[第 2 章](./docs/chapters/02-cuda-heterogeneous.md)** | **L2 异构并行** | 线程如何算出显存像素偏移？`cudaStream_t` 队列如何让 DMA 与 SM 并行重叠？ | `Warp 32B 扇区合并访存台` + `锁页/异步流时间轴` |
| **[第 3 章](./docs/chapters/03-compiler-quantization.md)** | **L3 编译压缩** | 不啃论文如何提纯陌生模型？常量折叠、算子融合与低比特量化解决了什么问题？ | `编译器四级 Pass 与静态乒乓显存池演化台` |
| **[第 4 章](./docs/chapters/04-inference-serving.md)** | **L4 推理服务** | 端侧硬实时如何消除 `P99` 毛刺？云端高并发如何靠 `PagedAttention` 与连续批处理破局？ | `KV Cache 显存账本` + `连续批处理推演台` |
| **[第 5 章](./docs/chapters/05-distributed-systems.md)** | **L5 分布式集群** | 单卡装不下 `70B` 模型时，如何围绕 `NVLink` 与 `RDMA` 的带宽差异设计 `TP/PP/ZeRO`？ | `双机八卡物理拓扑台` + `16Φ 账本与 NCCL 原语台` |
| **[第 6 章](./docs/chapters/06-profiling-evaluation.md)** | **L6 剖析评测** | 如何通过 `nsys` 火焰图定位瓶颈？如何用双层回归证明加速后模型精度守恒？ | `Nsight Systems 火焰图诊断实验室` |
| **[终章](./docs/chapters/07-synthesis-handbook.md)** | **全局复盘** | 如何将 L1～L6 串成完整的排障决策树？附核心原理速查总表与跨层综合自测。 | `全书综合排障自测题库` |

---

## 本地启动交互式电子教材（推荐体验全部硬件模拟器）

环境要求：`Node.js >= 18`

```bash
# 1. 克隆仓库
git clone https://github.com/Futaba-ye/AI-infra-Guide.git
cd AI-infra-Guide

# 2. 安装依赖
npm install

# 3. 启动本地交互式教材开发服务器（支持热更新、全文检索、深浅色主题与全部硬件仿真台）
npm run docs:dev

# 4. 构建静态生产站点（产物位于 docs/.vitepress/dist）
npm run docs:build
```

仓库已内置 `.github/workflows/deploy.yml`，推送到 GitHub `main` 分支并在仓库 `Settings -> Pages -> Source` 选择 **GitHub Actions** 后，即可自动发布在线交互式电子书网站。
