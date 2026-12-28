import { useDropzone } from 'react-dropzone'

interface RestoreButtonProps {
  onFile: (file: File) => Promise<void> | void
  label?: string
}

export function RestoreButton({ onFile, label = '恢复' }: RestoreButtonProps) {
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { 'application/json': ['.json'] },
    multiple: false,
    maxFiles: 1,
    onDrop: (files) => {
      const file = files[0]
      if (file) void onFile(file)
    },
  })

  return (
    <div
      {...(getRootProps() as Record<string, unknown>)}
      class={`button button-secondary restore-drop ${isDragActive ? 'is-drag-active' : ''}`}
      aria-label="选择或拖入本地备份文件"
    >
      <input {...(getInputProps() as Record<string, unknown>)} />
      {label}
    </div>
  )
}
