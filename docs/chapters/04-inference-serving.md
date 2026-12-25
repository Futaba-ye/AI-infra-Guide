<script setup lang="ts">
const quizItems = [
  {
    question: '在面向机器人或自动驾驶的 C++ 实时推理引擎中，为什么要把所有 `cudaMalloc`、`cudaMallocHost` 和 `std::vector` 扩容严格限制在构造函数（初始化冷路径）中，严禁在每帧调用的 `infer()` 热路径中出现任何动态内存分配？',
    options: [
      {
        label: 'A',
        text: '因为 C++ 的 `infer()` 函数语法上不支持调用 `cudaMalloc`。',
        isCorrect: false,
        explanation: '语法上完全支持，但这是实时系统工程上的大忌。'
      },
      {
        label: 'B',
        text: '因为 `cudaMalloc` 会触发 GPU 驱动内核态锁与整卡隐式同步，主机堆分配也可能触发锁竞争或缺页中断，导致原本 2 ms 的推理突然爆出几十毫秒的 P99 尾延迟毛刺；冷路径一次性预分配并在热路径固定地址复用，才能保证微秒级确定性延迟。',
        isCorrect: true,
        explanation: '满分回答！硬实时系统最怕的不是平均慢 0.2 ms，而是不可预测的延迟尖峰（Jitter）。冷热路径分离 + 零动态内存分配 + RAII 自动托管生命周期，是工业级 C++ 推理引擎的立身之本。'
      },
      {
        label: 'C',
        text: '因为预分配显存可以让模型的参数量变少。',
        isCorrect: false,
        explanation: '预分配不改变模型参数量，它消除的是运行期内存分配器开销、碎片化与全局同步停顿。'
      }
    ]
  },
  {
    question: '大语言模型自回归推理分为 Prefill（首字并行处理提示词）和 Decode（逐个生成后续 Token）两个阶段。下列关于这两个阶段硬件瓶颈与关键指标的描述，哪一项是完全准确的？',
    options: [
      {
        label: 'A',
        text: 'Prefill 阶段一次并行处理上千个输入 Token（矩阵乘矩阵 GEMM），属于算力受限（Compute-Bound），决定了首字延迟 TTFT；Decode 阶段每步只拿最新 1 个 Token 去乘全网权重并读取历史 KV Cache（小 Batch 下矩阵乘向量 GEMV），属于极度访存受限（Memory-Bound），决定了吐字间隔 TPOT。',
        isCorrect: true,
        explanation: '完全正确！这也正是为什么现代顶级推理集群会做“PD 分离（Prefill-Decode Disaggregation）”——用算力强的卡专门跑 Prefill，用显存容量大、带宽高的卡专门攒大 Batch 跑 Decode，互不抢占干扰！'
      },
      {
        label: 'B',
        text: 'Prefill 和 Decode 都是算力受限，只要提高 Tensor Core TFLOPS 就能同比例加速单用户吐字速度。',
        isCorrect: false,
        explanation: '单用户（Batch=1）Decode 每吐 1 个字都要把几十 GB 权重完整读一遍却只做极少乘法，算力利用率往往不足 1%，完全卡死在显存带宽上。'
      },
      {
        label: 'C',
        text: 'KV Cache 之所以能让 Decode 变快，是因为它把模型的静态权重压缩得更小了。',
        isCorrect: false,
        explanation: 'KV Cache 完全没有压缩模型权重！它缓存的是历史已处理 Token 在每一层算出来的 Key 和 Value 特征向量，避免每生成一个新词时把前面几千个旧词重新算一遍（以空间换时间，把单步计算复杂度从 O(S²) 降为 O(S)）。'
      }
    ]
  },
  {
    question: 'vLLM 提出的 `PagedAttention` 为什么能让大模型服务在相同 80GB 显卡上支持的并发请求数（吞吐量）直接提升 2～4 倍？',
    options: [
      {
        label: 'A',
        text: '因为它在生成前能用算命算法精准预测每个用户到底会聊多少个字。',
        isCorrect: false,
        explanation: '没有任何系统能提前预知模型会在第几个 Token 输出结束符 EOS——这恰恰是传统静态连续预留显存不得不按最大长度（如 8192）提前占坑、导致 60% 以上显存被闲置浪费的根源。'
      },
      {
        label: 'B',
        text: '它借鉴操作系统虚拟内存分页（Paging）机制，把每个请求的逻辑 KV Cache 切成固定大小的小块（如每页 16 个 Token），通过块表（Block Table）按需动态映射到物理显存中无需连续的空闲页框上——生成多少分多少，几乎彻底消灭了显存内外部碎片，省下的几十 GB 显存可多塞进数倍并发 Batch！',
        isCorrect: true,
        explanation: '一针见血！显存碎片清零 → 可容纳并发 Batch Size 翻 3 倍 → Decode 阶段算每个权重字节能同时服务 3 倍的请求（计算强度翻 3 倍）→ 总吞吐量成倍飙升！而且多请求共享相同系统提示词时还能像 OS 共享内存页一样直接复用物理 KV 页（Prefix Caching）。'
      },
      {
        label: 'C',
        text: '因为它把所有 KV Cache 全都存进了慢速机械硬盘里。',
        isCorrect: false,
        explanation: '活跃请求的物理 KV 页框仍然驻留在高速 GPU HBM 显存中（仅在显存彻底满载抢占时才可能换出至 CPU 主内存），核心收益来自消除 HBM 内部的预留碎片浪费。'
      }
    ]
  }
]
</script>

