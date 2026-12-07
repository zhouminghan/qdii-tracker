import { qualityStatusLabel, qualityWarningText } from '@/shared/lib/data-quality'
import { formatDateTime } from '@/shared/lib/format'
import { Drawer } from '../components/drawer'
import { catalog, generatedAt, load as loadData, quality } from '../store/data'
import { colorMode, settingsOpen, theme } from '../store/settings'

export function SettingsDrawer() {
  const q = quality.value
  const status = catalog.value ? qualityStatusLabel(q?.status) : '未知'

  return (
    <Drawer open={settingsOpen.value} title="设置" eyebrow="偏好与本地数据" onClose={() => { settingsOpen.value = false }}>
      <section class="settings-section">
        <div class="section-heading"><div><h3>显示</h3><p>主题与涨跌颜色仅保存在当前浏览器。</p></div></div>
        <div class="form-row"><label for="theme-select">主题</label><select id="theme-select" class="input" value={theme.value} onChange={(event) => { theme.value = (event.target as HTMLSelectElement).value as typeof theme.value }}><option value="system">跟随系统</option><option value="light">浅色</option><option value="dark">深色</option></select></div>
        <div class="form-row"><label for="color-select">涨跌颜色</label><select id="color-select" class="input" value={colorMode.value} onChange={(event) => { colorMode.value = (event.target as HTMLSelectElement).value as typeof colorMode.value }}><option value="red-up">红涨绿跌</option><option value="green-up">绿涨红跌</option></select></div>
      </section>
      <section class="settings-section">
        <div class="section-heading"><div><h3>数据状态</h3><p>公共目录与浏览器本地数据彼此分离。</p></div></div>
        <dl class="settings-kv">
          <div><dt>基金目录</dt><dd>{catalog.value?.data.summary.series_count ?? '--'} 个系列</dd></div>
          <div><dt>数据日期</dt><dd>{formatDateTime(generatedAt.value)}</dd></div>
          <div><dt>质量</dt><dd>{status}</dd></div>
        </dl>
        {(q?.warnings ?? []).map((warning) => <p key={warning} class="inline-note">{qualityWarningText(warning)}</p>)}
      </section>
      <section class="settings-section">
        <div class="section-heading"><div><h3>个人数据</h3><p>资产、交易和笔记记录不上传。</p></div></div>
        <div class="button-row"><a class="button button-secondary" href="#/portfolio" onClick={() => { settingsOpen.value = false }}>打开本地工作区</a></div>
      </section>
      <section class="settings-section danger-zone">
        <div class="section-heading"><div><h3>维护</h3><p>清除数据需要输入确认，恢复失败不会覆盖现有数据。</p></div></div>
        <div class="button-row"><button class="button button-secondary" type="button" onClick={() => void loadData()}>重新读取公共数据</button></div>
      </section>
    </Drawer>
  )
}
