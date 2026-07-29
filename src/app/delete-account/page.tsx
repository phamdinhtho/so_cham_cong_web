import type { Metadata } from 'next'
import Link from 'next/link'
import { DocShell, type TocItem } from '@/components/DocShell'
import { Hero } from '@/components/Hero'
import { IconTrash } from '@/components/icons'
import { T } from '@/components/T'
import { CONTACT_EMAIL } from '@/lib/nav'
import s from '@/styles/doc.module.css'

export const metadata: Metadata = {
  title: 'Yêu cầu xoá tài khoản',
  description:
    'Cách yêu cầu xoá tài khoản và dữ liệu trên máy chủ của ứng dụng Sổ Chấm Công, có hoặc không cần cài đặt ứng dụng.',
}

const TOC: TocItem[] = [
  { id: 'ap-dung-cho-ai', vi: 'Áp dụng cho ai', en: 'Who this applies to' },
  { id: 'trong-ung-dung', vi: 'Cách 1 — Ngay trong ứng dụng', en: 'Option 1 — In the app' },
  { id: 'khong-can-app', vi: 'Cách 2 — Không cần cài app', en: 'Option 2 — Without the app' },
  { id: 'du-lieu-xoa', vi: 'Dữ liệu nào bị xoá', en: 'What gets deleted' },
  { id: 'thoi-gian', vi: 'Thời gian xử lý', en: 'Processing time' },
]