# 第 4 章（L4 推理与服务化）：从单车硬实时到万人高并发——C++ 确定性引擎与 LLM Serving 底座

<div class="mainline-quest">
  <span class="quest-badge">第 4 章主线追问</span>
  <p><strong>“经过前三章的努力，我们已经懂了 GPU 硬件、CUDA 异步流和编译器量化。但当真正要把推理系统交付上线时，我们同时迎来了主线任务中截然相反的两场终极实战：</strong><br/>
  <strong>1. 【主线困局一 · 端侧硬实时】在双臂机器人与智能车上，哪怕平均推理只要 <code>2 ms</code>，只要运行 1 小时发生一次显存泄漏或一次 <code>30 ms</code> 的内存分配卡顿，就会酿成硬件事故——一套工业级 C++17 确定性推理引擎究竟长什么样？</strong><br/>
  <strong>2. 【主线困局二 · 云端大模型高并发】在云端部署一张 <code>8B</code> 大模型（FP16 权重仅占 <code>16 GB</code>），插在足足 <code>80 GB</code> 显存的 A100 上，为什么刚进来 30 个长对话用户就报 <code>OOM</code> 崩溃？为什么先聊完的短问题用户要陪着长文章用户干等？现代大模型推理底座（如 vLLM / SGLang / TensorRT-LLM）靠什么核心机制破局？”</strong></p>
</div>

这一章我们将并排拆解现代 AI 推理工程的**双子星架构**：**端侧硬实时确定性引擎（Latency-Critical Runtime）** 与 **云端大模型高吞吐服务底座（Throughput & SLO Serving Engine）**。你会惊喜地发现，它们虽然表象一端一云，底层却全都在围绕“显存生命周期管理”与“消除硬件气泡”做文章。

---

## 4.1 轨道 A：端侧硬实时 C++17 确定性推理引擎设计

在具身智能机器人（`50Hz ~ 500Hz` 控制环）与自动驾驶车载计算平台（如 NVIDIA Orin）上，并发数永远是 `Batch = 1`，我们的唯一敌人是 **延迟均值与 P99 尾延迟抖动（Jitter）**。

从实验室 Python 脚本跨入工业级 C++17 推理引擎，靠的是以下**三大架构铁律**：

### 1. 冷热路径严格物理隔离（热路径 0 动态内存分配）
新手写 C++ 推理函数时，习惯在每帧调用的 `infer(image)` 里写 `cudaMalloc` 申请输入输出显存、用完再 `cudaFree`，或者频繁创建临时的 `cv::Mat` / `std::vector`。
**这在实时系统中是绝对禁区！** 因为 `cudaMalloc` 不仅耗时数百微秒，更会在 GPU 驱动层触发**整卡隐式全局同步锁**，瞬间打断所有正在异步飞奔的流水线！

