import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import { useData, useRoute } from 'vitepress'
import { onMounted, watch, nextTick } from 'vue'
import './style.css'
import { attachMermaidZoom, closeMermaidZoom } from './mermaidZoom'

import ChapterQuiz from './components/ChapterQuiz.vue'
import GpuDieExplorer from './components/GpuDieExplorer.vue'
import RooflineLab from './components/RooflineLab.vue'
import CudaPipelineSimulator from './components/CudaPipelineSimulator.vue'
import GraphCompilerVisualizer from './components/GraphCompilerVisualizer.vue'
import ServingSimulator from './components/ServingSimulator.vue'
import DistributedClusterModel from './components/DistributedClusterModel.vue'
import ProfilerDiagnosticLab from './components/ProfilerDiagnosticLab.vue'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('ChapterQuiz', ChapterQuiz)
    app.component('GpuDieExplorer', GpuDieExplorer)
    app.component('RooflineLab', RooflineLab)
    app.component('CudaPipelineSimulator', CudaPipelineSimulator)
    app.component('GraphCompilerVisualizer', GraphCompilerVisualizer)
    app.component('ServingSimulator', ServingSimulator)
    app.component('DistributedClusterModel', DistributedClusterModel)
    app.component('ProfilerDiagnosticLab', ProfilerDiagnosticLab)
  },
  setup() {
    const { isDark } = useData()
    const route = useRoute()

    let renderSeq = 0

    const renderMermaidDiagrams = async () => {
      if (typeof window === 'undefined') return
      await nextTick()
      const blocks = document.querySelectorAll<HTMLElement>('div.language-mermaid')
      if (!blocks.length) return

      const mermaidMod = await import('mermaid')
      const mermaid = mermaidMod.default
      mermaid.initialize({
        startOnLoad: false,
        theme: 'base',
        themeVariables: isDark.value
          ? {
              background: '#28231e',
              primaryColor: '#2d2721',
              primaryTextColor: '#e8dfd1',
              primaryBorderColor: '#6e6151',
              lineColor: '#9c8e7b',
              secondaryColor: '#221e1a',
              tertiaryColor: '#1e1a17'
            }
          : {
              background: '#faf6ed',
              primaryColor: '#efe8d8',
              primaryTextColor: '#2a241e',
              primaryBorderColor: '#9e907a',
              lineColor: '#6b5e4c',
              secondaryColor: '#e6decb',
              tertiaryColor: '#f5efe2'
            },
        securityLevel: 'loose',
        flowchart: {
          htmlLabels: true,
          padding: 16,
          nodeSpacing: 34,
          rankSpacing: 40
        }
      })

      renderSeq++
      const batchId = renderSeq

      for (let i = 0; i < blocks.length; i++) {
        const block = blocks[i]
        let src = block.dataset.mermaidSrc
        if (!src) {
          const codeEl = block.querySelector('pre code')
          src = codeEl?.textContent?.trim() || ''
          if (!src) continue
          block.dataset.mermaidSrc = src
        }

        try {
          const { svg } = await mermaid.render(`mermaid-svg-${batchId}-${i}`, src)
          // Hide raw pre/copy chrome and display rendered SVG cleanly
          Array.from(block.children).forEach((ch) => {
            const el = ch as HTMLElement
            if (!el.classList.contains('mermaid-rendered')) {
              el.style.display = 'none'
            }
          })
          let container = block.querySelector<HTMLElement>('.mermaid-rendered')
          if (!container) {
            container = document.createElement('div')
            container.className = 'mermaid-rendered'
            block.appendChild(container)
          }
          container.innerHTML = svg
          attachMermaidZoom(container)
          block.style.background = 'transparent'
          block.style.margin = '0'
        } catch (err) {
          console.warn('Mermaid render error:', err)
        }
      }
    }

    onMounted(() => {
      renderMermaidDiagrams()
    })

    watch(
      () => route.path,
      () => {
        closeMermaidZoom()
        setTimeout(renderMermaidDiagrams, 60)
      }
    )

    watch(isDark, () => {
      renderMermaidDiagrams()
    })
  }
} satisfies Theme
