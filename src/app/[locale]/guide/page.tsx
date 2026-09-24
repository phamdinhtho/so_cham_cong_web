import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'
import { DocShell, type TocItem } from '@/components/DocShell'
import { Hero } from '@/components/Hero'
import { IconCompass, IconInfo, IconSmartphone, IconUsers } from '@/components/icons'
import { publicPageMetadata } from '@/lib/seo'
import doc from '@/styles/doc.module.css'
import s from './guide.module.css'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const g = await getTranslations({ locale, namespace: 'guide' })
  const common = await getTranslations({ locale, namespace: 'common' })
  return publicPageMetadata({
    locale,
    path: '/guide',
    title: g('metaTitle'),
    description: g('metaDescription'),
    siteName: common('brand'),
  })
}

export const dynamic = 'error'

const b = (chunks: ReactNode) => <b>{chunks}</b>

/** Ảnh trong một bước. `kind` quyết định khung: dựng đứng (app) hay rộng (web). */
interface Shot {
  file: string
  w: number
  h: number
  kind: 'phone' | 'wide'
  /**
   * Ảnh chụp toàn trang web có cái cao tới 5012px. `tall` cho nó cuộn trong
   * khung riêng thay vì đẩy bước kế tiếp xuống năm màn hình.
   */
  tall?: boolean
}

/**
 * Cấu hình từng bước. Nội dung chữ nằm ở `messages/*.json` (khoá `guide.sNxxx`),
 * ở đây chỉ khai **thứ tự** và **ảnh** — hai thứ không dịch được.
 *
 * 📌 Thứ tự là trình tự THẬT: chưa đặt kỳ lương (bước 2) thì không chốt lương
 * (bước 14) được. Vì vậy số bước có nghĩa, không phải hoa văn.
 */
const PHASES: { key: string; id: string; steps: { n: number; tags: ('app' | 'web')[]; shots: Shot[] }[] }[] = [
  {
    key: 'Setup',
    id: 'dung-doanh-nghiep',
    steps: [
      {
        n: 1,
        tags: ['web', 'app'],
        shots: [
          { file: 'web-08-create-org-business-type', w: 1040, h: 1060, kind: 'wide' },
          { file: 'app-14-create-org', w: 540, h: 1200, kind: 'phone' },
        ],
      },
      {
        n: 2,
        tags: ['app', 'web'],
        shots: [
          { file: 'app-02-org-setup', w: 540, h: 1200, kind: 'phone' },
          { file: 'app-03-org-setup-2', w: 540, h: 1200, kind: 'phone' },
        ],
      },
      { n: 3, tags: ['web', 'app'], shots: [{ file: 'web-02-settings', w: 1040, h: 1277, kind: 'wide', tall: true }] },
      {
        n: 4,
        tags: ['web'],
        shots: [
          { file: 'web-11-rate-scheme', w: 1040, h: 1135, kind: 'wide' },
          { file: 'web-12-calendar', w: 1040, h: 1737, kind: 'wide', tall: true },
        ],
      },
      {
        n: 5,
        tags: ['app', 'web'],
        shots: [
          { file: 'app-05-allowances', w: 540, h: 1200, kind: 'phone' },
          { file: 'app-06-allowance-add', w: 540, h: 1200, kind: 'phone' },
        ],
      },
      { n: 6, tags: ['web', 'app'], shots: [{ file: 'web-01-org', w: 1040, h: 699, kind: 'wide' }] },
      {
        n: 7,
        tags: ['app', 'web'],
        shots: [
          { file: 'app-08-member-salary', w: 540, h: 1200, kind: 'phone' },
          { file: 'app-10-salary-monthly', w: 540, h: 1200, kind: 'phone' },
        ],
      },
    ],
  },
  {
    key: 'Daily',
    id: 'hang-ngay',
    steps: [
      {
        n: 8,
        tags: ['app'],
        shots: [
          { file: 'app-12-qr-scan', w: 540, h: 1200, kind: 'phone' },
          { file: 'app-13-qr-permission', w: 540, h: 1200, kind: 'phone' },
        ],
      },
      {
        n: 9,
        tags: ['app', 'web'],
        shots: [
          { file: 'app-07-team', w: 540, h: 1200, kind: 'phone' },
          { file: 'web-03-entries', w: 1040, h: 1877, kind: 'wide', tall: true },
        ],
      },
      { n: 10, tags: ['app', 'web'], shots: [] },
      { n: 11, tags: ['app', 'web'], shots: [] },
    ],
  },
  {
    key: 'Period',
    id: 'cuoi-ky',
    steps: [
      { n: 12, tags: ['web'], shots: [{ file: 'web-04-overview', w: 1040, h: 699, kind: 'wide' }] },
      { n: 13, tags: ['web', 'app'], shots: [{ file: 'web-05-reconcile', w: 1040, h: 699, kind: 'wide' }] },
      { n: 14, tags: ['web'], shots: [] },
      { n: 15, tags: ['web'], shots: [{ file: 'web-06-payroll', w: 1040, h: 699, kind: 'wide' }] },
      {
        n: 16,
        tags: ['web'],
        shots: [
          { file: 'web-07-timesheet-print', w: 1040, h: 1248, kind: 'wide', tall: true },
          { file: 'web-09-slip', w: 1040, h: 699, kind: 'wide' },
        ],
      },
    ],
  },
]