正确的工业引擎必须将生命周期一刀切为 **冷路径（初始化一次）** 与 **热路径（每秒高频循环上百次）**：

```text
【冷路径 Constructor / Init() —— 系统启动时只执行 1 次，允许耗时几百毫秒】
 1. 读取反序列化 `.engine` 文件 → 创建 `ICudaEngine` 与 `IExecutionContext`
 2. 创建专属异步流 `cudaStream_t`
 3. 一次性预分配所有缓冲区：主机锁页内存 `h_pinned_img` + 设备显存 `d_raw_img, d_norm_img, d_state, d_action`
 4. 将固定显存地址提前绑定到 TensorRT 上下文张量槽位 (`setTensorAddress`)

══════════════════════════════ 严 格 分 界 线 ══════════════════════════════

【热路径 InferStep() —— 每帧实时闭环调用，0 次 malloc / 0 次 cudaMalloc！】
 1. 将新相机帧拷入预分配锁页缓冲 → `cudaMemcpyAsync(..., stream)` 推上 GPU
 2. 同一 `stream` 发射手写融合预处理 Kernel (`d_raw_img → d_norm_img`)
 3. 同一 `stream` 调用 `context->enqueueV3(stream)` 触发融合引擎推理
 4. 同一 `stream` 异步拷回极小的动作输出 (`100×14 float32 ≈ 5.6 KB`) → `cudaStreamSynchronize(stream)`
```

### 2. 现代 C++17 `RAII` 托管异构资源：从根源杜绝显存泄漏
C 语言风格的 `cudaMalloc` 和旧版 TensorRT 对象返回的全是裸指针（Raw Pointers）。如果初始化中途某个文件读取失败抛出异常，前面已分配的显存就永久泄漏了，跑几个小时就会把车载显存吃光死机。

现代 C++17 的标准解法是 **`RAII`（Resource Acquisition Is Initialization，资源获取即初始化）** ——用零运行时开销的 `std::unique_ptr` 配上自定义删除器（Deleter），把 GPU 显存和流对象的生死直接绑在 C++ 类成员的作用域上：

```cpp
// [核心架构范式：利用自定义 Deleter 让智能指针自动安全释放 GPU 显存]
struct CudaDeviceDeleter {
    void operator()(void* ptr) const noexcept {
        if (ptr) cudaFree(ptr); // 对象析构或中途抛异常时，编译器 100% 自动触发释放！
    }
};
using DeviceBufferPtr = std::unique_ptr<void, CudaDeviceDeleter>;
```

### 3. 前沿生成式策略加速：多步去噪全程 GPU 驻留 + `CUDA Graph`
在最新的具身智能与智驾规划模型（如 **Diffusion Policy / Flow Matching**）中，输出一个动作块不再像传统网络只算 1 次前向，而是要像扩散画图一样连续循环执行 **10 步去噪网络**（$a_{10} \to a_9 \to \dots \to a_0$）。
- **错误写法**：在 Python 外层写 `for step in range(10):`，每步把中间结果拷回 CPU 算一步调度公式再塞回 GPU——10 次 PCIe 往返 + 几百次小核函数发射气泡，耗时直接飙到 `30+ ms`。
- **极致架构**：将视觉特征提取（每帧只需算 1 次！）与 10 步轻量去噪头拆开；让中间去噪张量**全程 100% 驻留在 GPU 显存的乒乓槽位里原地迭代**，并用第 2 章讲过的 **`CUDA Graph`** 把整整 10 步循环一次性录制成单张硬件执行图——CPU 只需发令 1 次，GPU 内部一气呵成吐出最终动作，延迟瞬间压回 **`2~4 ms`**！
- 最后通过超轻量的 **`pybind11`** 将 C++ 引擎类封装成 Python 模块（直接传入 NumPy 数组的底层内存首地址指针），让上层仿真评测脚本一行 `engine.infer(obs)` 即可零负担享受底层 C++ 极速算力！

---

## 4.2 轨道 B：云端大模型（LLM）推理的两副物理面孔——Prefill vs Decode

