import { MARKET_METRIC_KNOWLEDGE } from '@/features/market/metricKnowledge'
import { Drawer } from './drawer'

export function MetricKnowledgeDrawer(props: {
  open: boolean
  metricIds: string[]
  title: string
  onClose: () => void
}) {
  if (!props.open) return null
  return (
    <Drawer open title={props.title} eyebrow="Market 知识" width="min(760px, 100vw)" onClose={props.onClose}>
      {props.metricIds.map((id) => {
        const metric = MARKET_METRIC_KNOWLEDGE[id]
        if (!metric) return null
        return (
          <article key={id} class="metric-knowledge-entry">
            <h3>{metric.name}</h3>
            <p class="metric-oneliner">{metric.oneLiner}</p>
            {metric.formula && <p class="mono metric-formula">{metric.formula}</p>}
            <section><h4>用途</h4><p>{metric.purpose}</p></section>
            <section><h4>解读</h4><ul>{metric.interpretation.map((line) => <li key={line}>{line}</li>)}</ul></section>
            <section><h4>误区</h4><ul>{metric.pitfalls.map((line) => <li key={line}>{line}</li>)}</ul></section>
            <section><h4>来源</h4><p>{metric.source}</p></section>
            <section><h4>口径</h4><p>{metric.methodology}</p></section>
          </article>
        )
      })}
    </Drawer>
  )
}
