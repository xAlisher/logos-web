import { useTranslations } from 'next-intl'

import { EXTERNAL_URLS } from '@/constants/routes'

const LINK = 'cursor-pointer underline underline-offset-2'

export function WhatsNew({
  version,
  items,
  notesUrl,
}: {
  version: string
  items: readonly string[]
  notesUrl: string
}) {
  const t = useTranslations('basecampDownload.whatsNew')

  return (
    <section className="flex flex-col gap-4 border-t border-brand-dark-green/20 pt-8">
      <h2 className="text-h3-sans">{t('heading', { version })}</h2>
      {items.length > 0 ? (
        <ul className="flex list-disc flex-col gap-2 pl-5 text-body-sans">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}
      <p className="flex flex-wrap gap-x-4 gap-y-2 text-body-sans">
        <a
          href={notesUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={LINK}
        >
          {t('notes')}
        </a>
        <a
          href={EXTERNAL_URLS.basecampInstallGuide}
          target="_blank"
          rel="noopener noreferrer"
          className={LINK}
        >
          {t('guide')}
        </a>
      </p>
    </section>
  )
}