/** Bước 9 và 11 cố ý không có ghi chú — xem chỗ dùng ở dưới. */
const NO_NOTE = new Set([9, 11])

const WHERE_ROWS = [
  { key: 'R1', app: 'strong', web: 'yes' },
  { key: 'R2', app: 'strong', web: 'yes' },
  { key: 'R3', app: 'onlyApp', web: 'dash' },
  { key: 'R4', app: 'dash', web: 'onlyWeb' },
  { key: 'R5', app: 'yes', web: 'yes' },
  { key: 'R6', app: 'yes', web: 'yes' },
  { key: 'R7', app: 'yes', web: 'yes' },
  { key: 'R8', app: 'yes', web: 'yes' },
  { key: 'R9', app: 'view', web: 'strongWeb' },
  { key: 'R10', app: 'dash', web: 'strongWeb' },
  { key: 'R11', app: 'yes', web: 'strongWeb' },
  { key: 'R12', app: 'dash', web: 'strongWeb' },
  { key: 'R13', app: 'dash', web: 'onlyWeb' },
] as const

export default async function GuidePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  setRequestLocale(locale)

  const g = await getTranslations({ locale, namespace: 'guide' })

  const TOC: TocItem[] = [
    { id: 'dung-doanh-nghiep', label: g('tocSetup') },
    { id: 'hang-ngay', label: g('tocDaily') },
    { id: 'cuoi-ky', label: g('tocPeriod') },
    { id: 'lam-o-dau', label: g('tocWhere') },
    { id: 'nen-biet', label: g('tocKnow') },
  ]

  /** Ô trong bảng "làm ở app hay web" — gom về một chỗ để vi/en không lệch. */
  const cell = (kind: string) => {
    switch (kind) {
      case 'strong':
        return <strong>{g('whereColApp')}</strong>
      case 'strongWeb':
        return <strong>{g('whereColWeb')}</strong>
      case 'onlyApp':
        return <strong>{g('whereOnlyApp')}</strong>
      case 'onlyWeb':
        return <strong>{g('whereOnlyWeb')}</strong>
      case 'view':
        return g('whereView')
      case 'dash':
        return '—'
      default:
        return g('s6Yes')
    }
  }

  const shots = (step: { n: number; shots: Shot[] }) =>
    step.shots.length === 0 ? null : (
      <div className={s.shots}>
        {step.shots.map((shot, i) => {
          const capKey = i === 0 ? `s${step.n}Cap` : `s${step.n}Cap${i + 1}`
          const altKey = i === 0 ? `s${step.n}Alt` : `s${step.n}Alt${i + 1}`
          return (
            <figure key={shot.file} className={shot.kind === 'phone' ? s.phone : s.wide}>
              <div className={shot.tall ? s.tall : undefined}>
                {/* eslint-disable-next-line @next/next/no-img-element -- ảnh tĩnh trong public/, không cần tối ưu runtime; width/height đặt sẵn nên không có layout shift */}
                <img
                  src={`/guide/${shot.file}.webp`}
                  alt={g(altKey)}
                  width={shot.w}
                  height={shot.h}
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <figcaption>{g.rich(capKey, { b })}</figcaption>
            </figure>
          )
        })}
      </div>
    )

  return (
    <DocShell
      current="guide"
      subtitle={g('title')}
      toc={TOC}
      hero={
        <Hero
          badge={{ icon: <IconCompass />, label: g('badge') }}
          title={g('title')}
          lead={g.rich('lead', { b })}
          meta={[g.rich('metaAudience', { b }), g.rich('metaShots', { b })]}
        />
      }
    >
      {PHASES.map((phase, pi) => (
        <section className={doc.sec} id={phase.id} key={phase.id}>
          <h2>
            <span className={doc.num}>{pi + 1}</span>
            {g(`phase${phase.key}Heading`)}
          </h2>
          <p>{g(`phase${phase.key}Intro`)}</p>

          {phase.steps.map((step) => (
            <div key={step.n}>
              <div className={s.stepHead}>
                <span className={s.stepNum}>{g('stepLabel', { n: step.n })}</span>
                <h3>{g(`s${step.n}Title`)}</h3>
                {step.tags.map((tag) => (
                  <span
                    key={tag}
                    className={`${s.tag} ${tag === 'app' ? s.tagApp : ''}`}
                  >
                    {tag === 'app' ? g('tagApp') : g('tagWeb')}
                  </span>
                ))}
              </div>
              <p>{g.rich(`s${step.n}Body`, { b })}</p>

              {/* Bước 6 có đoạn thứ hai: sửa sai sau khi đã thêm người. Tách khỏi
                  `s6Body` vì đoạn đó nói "thêm thế nào", còn đoạn này nói "lỡ sai
                  thì sao" — gộp lại thành một khối 700 chữ thì không ai đọc hết. */}
              {step.n === 6 && <p>{g.rich('s6Body2', { b })}</p>}

              {/* Bảng vai trò chỉ có ở bước 6 — nó là thứ người đọc quay lại tra
                  nhiều nhất, nên đặt ngay tại bước thêm người thay vì cuối trang. */}
              {step.n === 6 && (
                <>
                  <h4>{g('s6RolesHeading')}</h4>
                  <table className={doc.data}>
                    <tbody>
                      <tr>
                        <th>{g('s6ColRole')}</th>
                        <th>{g('s6ColEntries')}</th>
                        <th>{g('s6ColMoney')}</th>
                        <th>{g('s6ColPeople')}</th>
                      </tr>
                      <tr>
                        <td>
                          <strong>{g('s6RoleOwner')}</strong>
                        </td>
                        <td>{g('s6Yes')}</td>
                        <td>{g('s6Yes')}</td>
                        <td>{g('s6Yes')}</td>
                      </tr>
                      <tr>
                        <td>
                          <strong>{g('s6RoleManager')}</strong>
                        </td>
                        <td>{g('s6Yes')}</td>
                        <td>
                          <strong>{g('s6No')}</strong>
                        </td>
                        <td>{g('s6Partial')}</td>
                      </tr>
                      <tr>
                        <td>
                          <strong>{g('s6RoleAccountant')}</strong>
                        </td>
                        <td>{g('s6No')}</td>
                        <td>{g('s6Yes')}</td>
                        <td>{g('s6No')}</td>
                      </tr>
                      <tr>
                        <td>
                          <strong>{g('s6RoleMember')}</strong>
                        </td>
                        <td>{g('s6Own')}</td>
                        <td>{g('s6Own')}</td>
                        <td>{g('s6No')}</td>
                      </tr>
                    </tbody>
                  </table>
                </>
              )}

              {shots(step)}

              {/* Khai tường minh bước nào KHÔNG có ghi chú, thay vì hỏi
                  `g.has()` — danh sách này là hợp đồng với `messages/*.json`,
                  và kiểm tra 5 của `check:messages` bỏ qua khoá dạng template
                  literal nên không có lớp nào bắt hộ. */}
              {!NO_NOTE.has(step.n) && (
                <div className={doc.callout}>
                  <span>
                    <IconInfo />
                  </span>
                  <span>{g.rich(`s${step.n}Note`, { b })}</span>
                </div>
              )}
            </div>
          ))}
        </section>
      ))}

      <section className={doc.sec} id="lam-o-dau">
        <h2>
          <span className={doc.num}>4</span>
          {g('whereHeading')}
        </h2>
        <p>{g('whereIntro')}</p>
        <table className={doc.data}>
          <tbody>
            <tr>
              <th>{g('whereColTask')}</th>
              <th>{g('whereColApp')}</th>
              <th>{g('whereColWeb')}</th>
            </tr>
            {WHERE_ROWS.map((row) => (
              <tr key={row.key}>
                <td>{g(`where${row.key}`)}</td>
                <td>{cell(row.app)}</td>
                <td>{cell(row.web)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className={s.shots}>
          <figure className={s.phone}>
            {/* eslint-disable-next-line @next/next/no-img-element -- xem ghi chú ở `shots` */}
            <img
              src="/guide/app-01-settings-org.webp"
              alt={g('whereAlt')}
              width={540}
              height={1200}
              loading="lazy"
              decoding="async"
            />
            <figcaption>{g('whereCap')}</figcaption>
          </figure>
        </div>
        <div className={doc.callout}>
          <span>
            <IconSmartphone />
          </span>
          <span>{g.rich('whereNote', { b })}</span>
        </div>
      </section>

      <section className={doc.sec} id="nen-biet">
        <h2>
          <span className={doc.num}>5</span>
          {g('knowHeading')}
        </h2>
        {/* Bốn điểm này là bốn câu độc lập, không phải thẻ + callout —
            mỗi câu đã tự mở đầu bằng phần in đậm nên không cần tiêu đề riêng.
            Bọc chúng vào minicard sẽ phải bịa ra bốn cái tiêu đề. Điểm 4 là hạn
            chế đã biết (F-005, chốt 05/09 không chặn v2.0.0) — gỡ khi v2.1 có nghỉ giữa ca. */}
        <ul>
          <li>{g.rich('know1', { b })}</li>
          <li>{g.rich('know2', { b })}</li>
          <li>{g.rich('know3', { b })}</li>
          <li>{g.rich('know4', { b })}</li>
        </ul>
        <div className={doc.callout}>
          <span>
            <IconUsers />
          </span>
          <span>{g.rich('personalNote', { b })}</span>
        </div>
      </section>
    </DocShell>
  )
}
