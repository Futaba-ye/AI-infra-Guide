import { defineConfig } from 'vitepress'

const isGitHubActions = process.env.GITHUB_ACTIONS === 'true'

export default defineConfig({
  lang: 'zh-CN',
  title: 'AI Infra 导论',
  description: '面向初学者的 AI Infra 电子教材：硬件架构、异构并行、编译量化、推理服务与分布式系统',
  base: isGitHubActions ? '/AI-infra-Guide/' : '/',
  cleanUrls: true,
  lastUpdated: false,
  appearance: true,
  markdown: {
    math: true,
    lineNumbers: true
  },
  head: [
    ['meta', { name: 'theme-color', content: '#f5efe2' }],
    ['meta', { name: 'viewport', content: 'width=device-width, initial-scale=1.0' }],
    [
      'script',
      {},
      `try { var k = 'ai-infra-paper-default-v2'; if (!localStorage.getItem(k) || localStorage.getItem('vitepress-theme-appearance') === 'auto') { localStorage.setItem('vitepress-theme-appearance', 'light'); localStorage.setItem(k, '1'); } } catch (e) {}`
    ]
  ],
  themeConfig: {
    siteTitle: 'AI Infra 导论',
    nav: [
      { text: '首页', link: '/' },
      { text: '序章', link: '/chapters/00-preface' },
      {
        text: '章节目录',
        items: [
          { text: '第 1 章 GPU 架构与 Roofline', link: '/chapters/01-gpu-architecture' },
          { text: '第 2 章 CUDA 并行与异步流', link: '/chapters/02-cuda-heterogeneous' },
          { text: '第 3 章 计算图编译与量化', link: '/chapters/03-compiler-quantization' },
          { text: '第 4 章 推理引擎与服务化', link: '/chapters/04-inference-serving' },
          { text: '第 5 章 分布式通信与并行', link: '/chapters/05-distributed-systems' },
          { text: '第 6 章 性能剖析与评测', link: '/chapters/06-profiling-evaluation' }
        ]
      },
      { text: '终章复盘', link: '/chapters/07-synthesis-handbook' }
    ],
    sidebar: [
      {
        text: '导论',
        items: [
          { text: '序章 学习主线与导论', link: '/chapters/00-preface' }
        ]
      },
      {
        text: '硬件与并行',
        items: [
          { text: '第 1 章 GPU 架构与 Roofline', link: '/chapters/01-gpu-architecture' },
          { text: '第 2 章 CUDA 并行与异步流', link: '/chapters/02-cuda-heterogeneous' }
        ]
      },
      {
        text: '编译与服务',
        items: [
          { text: '第 3 章 计算图编译与量化', link: '/chapters/03-compiler-quantization' },
          { text: '第 4 章 推理引擎与服务化', link: '/chapters/04-inference-serving' }
        ]
      },
      {
        text: '集群与工程',
        items: [
          { text: '第 5 章 分布式通信与并行', link: '/chapters/05-distributed-systems' },
          { text: '第 6 章 性能剖析与评测', link: '/chapters/06-profiling-evaluation' },
          { text: '终章 全局复盘与自测', link: '/chapters/07-synthesis-handbook' }
        ]
      }
    ],
    outline: {
      level: [2, 3],
      label: '本页目录'
    },
    docFooter: {
      prev: '上一章',
      next: '下一章'
    },
    darkModeSwitchLabel: '阅读模式',
    lightModeSwitchTitle: '切换至纸质浅色模式',
    darkModeSwitchTitle: '切换至夜间护眼模式',
    search: {
      provider: 'local',
      options: {
        translations: {
          button: {
            buttonText: '检索术语',
            buttonAriaLabel: '检索术语'
          },
          modal: {
            noResultsText: '未找到匹配内容',
            resetButtonTitle: '清空',
            footer: {
              selectText: '跳转',
              navigateText: '上下选择',
              closeText: '关闭'
            }
          }
        }
      }
    },
    socialLinks: [
      { icon: 'github', link: 'https://github.com/Futaba-ye/AI-infra-Guide' }
    ],
    footer: {
      message: 'AI Infra 基础原理与硬件建模电子教材',
      copyright: 'MIT Licensed · AI-infra-Guide'
    }
  }
})