现在让我们飞向云端数据中心，直面主线困局二（`8B ~ 70B` 大模型高并发服务）。

与输入输出尺寸固定的视觉模型完全不同，ChatGPT / DeepSeek / Qwen 这类大语言模型是 **自回归（Autoregressive）逐词生成** 的：用户发来一段 1000 字的提示词（Prompt），模型先吐出第 1 个回答词，再把这第 1 个词拼回末尾去预测第 2 个词，如此循环直到吐出结束符 `<EOS>`。

这一机制把每一次用户请求硬生生劈成了**物理脾气截然相反的两个阶段**：

```text
【阶段一：Prefill（预填充阶段 —— 并行吞下整段用户 Prompt，产出第 1 个词）】
输入：[1000 个 Token 组成的矩阵 (1000 × 4096)] × [权重矩阵 (4096 × 4096)]
本质：大型矩阵乘矩阵 (GEMM)！权重搬进片上一次，被 1000 个词共享复用！
Roofline 定位：高计算强度 ──► 算力受限 (Compute-Bound)！直接决定【首字延迟 TTFT】

【阶段二：Decode（解码阶段 —— 每次只拿刚刚吐出的 1 个新词，循环预测下一个词）】
输入：[仅 1 个新 Token 向量 (1 × 4096)] × [权重矩阵 (4096 × 4096)] + 读取历史 KV 缓存
本质：向量乘矩阵 (GEMV，当 Batch=1 时)！每吐 1 个字，都要把几十 GB 全网权重从显存重搬一遍！
Roofline 定位：计算强度 ≈ 1 ──► 极端访存受限 (Memory-Bound)！直接决定【吐字间隔 TPOT】
```

看清了这张图，大模型服务领域的两个核心体验指标就彻底通透了：
- **TTFT（Time To First Token，首字延迟）**：用户按下回车后等多久看到第一个字蹦出来——由 **Prefill 算力** 决定；
- **TPOT（Time Per Output Token，每输出词延迟）**：开始吐字后每秒能蹦多少个字（人类阅读速度约 `15~20 tokens/s`）——由 **Decode 显存带宽** 决定！

---

## 4.3 KV Cache 显存账本建模：为什么 16GB 的模型能把 80GB 显卡撑爆？

在自回归的第 $t$ 步，注意力机制 $\text{Attention}(Q_t, K_{1..t}, V_{1..t})$ 需要用当前第 $t$ 个词的查询向量 $Q_t$，去和前面所有历史词（第 $1$ 到 $t$ 个词）的键向量 $K$ 与值向量 $V$ 做内积。
如果不存下前面算过的历史 $K, V$，那么生成第 1000 个词时就要把前 999 个词全部重新算一遍（总计算量变成灾难级的 $O(S^2)$）！

于是工程师发明了 **KV Cache（键值缓存）**：**每算完一个词，就把它在每一层 Transformer 算出的 $K$ 和 $V$ 向量留在显存里，后续步直接拿来拼着用！** 这是一笔典型的 **“用显存空间换取数十倍计算时间”** 的买卖。

但天下没有免费的午餐——这笔显存账单到底有多大？让我们建立 **KV Cache 定量显存公式** 亲手算一算！
设模型共有 $L$ 层，每层有 $H_{kv}$ 个键值注意力头，每个头维度为 $D_h$，并发请求数为 $B$，序列长度为 $S$，每个数值占 $p$ 字节（`FP16` 下 $p=2$），因为要同时存 Key 和 Value 两份，所以：

$$\text{KV Cache 总字节数} = 2 \times L \times H_{kv} \times D_h \times S \times B \times p$$

让我们把早期经典的 **7B 标准多头注意力模型（MHA：$L=32, H_{kv}=32, D_h=128, \text{FP16 } p=2$）** 代入公式：
- 仅 **1 个 Token** 占用的 KV 显存：$2 \times 32 \times 32 \times 128 \times 2 = \mathbf{524,288\text{ Bytes} = 0.5\text{ MB / Token}}$！
- 如果现在有 **$B = 32$ 个并发用户**，每人最大上下文长度预留 **$S = 4096$ 个 Token**：
  $$\text{KV Cache} = 0.5\text{ MB} \times 4096 \times 32 = \mathbf{65,536\text{ MB} = 64\text{ GB}}！！$$