const MAILTO = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
  'Yêu cầu xoá tài khoản Sổ Chấm Công',
)}`

export default function DeleteAccountPage() {
  return (
    <DocShell
      current="delete-account"
      subtitle={{ vi: 'Yêu cầu xoá tài khoản', en: 'Request Account Deletion' }}
      toc={TOC}
      hero={
        <Hero
          badge={{
            icon: <IconTrash />,
            vi: 'Xoá tài khoản & dữ liệu',
            en: 'Account & data deletion',
          }}
          title={{ vi: 'Yêu cầu xoá tài khoản', en: 'Request Account Deletion' }}
          lead={{
            vi: 'Trang này hướng dẫn cách xoá tài khoản Sổ Chấm Công và dữ liệu liên quan trên máy chủ — kể cả khi bạn không còn cài ứng dụng.',
            en: 'This page explains how to delete your Sổ Chấm Công account and related server-side data — even if you no longer have the app installed.',
          }}
        />
      }
    >
      <section className={s.sec} id="ap-dung-cho-ai">
        <h2>
          <span className={s.num}>1</span>
          <T vi="Áp dụng cho ai" en="Who this applies to" />
        </h2>
        <T
          as="p"
          vi={
            <>
              Mục này chỉ áp dụng nếu bạn đã <b>đăng nhập/đăng ký tài khoản</b> (đồng bộ trực tuyến)
              trong Sổ Chấm Công. Nếu bạn chỉ dùng chế độ Cá nhân ngoại tuyến và chưa từng đăng nhập,
              không có tài khoản nào tồn tại trên máy chủ — toàn bộ dữ liệu chỉ nằm trên thiết bị của
              bạn, và gỡ ứng dụng (hoặc xoá dữ liệu ứng dụng trong Cài đặt hệ điều hành) sẽ xoá hết.
            </>
          }
          en={
            <>
              This section only applies if you have <b>signed in / registered an account</b> (online
              sync) in Sổ Chấm Công. If you only use offline Personal mode and have never signed in,
              no server-side account exists — all your data lives solely on your device, and
              uninstalling the app (or clearing app data in OS settings) removes everything.
            </>
          }
        />
      </section>

      <section className={s.sec} id="trong-ung-dung">
        <h2>
          <span className={s.num}>2</span>
          <T vi="Cách 1 — Ngay trong ứng dụng" en="Option 1 — In the app" />
        </h2>
        <ol className={s.steps}>
          <li>
            <T as="b" vi="Mở Cài đặt" en="Open Settings" />
            <br />
            <T
              as="span"
              className={s.muted}
              vi="Cuộn xuống cuối màn hình Cài đặt, dưới mục Dữ liệu."
              en="Scroll to the bottom of the Settings screen, below the Data section."
            />
          </li>
          <li>
            <T as="b" vi={'Chọn "Xoá tài khoản"'} en={'Tap "Delete account"'} />
            <br />
            <T
              as="span"
              className={s.muted}
              vi="Nhập lại mật khẩu để xác nhận danh tính."
              en="Re-enter your password to confirm your identity."
            />
          </li>
          <li>
            <T
              as="b"
              vi="Yêu cầu được ghi nhận với 30 ngày ân hạn"
              en="Your request is recorded with a 30-day grace period"
            />
            <br />
            <T
              as="span"
              className={s.muted}
              vi={'Trong 30 ngày này bạn có thể huỷ yêu cầu bất kỳ lúc nào bằng nút "Huỷ yêu cầu xoá" ngay tại vị trí đó, hoặc bằng đường link huỷ trong email xác nhận.'}
              en={'During these 30 days you can cancel anytime with the "Cancel deletion request" button in the same spot, or via the cancel link in the confirmation email.'}
            />
          </li>
        </ol>
      </section>

      <section className={s.sec} id="khong-can-app">
        <h2>
          <span className={s.num}>3</span>
          <T
            vi="Cách 2 — Không cần cài đặt ứng dụng"
            en="Option 2 — Without the app installed"
          />
        </h2>
        <T
          as="p"
          vi="Nếu bạn đã gỡ ứng dụng, không thể đăng nhập, hoặc muốn yêu cầu thay mặt người khác (ví dụ tài khoản của người thân), hãy gửi email theo mẫu dưới đây. Chúng tôi sẽ xác minh và xử lý thủ công."
          en="If you've uninstalled the app, can't sign in, or need to request deletion on someone else's behalf (e.g. a family member's account), email us using the template below. We'll verify and process the request manually."
        />
        <div className={s.contactCard}>
          <div>
            <T
              as="h3"
              vi="Gửi email yêu cầu xoá tài khoản"
              en="Email an account-deletion request"
            />
            <T
              as="p"
              vi={'Tiêu đề: "Yêu cầu xoá tài khoản Sổ Chấm Công". Nội dung: tên đăng nhập hoặc email/số điện thoại đã đăng ký, để chúng tôi xác minh và xử lý.'}
              en={'Subject: "Sổ Chấm Công account deletion request". Body: your username or the email/phone number your account was registered with, so we can verify and process it.'}
            />
          </div>
          <a className={s.btn} href={MAILTO}>
            {CONTACT_EMAIL}
          </a>
        </div>
      </section>

      <section className={s.sec} id="du-lieu-xoa">
        <h2>
          <span className={s.num}>4</span>
          <T vi="Dữ liệu nào bị xoá" en="What gets deleted" />
        </h2>
        <ul>
          <T
            as="li"
            vi={
              <>
                <b>Trên máy chủ:</b> thông tin tài khoản (email, tên đăng nhập, số điện thoại) được
                ẩn danh hoá, hồ sơ được xoá; dữ liệu chấm công/loại công/phụ cấp đã đồng bộ bị xoá
                vĩnh viễn sau khi yêu cầu được xác nhận.
              </>
            }
            en={
              <>
                <b>On the server:</b> account info (email, username, phone) is anonymized and the
                profile cleared; synced work-log/work-type/allowance data is permanently deleted once
                the request is confirmed.
              </>
            }
          />
          <T
            as="li"
            vi={
              <>
                <b>Trên thiết bị:</b> việc xoá tài khoản trên máy chủ <b>không</b> tự động xoá dữ
                liệu cục bộ trên điện thoại của bạn — hãy gỡ ứng dụng hoặc xoá dữ liệu ứng dụng
                trong Cài đặt hệ điều hành nếu muốn xoá luôn phần này.
              </>
            }
            en={
              <>
                <b>On your device:</b> deleting your server account does <b>not</b> automatically
                erase local data on your phone — uninstall the app or clear its app data in OS
                settings if you also want that removed.
              </>
            }
          />
          <T
            as="li"
            vi={
              <>
                <b>Tổ chức bạn sở hữu:</b> nếu tài khoản đang là chủ sở hữu (Owner) của một tổ chức,
                yêu cầu xoá sẽ bị từ chối cho tới khi tổ chức được chuyển quyền sở hữu hoặc giải thể.
              </>
            }
            en={
              <>
                <b>Organizations you own:</b> if the account currently owns an organization, the
                deletion request is blocked until ownership is transferred or the organization is
                dissolved.
              </>
            }
          />
        </ul>
      </section>

      <section className={s.sec} id="thoi-gian">
        <h2>
          <span className={s.num}>5</span>
          <T vi="Thời gian xử lý" en="Processing time" />
        </h2>
        <T
          as="p"
          vi="Yêu cầu trong ứng dụng có 30 ngày ân hạn trước khi xoá vĩnh viễn, để bạn kịp huỷ nếu đổi ý. Yêu cầu qua email được xử lý thủ công trong thời gian hợp lý, thường trong vài ngày làm việc kể từ khi xác minh xong danh tính."
          en="In-app requests have a 30-day grace period before permanent deletion, so you have time to cancel if you change your mind. Email requests are processed manually within a reasonable time, typically a few business days once your identity is verified."
        />
        <T
          as="p"
          className={s.muted}
          vi={
            <>
              Xem thêm chi tiết về thời gian lưu giữ dữ liệu tại{' '}
              <Link href="/privacy#luu-giu">Chính sách quyền riêng tư</Link>.
            </>
          }
          en={
            <>
              See more on data retention in our{' '}
              <Link href="/privacy#luu-giu">Privacy Policy</Link>.
            </>
          }
        />
      </section>
    </DocShell>
  )
}
