import type { ComponentChildren } from 'preact'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type SensorDescriptor,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { formatNumber } from '@/shared/lib/format'
import type { WatchItem } from '@/types/local'
import { Icon } from '../components/icon'

interface WatchlistSortableProps {
  items: WatchItem[]
  fundName: (code: string) => string
  onEdit: (item: WatchItem) => void
  onDelete: (item: WatchItem) => void
  onReorder: (orderedIds: string[]) => void
}

function DndBridge(props: { sensors: SensorDescriptor<any>[]; onDragEnd: (event: DragEndEvent) => void; children: ComponentChildren }) {
  return (
    <DndContext collisionDetection={closestCenter} sensors={props.sensors} onDragEnd={props.onDragEnd}>
      {props.children as never}
    </DndContext>
  )
}

function SortableBridge(props: { items: string[]; children: ComponentChildren }) {
  return (
    <SortableContext items={props.items} strategy={rectSortingStrategy}>
      {props.children as never}
    </SortableContext>
  )
}

function SortableCard(props: { item: WatchItem; fundName: (code: string) => string; onEdit: (item: WatchItem) => void; onDelete: (item: WatchItem) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.item.id })
  return (
    <article
      ref={setNodeRef}
      class={`research-card ${isDragging ? 'is-dragging' : ''}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <div class="research-card-head">
        <div><span class="eyebrow">{props.item.code}</span><h3>{props.fundName(props.item.code)}</h3></div>
        <div class="row-actions">
          <button
            class="icon-button drag-handle"
            type="button"
            aria-label="拖拽排序"
            {...(attributes as unknown as Record<string, unknown>)}
            {...(listeners as unknown as Record<string, unknown>)}
          ><Icon name="grip" size={14} /></button>
          <button class="icon-button" type="button" aria-label="编辑观察项" onClick={() => props.onEdit(props.item)}>✎</button>
          <button class="icon-button" type="button" aria-label="删除观察项" onClick={() => props.onDelete(props.item)}>×</button>
        </div>
      </div>
      <p>{props.item.thesis || '暂未填写观察逻辑。'}</p>
      <div class="tag-row">{props.item.targetPrice != null && <span class="badge">目标价 {formatNumber(props.item.targetPrice, 4)}</span>}</div>
    </article>
  )
}

export function WatchlistSortable(props: WatchlistSortableProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function handleDragEnd(event: DragEndEvent): void {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const ids = props.items.map((item) => item.id)
    const oldIndex = ids.indexOf(String(active.id))
    const newIndex = ids.indexOf(String(over.id))
    if (oldIndex < 0 || newIndex < 0) return
    props.onReorder(arrayMove(ids, oldIndex, newIndex))
  }

  return (
    <DndBridge sensors={sensors} onDragEnd={handleDragEnd}>
      <SortableBridge items={props.items.map((item) => item.id)}>
        <div class="research-card-grid">
          {props.items.map((item) => (
            <SortableCard key={item.id} item={item} fundName={props.fundName} onEdit={props.onEdit} onDelete={props.onDelete} />
          ))}
        </div>
      </SortableBridge>
    </DndBridge>
  )
}
