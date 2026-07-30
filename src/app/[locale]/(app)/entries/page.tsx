import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { EntryManager } from '@/components/EntryManager'
import { apiFetch } from '@/lib/api'
import type { DayOff, Entry, WorkType, Workplace } from '@/lib/models'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'entries' })
  return { title: t('metaTitle') }
}

export default async function EntriesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'entries' })

  // `Promise.all` chứ không await lần lượt: 2 lời gọi độc lập, chạy tuần tự là
  // cộng dồn latency vô ích.
  const [entries, workTypes, dayOffs, workplaces] = await Promise.all([
    apiFetch<Entry[]>('/entries'),
    apiFetch<WorkType[]>('/work-types'),
    apiFetch<DayOff[]>('/day-offs'),
    apiFetch<Workplace[]>('/workplaces'),
  ])

  // Bo chon khi cham cong chi lay noi CON HOAT DONG (REQ-2.2 — noi da luu tru
  // khong cho gan moi, nhung lich su van giu).
  const activeWorkplaces = workplaces.filter((wp) => !wp.is_archived)

  return (
    <>
      <h1>{t('title')}</h1>
      <p>{t('lead')}</p>
      <EntryManager entries={entries} workTypes={workTypes} dayOffs={dayOffs} workplaces={activeWorkplaces} />
    </>
  )
}
