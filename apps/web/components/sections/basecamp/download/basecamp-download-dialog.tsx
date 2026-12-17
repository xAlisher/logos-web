'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui'
import basecampRelease from '@/lib/data/basecamp-release.snapshot.json' with { type: 'json' }
import {
  BASECAMP_DESKTOP_ONLY_HASH,
  BASECAMP_WHICH_MAC_HASH,
  basecampDownloadKeyForUrl,
  type BasecampDownloadKey,
} from '@/lib/basecamp-download-target'
import { useCopyToClipboard } from '@/lib/use-copy-to-clipboard'

import { FileDetails } from './file-details'
import { InstallSteps } from './install-steps'
import { WhatsNew } from './whats-new'
import { WhichMac } from './which-mac'

type Opened = BasecampDownloadKey | 'mobile' | 'whichMac'

const LINK = 'cursor-pointer underline underline-offset-2'
const TITLE_ID = 'basecamp-download-title'

function DesktopOnly() {
  const t = useTranslations('basecampDownload')
  const { copied, copy } = useCopyToClipboard()

  return (
    <>
      <h2
        id={TITLE_ID}
        className="font-display text-[32px] leading-[1.05] tracking-[-0.9px] text-balance"
      >
        {t('hero.desktopOnly')}
      </h2>
      <p className="text-body-sans text-brand-dark-green/80">
        {t('mobileBody')}
      </p>
      <div>
        <Button
          type="button"
          icon={false}
          className="cursor-pointer"
          onClick={() =>
            copy(`${window.location.origin}${window.location.pathname}`)
          }
        >
          {copied ? t('hero.copied') : t('hero.copyLink')}
        </Button>
      </div>
    </>
  )
}

function Thanks({ file }: { file: BasecampDownloadKey }) {
  const t = useTranslations('basecampDownload')
  const url = basecampRelease.downloads[file]
  const fileName = decodeURIComponent(url.split('/').at(-1)!)

  return (
    <>
      <h2
        id={TITLE_ID}
        className="font-display text-[32px] leading-[1.05] tracking-[-0.9px] text-balance md:text-[40px] md:tracking-[-1.2px]"
      >
        {t('startedHeading')}
      </h2>
      <p className="text-body-sans text-brand-dark-green/80">
        {t.rich('startedRetry', {
          retry: (chunks) => (
            <a href={url} className={LINK}>
              {chunks}
            </a>
          ),
        })}
      </p>

      <InstallSteps selected={file} fileName={fileName} />
      <FileDetails
        selected={file}
        fileName={fileName}
        sha256={basecampRelease.sha256[file]}
        checksumsUrl={basecampRelease.checksumsUrl}
      />
    </>
  )
}

/**
 * Mounted once per page. Any link to a Basecamp release file downloads in
 * place and opens this dialog with what to do next; on phones, install links
 * open it with the desktop-only notice instead, and on a Mac whose chip is
 * unknown it asks which Mac it is first.
 */
export function BasecampDownloadDialog() {
  const t = useTranslations('basecampDownload')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [opened, setOpened] = useState<Opened | null>(null)

  useEffect(() => {
    function onClick(event: MouseEvent): void {
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey
      ) {
        return
      }
      const link = (event.target as Element | null)?.closest?.('a[href]')
      if (!(link instanceof HTMLAnchorElement)) return
      if (link.hash === `#${BASECAMP_DESKTOP_ONLY_HASH}`) {
        event.preventDefault()
        setOpened('mobile')
        return
      }
      if (link.hash === `#${BASECAMP_WHICH_MAC_HASH}`) {
        event.preventDefault()
        setOpened('whichMac')
        return
      }
      const file = basecampDownloadKeyForUrl(link.href)
      if (file) setOpened(file)
    }

    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (opened && !dialog.open) dialog.showModal()
    if (!opened && dialog.open) dialog.close()
  }, [opened])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={TITLE_ID}
      onClose={() => setOpened(null)}
      // The dialog itself is only hit outside its content, on the backdrop.
      onClick={(event) => {
        if (event.target === event.currentTarget) dialogRef.current?.close()
      }}
      className={`m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] ${opened === 'whichMac' ? 'max-w-[520px]' : 'max-w-[720px]'} overflow-hidden rounded-xl bg-brand-off-white p-0 text-brand-dark-green backdrop:bg-brand-dark-green/60`}
    >
      {opened ? (
        // The dialog clips to its rounded corners; this layer scrolls, so the
        // scrollbar is clipped with them.
        <div className="flex max-h-[calc(100dvh-32px)] flex-col gap-6 overflow-y-auto p-5 md:p-8">
          <div className="flex items-center justify-between gap-4">
            <p className="text-eyebrow text-brand-dark-green/70">
              {t('eyebrow', { version: basecampRelease.tag })}
            </p>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="cursor-pointer rounded border border-brand-dark-green/40 px-3 py-1 font-mono text-[11px] leading-4 uppercase transition-colors hover:bg-brand-dark-green hover:text-brand-off-white"
            >
              {t('close')}
            </button>
          </div>
          {opened === 'whichMac' ? (
            <WhichMac titleId={TITLE_ID} />
          ) : (
            <>
              {opened === 'mobile' ? <DesktopOnly /> : <Thanks file={opened} />}
              <WhatsNew
                version={basecampRelease.tag}
                items={basecampRelease.whatsNew}
                notesUrl={basecampRelease.notesUrl}
              />
            </>
          )}
        </div>
      ) : null}
    </dialog>
  )
}