**破案了！！** 模型本身的静态权重明明只有 `14 GB`，可 32 个并发用户的 `KV Cache` 竟然一口气吞掉了 **`64 GB`**，加起来 `78 GB` 再算上激活峰值，当场把 **`80 GB` 的旗舰 A100 显卡直接撑爆（OOM）**！

*(顺带点破现代大模型架构演进的底层动力：为什么后来的 Llama-3、Qwen2.5 全部从传统 MHA 改成了 **GQA（分组查询注意力，如 32 个 Q 头每 4 个共享 1 组 KV 头，使 $H_{kv}=8$）**，而 DeepSeek-V2/V3 更是提出了 **MLA（多头潜在注意力压缩）**？根本目的就是把上面公式里的 $H_{kv} \times D_h$ 砍掉 **75%～90%**，从源头给 KV Cache 减负！)*

---

## 4.4 `PagedAttention` 与 `Continuous Batching`：现代 LLM 推理引擎的两大支柱

搞清楚了 KV Cache 是吃显存大户，早期推理框架为什么还会白白浪费掉 **60% 以上** 的显存和算力？因为它们犯了两个系统级错误，而现代引擎（以 **vLLM / SGLang / TensorRT-LLM** 为代表）用两项操作系统级别的经典设计彻底终结了它们：

### 支柱一：`PagedAttention`（虚拟内存分页式注意力）——消灭显存碎片
- **传统痛点**：因为谁也不知道用户这次提问模型究竟会回答 20 个字还是 4000 个字，传统框架为了保证张量在物理显存上连续，只能在请求刚进来时就**一口气按最大长度（如 `4096`）提前划走一整块连续显存**。如果用户实际只聊了 200 个字就结束了，剩下预留的 3896 个位置在对话期间**谁也不准用（内部碎片）**，释放后还会留下塞不进大请求的夹缝（外部碎片），实测有效利用率往往**不到 35%**！
- **PagedAttention 解法**：直接把操作系统管理物理内存条的 **虚拟内存页表（Page Table）** 搬进 GPU 显存！
  ```text
  请求 A 的逻辑连续视图: [块0: 词0~15] ──► [块1: 词16~31] ──► [块2: 词32~34 (刚生成3个词)]
                             │                 │                  │  (查该请求的页表 Block Table)
                             ▼                 ▼                  ▼
  GPU 物理显存离散页池 : ...[物理页 #42] ... [物理页 #07] ... [物理页 #91] ... (无需物理连续！)
  ```
  1. 把整张显卡除权重外的空闲显存切成成千上万个固定大小的小页框（Physical KV Blocks，如每页装 `16` 个 Token）；
  2. 请求进来时**绝不提前多占一分地**！每填满 16 个词，才向显存池动态新领 1 个空闲物理页，登记到该请求的页表（Block Table）里，由定制的 Attention CUDA 核函数按页表指针跳着去物理页读取；
  3. **连锁奇效**：显存浪费从 `60%+` 骤降到 **`< 4%`**！省出来的几十 GB 显存意味着**同一张卡能同时塞进的并发 Batch Size 直接翻 3～4 倍**——而在 Decode 访存受限区，搬 1 次权重能同时算 4 倍的请求，**整卡吞吐量立竿见影暴涨 3～4 倍**！不仅如此，当成百上千个请求共享同一段长系统提示词（System Prompt）时，大家的页表前几项直接**指向同一份物理 KV 页框（Prefix Caching，写时复制）**，连 Prefill 重算都省了！

