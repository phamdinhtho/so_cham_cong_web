import Link from 'next/link'
import type { ReactNode } from 'react'
import { BackToTop } from '@/components/BackToTop'
import { Footer } from '@/components/Footer'
import { Hero } from '@/components/Hero'
import { IconArrowRight, IconDoc, IconLock, IconTrash } from '@/components/icons'
import { T } from '@/components/T'
import { TopBar } from '@/components/TopBar'
import s from '@/styles/home.module.css'

interface DocCard {
  href: string
  icon: ReactNode
  title: { vi: string; en: string }
  desc: { vi: string; en: string }
}

const CARDS: DocCard[] = [
  {
    href: '/privacy',
    icon: <IconLock />,
    title: { vi: 'Chính sách quyền riêng tư', en: 'Privacy Policy' },
    desc: {
      vi: 'Dữ liệu nào được thu thập, vì sao, và cách bạn kiểm soát dữ liệu của mình.',
      en: 'What data is collected, why, and how you stay in control of it.',
    },
  },
  {
    href: '/terms',
    icon: <IconDoc />,
    title: { vi: 'Điều khoản sử dụng', en: 'Terms of Use' },
    desc: {
      vi: 'Các điều khoản ràng buộc khi bạn tạo tài khoản hoặc sử dụng ứng dụng.',
      en: 'The binding terms that apply when you create an account or use the app.',
    },
  },
  {
    href: '/delete-account',
    icon: <IconTrash />,
    title: { vi: 'Yêu cầu xoá tài khoản', en: 'Request Account Deletion' },
    desc: {
      vi: 'Cách xoá tài khoản và dữ liệu trên máy chủ, kể cả khi không còn cài ứng dụng.',
      en: 'How to delete your account and server-side data, even without the app installed.',
    },
  },
]

export default function HomePage() {
  return (
    <>
      <TopBar
        current="home"
        subtitle={{ vi: 'Pháp lý & quyền riêng tư', en: 'Legal & privacy' }}
      />

      <div id="top" />
      <Hero
        badge={{
          icon: <IconLock />,
          vi: 'Minh bạch dữ liệu người dùng',
          en: 'User data transparency',
        }}
        title={{
          vi: 'Tài liệu pháp lý của Sổ Chấm Công',
          en: 'Sổ Chấm Công legal documents',
        }}
        lead={{
          vi: 'Sổ Chấm Công là ứng dụng chấm công cá nhân, ưu tiên hoạt động ngoại tuyến. Trang này tập hợp toàn bộ tài liệu pháp lý của ứng dụng — chọn một mục bên dưới.',
          en: "Sổ Chấm Công is a personal attendance-tracking app that's offline-first by design. This page gathers all of the app's legal documents — pick one below.",
        }}
      />

      <div className={s.linkgrid}>
        {CARDS.map((card) => (
          <Link key={card.href} className={s.linkcard} href={card.href}>
            <span className={s.linkcardIcon}>{card.icon}</span>
            <T as="h3" vi={card.title.vi} en={card.title.en} />
            <T as="p" vi={card.desc.vi} en={card.desc.en} />
            <span className={s.linkcardArrow}>
              <T vi="Xem chi tiết" en="Read more" />
              <IconArrowRight className={s.arrowIcon} />
            </span>
          </Link>
        ))}
      </div>

      <Footer />
      <BackToTop />
    </>
  )
}
