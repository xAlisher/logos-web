'use client'

import { useTranslations } from 'next-intl'

import { useCopyToClipboard } from '@/lib/use-copy-to-clipboard'

/** One copyable line: a shell command or a checksum. */
export function Command({ value, label }: { value: string; label?: string }) {
  const t = useTranslations('basecampDownload.file')
  const { copied, copy } = useCopyToClipboard()

  return (
    <div className="flex items-start gap-3 rounded border border-brand-dark-green/20 bg-white py-2 pr-2 pl-3">
      <code className="min-w-0 flex-1 py-1 font-mono text-[13px] leading-[1.5] whitespace-pre-wrap wrap-anywhere">
        {value}
      </code>
      <button
        type="button"
        onClick={() => copy(value)}
        aria-label={t('copyLabel', { what: label ?? value })}
        className="shrink-0 cursor-pointer rounded border border-brand-dark-green/40 px-2 py-1 font-mono text-[11px] leading-4 uppercase transition-colors hover:bg-brand-dark-green hover:text-brand-off-white"
      >
        {copied ? t('copied') : t('copy')}
      </button>
    </div>
  )
}