### 支柱二：`Continuous Batching`（连续批处理 / 迭代级调度）——消灭排队木桶效应
- **传统静态批处理（Static Batching）痛点**：4 个请求打包成一车上 GPU，请求 A 只吐了 10 个词就早早结束了，请求 B 要写 800 个词的论文。在静态批处理下，A 的槽位被迫填零空转陪跑 790 步，车外排队的请求 E 只能干瞪眼等整车人全下车。
- **连续批处理（Iteration-level Scheduling）解法**：把调度粒度从“按整批请求”细化到 **“每生成 1 个 Token 的迭代步”**！每算完一步，引擎立刻扫描：只要请求 A 吐出了结束符 `<EOS>`，当场回收它的物理 KV 页，并在**下一个毫秒级迭代步立刻把等候区的请求 E 塞进空出的并发槽位**——GPU 计算通道像永不停歇的旋转木马一样时刻 100% 满载！

*(进阶视野点拨：在此之上，现代大模型服务还衍生出了 **Chunked Prefill / PD 分离**——防止一个超长 Prompt 的重度 Prefill 插进来卡住同卡正在平稳吐字的 Decode 用户；以及 **投机采样 Speculative Decoding**——在单用户 Decode 算力闲置时，让一个极快的 `0.5B` 小草稿模型先一口气连猜 4 个词，再交给 `70B` 大模型做 **1 次并行矩阵验证**，用闲置算力换取单人吐字速度翻倍！)*

现在，请在下方 **交互式服务建模台 4** 中亲手调节 `7B / 8B GQA / 70B` 的并发数与上下文长度观察 `80 GB` OOM 红线与 `PagedAttention` 碎片消除效果，并切换到第二个标签页直观对比静态批处理与连续批处理的时间轴差异：

<ServingSimulator />

---

## 4.5 本章二八分层总结与主线破局进展

### 20% 跨框架十年不变的底层核心（必吃透）
1. **硬实时引擎三定律**：冷热路径彻底分离、热路径 **0 次动态内存分配**、利用 `RAII`（智能指针自定义 Deleter）确保异构裸指针零泄漏；多步迭代（去噪/自回归）中间态全程驻留 GPU。
2. **LLM 两阶段物理分野**：`Prefill` 是矩阵乘矩阵（**算力受限**，管首字延迟 `TTFT`）；`Decode` 是小批量向量乘矩阵（**访存受限**，管吐字间隔 `TPOT`）。
3. **LLM 服务化三大基石**：**`KV Cache`**（以显存空间换免重算时间，体量按 $2 L H_{kv} D_h S B p$ 增长）、**`PagedAttention`**（虚拟分页消除显存碎片以放大并发 Batch）、**`Continuous Batching`**（Token 步级动态插队消除木桶空转）。

### 80% 工具与查表细节（即用即查，无需死背）
- TensorRT C++ `createInferRuntime / deserializeCudaEngine / enqueueV3` 具体类名、`pybind11` 模块导出宏 `PYBIND11_MODULE`、`vLLM / SGLang` 的 `--gpu-memory-utilization` 与 `--max-num-seqs` 启动参数。

### 主线破局进展与下一章悬念
至此，**主线困局一（端侧硬实时控制）已被我们彻底攻克**：C++17 零分配热路径 + Pinned 异步流 + 手写融合预处理 + TensorRT FP16 引擎，成功将原本平均 `14.1 ms`（P99 `40.9 ms`）的抖动脚本压进了 **`Mean 2.1 ms / P99 2.5 ms`** 的钢铁防线！同时，我们也解决了 `8B` 模型在单张 `80 GB` 卡上的高并发碎片崩溃问题。

> **留给第 5 章的主线追问**：但请看回你在 **交互式服务建模台 4** 里选中 **`70B 旗舰模型`** 时的刺眼红字——仅它的一套 `FP16` 静态权重就高达 **`140 GB`**（如果要在集群上用 Adam 优化器微调训练它，显存账单更是高达 **`1,120 GB`**），任何一张单卡连它的权重都塞不进去！ **当我们被迫把模型拆到 8 张、64 张乃至上千张显卡上协同工作时，机箱内的 `NVLink` 和跨机柜的 `RDMA 光纤` 究竟长什么样？`DP / ZeRO / TP / PP` 这几种并行切分如果放错了位置，为什么会让千卡集群慢得像一台老旧笔记本？**

<ChapterQuiz title="第 4 章（L4 双轨推理引擎与 LLM 服务化）主线思考检验" :items="quizItems" />
