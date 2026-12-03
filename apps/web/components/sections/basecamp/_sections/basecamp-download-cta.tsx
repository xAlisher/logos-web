'use client'

import { useTranslations } from 'next-intl'

import type { CTA } from '@repo/content/schemas'

import { Button } from '@/components/ui'
import { EXTERNAL_URLS, ROUTES } from '@/constants/routes'
import basecampRelease from '@/lib/data/basecamp-release.snapshot.json' with { type: 'json' }
import { formatDateLong } from '@/lib/dates'
import {
  useBasecampClient,
  useBasecampInstallLink,
} from '@/lib/use-basecamp-install-link'
import { useCopyToClipboard } from '@/lib/use-copy-to-clipboard'

interface BasecampDownloadCtaProps {
  cta: CTA
  className?: string
  /** Stable Umami event name; the tracker falls back to the label. */
  eventName?: string
}

/**
 * "Download for <OS>": downloads the file for the visitor's OS, and the
 * download dialog opens with what to do next. Phones get a copy-link button.
 */
export function BasecampDownloadCta({
  cta,
  className,
  eventName,
}: BasecampDownloadCtaProps) {
  const t = useTranslations('basecampDownload')
  const client = useBasecampClient()
  const link = useBasecampInstallLink(cta)
  const { copied, copy } = useCopyToClipboard()

  if (client?.mobile) {
    return (
      <Button
        type="button"
        icon={false}
        onClick={() =>
          copy(`${window.location.origin}${window.location.pathname}`)
        }
        className={className}
        data-umami-event-name="Copy Basecamp download link"
      >
        {copied ? t('hero.copied') : t('hero.copyLink')}
      </Button>
    )
  }

  const label =
    client && client.platform !== 'unknown'
      ? t('hero.downloadFor', { os: t(`os.${client.platform}`) })
      : cta.label

  return (
    <Button {...link} className={className} data-umami-event-name={eventName}>
      {label}
    </Button>
  )
}

/** Version, release date and links under the download button. */
export function BasecampReleaseLine({ className }: { className?: string }) {
  const t = useTranslations('basecampDownload')
  const client = useBasecampClient()

  if (client?.mobile) {
    return <p className={className}>{t('hero.desktopOnly')}</p>
  }

  return (
    <p className={className}>
      <span className="whitespace-nowrap">
        {t('hero.version', { version: basecampRelease.tag })}
      </span>{' '}
      ·{' '}
      <span className="whitespace-nowrap">
        {formatDateLong(basecampRelease.publishedAt)}
      </span>{' '}
      ·{' '}
      <a
        href={EXTERNAL_URLS.basecampReleaseNotes}
        target="_blank"
        rel="noopener noreferrer"
        className="cursor-pointer whitespace-nowrap underline underline-offset-2"
      >
        {t('hero.releaseNotes')}
      </a>{' '}
      ·{' '}
      <a
        href={`${ROUTES.basecamp}#get-started`}
        className="cursor-pointer whitespace-nowrap underline underline-offset-2"
      >
        {t('hero.otherPlatforms')}
      </a>
    </p>
  )
}
