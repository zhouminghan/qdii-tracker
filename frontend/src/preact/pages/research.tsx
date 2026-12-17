import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { KNOWLEDGE_ARTICLES, KNOWLEDGE_CATEGORIES } from '@/features/research/knowledge'
import { downloadJson, downloadText, formatNumber, todayIso } from '@/shared/lib/format'
import { exportLocalBackup, importLocalBackup, parseBackup } from '@/shared/infrastructure/local-db'
import type { ResearchNote, StrategyLog, WatchItem } from '@/types/local'
import { Drawer } from '../components/drawer'
import { MarkdownNote } from '../components/markdown'
import { markdownToPlainText } from '@/shared/lib/markdown'
import { load as loadData, fundByCode } from '../store/data'
import * as research from '../store/research'
import { toast } from '../store/ui'
import { Icon } from '../components/icon'

type View = 'knowledge' | 'notes' | 'watchlist' | 'strategies'
type EditorType = 'note' | 'watch' | 'strategy'

export function ResearchPage() {
  const [activeView, setActiveView] = useState<View>('notes')
  const [knowledgeFilter, setKnowledgeFilter] = useState('all')
  const [noteSearch, setNoteSearch] = useState('')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editorType, setEditorType] = useState<EditorType>('note')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [readerOpen, setReaderOpen] = useState(false)
  const [readerNote, setReaderNote] = useState<ResearchNote | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<{ kind: EditorType; id: string; title: string } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [noteForm, setNoteForm] = useState({ id: '', title: '', body: '', fundCode: '', tags: '' })
  const [watchForm, setWatchForm] = useState({ id: '', code: '', thesis: '', targetPrice: '' })
  const [strategyForm, setStrategyForm] = useState({ id: '', title: '', thesis: '', action: '', result: '' })
  const [expandedArticles, setExpandedArticles] = useState<Set<string>>(
    () => new Set(KNOWLEDGE_ARTICLES.map((article) => article.id)),
  )
  const importInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void loadData().then(research.load)
  }, [])

  const filteredArticles = useMemo(() => knowledgeFilter === 'all'
    ? KNOWLEDGE_ARTICLES
    : KNOWLEDGE_ARTICLES.filter((item) => item.category === knowledgeFilter), [knowledgeFilter])

  const filteredNotes = useMemo(() => {
    const query = noteSearch.trim().toLowerCase()
    if (!query) return research.notes.value
    return research.notes.value.filter((note) =>
      `${note.title} ${note.body} ${note.fundCode} ${note.tags.join(' ')}`.toLowerCase().includes(query))
  }, [noteSearch, research.notes.value])

  function fundName(code: string): string {
    return fundByCode.value.get(code)?.share.name ?? code
  }

  function knowledgeCategoryLabel(key: string): string {
    return KNOWLEDGE_CATEGORIES.find((category) => category.key === key)?.label ?? key
  }

  function toggleArticle(id: string): void {
    setExpandedArticles((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function openNote(note?: ResearchNote): void {
    setEditorType('note')
    setNoteForm({ id: note?.id ?? '', title: note?.title ?? '', body: note?.body ?? '', fundCode: note?.fundCode ?? '', tags: note?.tags.join(', ') ?? '' })
    setFormError('')
    setEditorOpen(true)
  }

  function openWatch(item?: WatchItem): void {
    setEditorType('watch')
    setWatchForm({ id: item?.id ?? '', code: item?.code ?? '', thesis: item?.thesis ?? '', targetPrice: item?.targetPrice == null ? '' : String(item.targetPrice) })
    setFormError('')
    setEditorOpen(true)
  }

  function openStrategy(item?: StrategyLog): void {
    setEditorType('strategy')
    setStrategyForm({ id: item?.id ?? '', title: item?.title ?? '', thesis: item?.thesis ?? '', action: item?.action ?? '', result: item?.result ?? '' })
    setFormError('')
    setEditorOpen(true)
  }

  async function saveEditor(): Promise<void> {
    setFormError('')
    setSaving(true)
    try {
      if (editorType === 'note') {
        await research.saveNote({
          id: noteForm.id || undefined,
          title: noteForm.title,
          body: noteForm.body,
          fundCode: noteForm.fundCode.match(/\d{6}/)?.[0] ?? noteForm.fundCode,
          tags: noteForm.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
          createdAt: research.notes.value.find((note) => note.id === noteForm.id)?.createdAt,
        })
      } else if (editorType === 'watch') {
        await research.saveWatchItem({
          id: watchForm.id || undefined,
          code: watchForm.code.match(/\d{6}/)?.[0] ?? watchForm.code,
          thesis: watchForm.thesis,
          targetPrice: watchForm.targetPrice ? Number(watchForm.targetPrice) : null,
          createdAt: research.watchlist.value.find((item) => item.id === watchForm.id)?.createdAt,
        })
      } else {
        await research.saveStrategy({
          id: strategyForm.id || undefined,
          title: strategyForm.title,
          thesis: strategyForm.thesis,
          action: strategyForm.action,
          result: strategyForm.result,
          createdAt: research.strategyLogs.value.find((item) => item.id === strategyForm.id)?.createdAt,
        })
      }
      setEditorOpen(false)
      toast('记录已保存', 'success')
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function confirmDelete(): Promise<void> {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      if (deleteTarget.kind === 'note') await research.deleteNote(deleteTarget.id)
      else if (deleteTarget.kind === 'watch') await research.deleteWatchItem(deleteTarget.id)
      else await research.deleteStrategy(deleteTarget.id)
      setDeleteTarget(null)
      toast('记录已删除', 'success')
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : '删除失败', 'error')
    } finally {
      setDeleting(false)
    }
  }

  function exportNoteMarkdown(note: ResearchNote): void {
    const filename = `${note.title.trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, '-') || note.id}.md`
    const tags = note.tags.length ? note.tags.map((tag) => `#${tag}`).join(' ') : ''
    const metadata = [
      note.fundCode ? `- 基金代码：${note.fundCode}` : '',
      tags ? `- 标签：${tags}` : '',
      `- 更新时间：${note.updatedAt.slice(0, 16).replace('T', ' ')}`,
    ].filter(Boolean).join('\n')
    downloadText(filename, `# ${note.title}\n\n${metadata}\n\n${note.body}\n`)
  }

  async function exportBackup(): Promise<void> {
    try {
      downloadJson(`qdii-tracker-backup-${todayIso()}.json`, await exportLocalBackup())
      toast('本地备份已导出', 'success')
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : '导出失败', 'error')
    }
  }

  async function importBackup(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0]
    if (!file) return
    try {
      await importLocalBackup(parseBackup(await file.text()))
      await research.load()
      toast('备份已校验并恢复', 'success')
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : '恢复失败', 'error')
    } finally {
      if (importInput.current) importInput.current.value = ''
    }
  }

  return (
    <div class="page research-page">
      <header class="page-header">
        <div class="page-title-group">
          <div class="eyebrow">个人记录</div>
          <h1>笔记</h1>
          <p class="page-subtitle">基金笔记、知识库、观察清单和策略复盘。个人记录只保存在 IndexedDB。</p>
        </div>
        <div class="page-actions">
          <button class="button button-secondary" type="button" onClick={() => void exportBackup()}>备份</button>
          <button class="button button-secondary" type="button" onClick={() => importInput.current?.click()}>恢复</button>
          <input ref={importInput} class="visually-hidden" type="file" accept="application/json,.json" aria-label="选择本地备份文件" onChange={(event) => void importBackup(event)} />
        </div>
      </header>

      <div class="research-tabs" role="tablist" aria-label="笔记工作区">
        <button type="button" role="tab" class={activeView === 'notes' ? 'active' : ''} aria-selected={activeView === 'notes'} onClick={() => setActiveView('notes')}><Icon name="notes" size={16} />笔记 <span>{research.notes.value.length}</span></button>
        <button type="button" role="tab" class={activeView === 'knowledge' ? 'active' : ''} aria-selected={activeView === 'knowledge'} onClick={() => setActiveView('knowledge')}><Icon name="info" size={16} />知识库</button>
        <button type="button" role="tab" class={activeView === 'watchlist' ? 'active' : ''} aria-selected={activeView === 'watchlist'} onClick={() => setActiveView('watchlist')}><Icon name="star" size={16} />观察清单 <span>{research.watchlist.value.length}</span></button>
        <button type="button" role="tab" class={activeView === 'strategies' ? 'active' : ''} aria-selected={activeView === 'strategies'} onClick={() => setActiveView('strategies')}><Icon name="chart" size={16} />策略记录 <span>{research.strategyLogs.value.length}</span></button>
      </div>

      {activeView === 'notes' && (
        <section class="research-workspace">
          <div class="research-toolbar">
            <label class="inline-search"><input value={noteSearch} onInput={(event) => setNoteSearch((event.target as HTMLInputElement).value)} type="search" placeholder="搜索标题、正文、代码或标签" aria-label="搜索笔记" /></label>
            <button class="button button-primary" type="button" onClick={() => openNote()}><Icon name="plus" size={15} />新建笔记</button>
          </div>
          {!filteredNotes.length ? (
            <div class="page-state">
              <div><strong>{noteSearch ? '未找到匹配笔记' : '暂无笔记'}</strong><p>{noteSearch ? '换一个关键词，或清空搜索查看全部笔记。' : '记录基金逻辑、风险点和后续验证条件。'}</p>{noteSearch && <button class="button button-secondary" type="button" onClick={() => setNoteSearch('')}>清空搜索</button>}</div>
            </div>
          ) : (
            <div class="research-card-grid">
              {filteredNotes.map((note) => (
                <article key={note.id} class="research-card note-card-clickable" tabindex={0} aria-label={`查看笔记全文：${note.title}`} onClick={() => { setReaderNote(note); setReaderOpen(true) }}>
                  <div class="research-card-head">
                    <div class="note-title">
                      <h3>{note.title}</h3>
                      <span class="mono note-code">{note.fundCode || '\u00a0'}</span>
                    </div>
                    <div class="row-actions">
                      <button class="icon-button" type="button" aria-label="导出 Markdown" title="导出 Markdown" onClick={(event) => { event.stopPropagation(); exportNoteMarkdown(note) }}>↓</button>
                      <button class="icon-button" type="button" aria-label="编辑笔记" onClick={(event) => { event.stopPropagation(); openNote(note) }}>✎</button>
                      <button class="icon-button" type="button" aria-label="删除笔记" onClick={(event) => { event.stopPropagation(); setDeleteTarget({ kind: 'note', id: note.id, title: note.title }) }}>×</button>
                    </div>
                  </div>
                  <p class="note-excerpt">{markdownToPlainText(note.body)}</p>
                  <div class="tag-row">{note.tags.map((tag) => <span key={tag} class="badge">{tag}</span>)}</div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {activeView === 'knowledge' && (
        <section class="knowledge-section">
          <div class="research-toolbar"><div><strong>知识库</strong><p>{filteredArticles.length} 篇 · 点击卡片收起正文</p></div><button class="button button-primary" type="button" onClick={() => openNote()}><Icon name="plus" size={15} />新建笔记</button></div>
          <div class="chip-row" role="group" aria-label="知识分类">
            {KNOWLEDGE_CATEGORIES.map((category) => <button key={category.key} class={knowledgeFilter === category.key ? 'chip active' : 'chip'} type="button" aria-pressed={knowledgeFilter === category.key} onClick={() => setKnowledgeFilter(category.key)}>{category.label}</button>)}
          </div>
          <div class="knowledge-grid">
            {filteredArticles.map((article) => {
              const expanded = expandedArticles.has(article.id)
              return (
              <article key={article.id} class={`knowledge-card${expanded ? ' expanded' : ''}`}>
                <div class="knowledge-card-head"><span class="eyebrow">{knowledgeCategoryLabel(article.category)}</span><h2>{article.title}</h2></div>
                <p class="knowledge-summary">{article.summary}</p>
                <button class="knowledge-toggle" type="button" aria-expanded={expanded} onClick={() => toggleArticle(article.id)}>{expanded ? '收起正文' : '展开正文'}</button>
                <div class="knowledge-collapse">
                  <div class="knowledge-body">{article.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div>
                  <ul>{article.points.map((point) => <li key={point}>{point}</li>)}</ul>
                </div>
              </article>
              )
            })}
          </div>
        </section>
      )}

      {activeView === 'watchlist' && (
        <section class="research-workspace">
          <div class="research-toolbar"><div><strong>观察清单</strong><p>记录关注理由和触发条件，不用把想法留在聊天记录里。</p></div><button class="button button-primary" type="button" onClick={() => openWatch()}>添加标的</button></div>
          {!research.watchlist.value.length ? <div class="page-state"><span>暂无观察标的</span></div> : (
            <div class="research-card-grid">
              {research.watchlist.value.map((item) => (
                <article key={item.id} class="research-card">
                  <div class="research-card-head"><div><span class="eyebrow">{item.code}</span><h3>{fundName(item.code)}</h3></div><div class="row-actions"><button class="icon-button" type="button" aria-label="编辑观察项" onClick={() => openWatch(item)}>✎</button><button class="icon-button" type="button" aria-label="删除观察项" onClick={() => setDeleteTarget({ kind: 'watch', id: item.id, title: fundName(item.code) })}>×</button></div></div>
                  <p>{item.thesis || '暂未填写观察逻辑。'}</p>
                  <div class="tag-row">{item.targetPrice && <span class="badge">目标价 {formatNumber(item.targetPrice, 4)}</span>}</div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {activeView === 'strategies' && (
        <section class="research-workspace">
          <div class="research-toolbar"><div><strong>策略记录</strong><p>把假设、动作和结果写在一起，方便复盘而不是只记结论。</p></div><button class="button button-primary" type="button" onClick={() => openStrategy()}>记录策略</button></div>
          {!research.strategyLogs.value.length ? <div class="page-state"><span>暂无策略记录</span></div> : (
            <div class="strategy-list">
              {research.strategyLogs.value.map((item) => (
                <article key={item.id} class="strategy-card">
                  <div class="research-card-head"><div><span class="eyebrow">策略复盘</span><h3>{item.title}</h3></div><div class="row-actions"><button class="icon-button" type="button" aria-label="编辑策略" onClick={() => openStrategy(item)}>✎</button><button class="icon-button" type="button" aria-label="删除策略" onClick={() => setDeleteTarget({ kind: 'strategy', id: item.id, title: item.title })}>×</button></div></div>
                  <div class="strategy-flow"><div><span>假设</span><p>{item.thesis || '--'}</p></div><div><span>动作</span><p>{item.action || '--'}</p></div><div><span>结果</span><p>{item.result || '--'}</p></div></div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      <Drawer open={editorOpen} title={editorType === 'note' ? '笔记' : editorType === 'watch' ? '观察标的' : '策略记录'} eyebrow="本地记录" side="responsive" onClose={() => setEditorOpen(false)} footer={<><button class="button button-secondary" type="button" onClick={() => setEditorOpen(false)}>取消</button><button class="button button-primary" type="button" disabled={saving} onClick={() => void saveEditor()}>保存</button></>}>
        {editorType === 'note' && <div class="form-grid">
          <label class="field span-2"><span>标题</span><input value={noteForm.title} onInput={(event) => setNoteForm({ ...noteForm, title: (event.target as HTMLInputElement).value })} class="input" /></label>
          <label class="field"><span>基金代码</span><input value={noteForm.fundCode} onInput={(event) => setNoteForm({ ...noteForm, fundCode: (event.target as HTMLInputElement).value })} class="input" placeholder="可选" /></label>
          <label class="field"><span>标签</span><input value={noteForm.tags} onInput={(event) => setNoteForm({ ...noteForm, tags: (event.target as HTMLInputElement).value })} class="input" placeholder="用逗号分隔" /></label>
          <label class="field span-2"><span>正文（Markdown）</span><textarea value={noteForm.body} onInput={(event) => setNoteForm({ ...noteForm, body: (event.target as HTMLTextAreaElement).value })} class="textarea" rows={7} placeholder="支持 [链接](https://example.com) 和外部图表地址" /></label>
        </div>}
        {editorType === 'watch' && <div class="form-grid">
          <label class="field"><span>基金代码</span><input value={watchForm.code} onInput={(event) => setWatchForm({ ...watchForm, code: (event.target as HTMLInputElement).value })} class="input" /></label>
          <label class="field"><span>目标价</span><input value={watchForm.targetPrice} onInput={(event) => setWatchForm({ ...watchForm, targetPrice: (event.target as HTMLInputElement).value })} class="input" type="number" step="any" /></label>
          <label class="field span-2"><span>观察逻辑</span><textarea value={watchForm.thesis} onInput={(event) => setWatchForm({ ...watchForm, thesis: (event.target as HTMLTextAreaElement).value })} class="textarea" rows={6} /></label>
        </div>}
        {editorType === 'strategy' && <div class="form-grid">
          <label class="field span-2"><span>标题</span><input value={strategyForm.title} onInput={(event) => setStrategyForm({ ...strategyForm, title: (event.target as HTMLInputElement).value })} class="input" /></label>
          <label class="field span-2"><span>假设</span><textarea value={strategyForm.thesis} onInput={(event) => setStrategyForm({ ...strategyForm, thesis: (event.target as HTMLTextAreaElement).value })} class="textarea" rows={3} /></label>
          <label class="field span-2"><span>动作</span><textarea value={strategyForm.action} onInput={(event) => setStrategyForm({ ...strategyForm, action: (event.target as HTMLTextAreaElement).value })} class="textarea" rows={3} /></label>
          <label class="field span-2"><span>结果</span><textarea value={strategyForm.result} onInput={(event) => setStrategyForm({ ...strategyForm, result: (event.target as HTMLTextAreaElement).value })} class="textarea" rows={3} /></label>
        </div>}
        {formError && <p class="form-error" role="alert">{formError}</p>}
      </Drawer>

      <Drawer open={readerOpen} title={readerNote?.title || '笔记'} eyebrow="笔记全文" side="center" onClose={() => setReaderOpen(false)} footer={<><button class="button button-secondary" type="button" onClick={() => { if (readerNote) exportNoteMarkdown(readerNote) }}>导出 Markdown</button><button class="button button-primary" type="button" onClick={() => { setReaderOpen(false); if (readerNote) openNote(readerNote) }}>编辑笔记</button></>}>
        {readerNote && <article class="note-reader">
          <div class="note-reader-meta"><time datetime={readerNote.updatedAt.slice(0, 10)}>{readerNote.updatedAt.slice(0, 10)}</time><span class="mono">{readerNote.fundCode || '通用'}</span>{readerNote.tags.map((tag) => <span key={tag} class="badge">{tag}</span>)}</div>
          <MarkdownNote text={readerNote.body} />
        </article>}
      </Drawer>

      <Drawer open={Boolean(deleteTarget)} title="删除记录" eyebrow="不可撤销操作" side="responsive" onClose={() => setDeleteTarget(null)} footer={<><button class="button button-secondary" type="button" onClick={() => setDeleteTarget(null)}>取消</button><button class="button button-danger" type="button" disabled={deleting} onClick={() => void confirmDelete()}>确认删除</button></>}>
        <div class="notice notice-danger">删除后无法在当前设备恢复。需要保留时请先导出备份。</div>
        <p class="confirm-copy">确认删除“{deleteTarget?.title}”？</p>
      </Drawer>
    </div>
  )
}
