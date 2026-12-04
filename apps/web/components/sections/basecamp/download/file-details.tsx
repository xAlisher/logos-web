'use client'

import { useTranslations } from 'next-intl'

import {
  BASECAMP_DOWNLOAD_PLATFORM,
  type BasecampDownloadKey,
} from '@/lib/basecamp-download-target'

import { Command } from './command'

export const VERIFY_ID = 'basecamp-verify'

/** Opens the verify section and brings it into view (from a step's link). */
export function openVerify(): void {
  const details = document.getElementById(VERIFY_ID)
  if (!(details instanceof HTMLDetailsElement)) return
  details.open = true
  details.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}

/** One command per OS, from the install guide. */
function verifyCommand(key: BasecampDownloadKey, fileName: string): string {
  switch (BASECAMP_DOWNLOAD_PLATFORM[key]) {
    case 'linux':
      return 'cd ~/Downloads && sha256sum -c SHA256SUMS.txt --ignore-missing'
    case 'macos':
      return `shasum -a 256 ~/Downloads/${fileName}`
    case 'windows':
      return `Get-FileHash $HOME\\Downloads\\${fileName}`
  }
}

export function FileDetails({
  selected,
  fileName,
  sha256,
  checksumsUrl,
}: {
  selected: BasecampDownloadKey
  fileName: string
  sha256: string
  checksumsUrl: string
}) {
  const t = useTranslations('basecampDownload.file')
  const platform = BASECAMP_DOWNLOAD_PLATFORM[selected]

  return (
    <details id={VERIFY_ID} className="text-body-sans">
      <summary className="cursor-pointer text-brand-dark-green/80 underline underline-offset-2">
        {t('verify')}
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        <p className="text-mono-s text-brand-dark-green/70 wrap-anywhere">
          {fileName} · SHA-256
        </p>
        <Command value={sha256} label="SHA-256" />
        <p className="text-brand-dark-green/80">
          {platform === 'linux'
            ? t.rich('verifyLinux', {
                sums: (chunks) => (
                  <a
                    href={checksumsUrl}
                    className="cursor-pointer underline underline-offset-2"
                  >
                    {chunks}
                  </a>
                ),
              })
            : platform === 'macos'
              ? t('verifyMacos')
              : t('verifyWindows')}
        </p>
        <Command value={verifyCommand(selected, fileName)} />
      </div>
    </details>
  )
}
