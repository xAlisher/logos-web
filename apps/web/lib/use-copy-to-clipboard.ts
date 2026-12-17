'use client'

import { useState } from 'react'

const COPIED_FOR_MS = 1800

/** Copies text and reports `copied` for a moment so the label can confirm it. */
export function useCopyToClipboard(): {
  copied: boolean
  copy: (text: string) => void
} {
  const [copied, setCopied] = useState(false)

  function copy(text: string): void {
    navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), COPIED_FOR_MS)
      },
      () => setCopied(false)
    )
  }

  return { copied, copy }
}
