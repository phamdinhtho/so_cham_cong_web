import type { Metadata } from 'next'
import Link from 'next/link'
import { DocShell, type TocItem } from '@/components/DocShell'
import { Hero } from '@/components/Hero'
import { IconDoc, IconInfo } from '@/components/icons'
import { T } from '@/components/T'
import { CONTACT_EMAIL } from '@/lib/nav'
import s from '@/styles/doc.module.css'

export const metadata: Metadata = {
  title: 'Điều khoản sử dụng',
  description: 'Điều khoản sử dụng ứng dụng Sổ Chấm Công.',
}

const TOC: TocItem[] = [
  { id: 'gioi-thieu', vi: 'Giới thiệu & phạm vi áp dụng', en: 'Introduction & scope' },
  { id: 'hai-che-do', vi: 'Hai chế độ sử dụng', en: 'Two usage modes' },
  { id: 'tai-khoan', vi: 'Tài khoản & bảo mật', en: 'Account & security' },
  { id: 'su-dung-hop-le', vi: 'Sử dụng hợp lệ', en: 'Acceptable use' },
  { id: 'du-lieu-ban-tao', vi: 'Dữ liệu bạn tạo ra', en: 'Data you create' },
  { id: 'so-huu-tri-tue', vi: 'Quyền sở hữu trí tuệ', en: 'Intellectual property' },
  {
    id: 'mien-tru',
    vi: 'Miễn trừ bảo đảm & giới hạn trách nhiệm',
    en: 'Disclaimer & limitation of liability',
  },
  { id: 'cham-dut', vi: 'Chấm dứt', en: 'Termination' },
  { id: 'thay-doi', vi: 'Thay đổi điều khoản', en: 'Changes to these terms' },
  { id: 'luat-ap-dung', vi: 'Luật áp dụng', en: 'Governing law' },
  { id: 'lien-he', vi: 'Liên hệ', en: 'Contact' },
]

export default function TermsPage() {
  return (
    <DocShell
      current="terms"
      subtitle={{ vi: 'Điều khoản sử dụng', en: 'Terms of Use' }}
      toc={TOC}
      hero={
        <Hero
          badge={{
            icon: <IconDoc />,
            vi: 'Điều khoản ràng buộc pháp lý',
            en: 'Legally binding terms',
          }}
          title={{ vi: 'Điều khoản sử dụng', en: 'Terms of Use' }}
          lead={{
            vi: (
              <>
                Điều khoản này áp dụng khi bạn sử dụng ứng dụng <b>Sổ Chấm Công</b>. Vui lòng đọc kỹ
                trước khi tạo tài khoản hoặc đăng nhập.
              </>
            ),
            en: (
              <>
                These terms apply when you use the <b>Sổ Chấm Công</b> app. Please read carefully
                before creating an account or signing in.
              </>
            ),
          }}
          meta={[
            {
              vi: (
                <>
                  <b>Có hiệu lực từ:</b> 14/07/2026
                </>
              ),
              en: (
                <>
                  <b>Effective date:</b> Jul 14, 2026
                </>
              ),
            },
            {
              vi: (
                <>
                  <b>Phiên bản áp dụng:</b> 1.0.0
                </>
              ),
              en: (
                <>
                  <b>Applies to version:</b> 1.0.0
                </>
              ),
            },
          ]}
        />
      }
    >
      <div className={s.callout} style={{ marginTop: 24 }}>
        <span>
          <IconInfo />
        </span>
        <T
          vi={
            <>
              Bản điều khoản này là bản mẫu soạn theo cấu trúc chuẩn,{' '}
              <b>chưa qua rà soát pháp lý chính thức</b>. Nội dung giống hệt với màn hình "Điều khoản
              sử dụng" trong ứng dụng.
            </>
          }
          en={
            <>
              This is a draft template following a standard structure and{' '}
              <b>has not yet undergone formal legal review</b>. Content is identical to the "Terms of
              Use" screen inside the app.
            </>
          }
        />
      </div>

      <section className={s.sec} id="gioi-thieu">
        <h2>
          <span className={s.num}>1</span>
          <T vi="Giới thiệu & phạm vi áp dụng" en="Introduction & scope" />
        </h2>
        <T
          as="p"
          vi="Điều khoản sử dụng này áp dụng cho ứng dụng Sổ Chấm Công (Android/iOS) và mọi dịch vụ máy chủ liên quan dùng để đồng bộ dữ liệu khi bạn chọn đăng nhập. Bằng việc tạo tài khoản, đăng nhập (bao gồm đăng nhập nhanh qua Google/Zalo khi tính năng này được kích hoạt) hoặc tiếp tục sử dụng ứng dụng, bạn xác nhận đã đọc, hiểu và đồng ý bị ràng buộc bởi các điều khoản dưới đây."
          en="These Terms of Use apply to the Sổ Chấm Công app (Android/iOS) and any related backend service used to sync your data when you choose to sign in. By creating an account, signing in (including quick sign-in via Google/Zalo once that feature is enabled), or continuing to use the app, you confirm that you have read, understood, and agree to be bound by the terms below."
        />
      </section>

      <section className={s.sec} id="hai-che-do">
        <h2>
          <span className={s.num}>2</span>
          <T vi="Hai chế độ sử dụng" en="Two usage modes" />
        </h2>
        <T
          as="p"
          vi="Chế độ Cá nhân hoạt động hoàn toàn ngoại tuyến, dữ liệu chỉ lưu trên thiết bị của bạn. Chế độ Doanh nghiệp yêu cầu đăng nhập/đăng ký tài khoản để đồng bộ dữ liệu chấm công với máy chủ và với các thành viên khác trong tổ chức mà bạn tham gia — chế độ này hiện đang phát triển và chưa mở cho người dùng chọn ở phiên bản 1.0.0. Bạn có thể chuyển đổi giữa hai chế độ bất kỳ lúc nào từ mục Cài đặt, tuỳ theo những gì đã được kích hoạt ở phiên bản đang chạy."
          en="Personal mode runs fully offline — your data stays only on your device. Organization mode requires signing in / registering an account to sync your work-log data with our server and with other members of the organization you join — this mode is currently under development and not yet selectable by users in v1.0.0. You can switch between the two modes at any time from Settings, subject to what has been enabled in the version you're running."
        />
      </section>

      <section className={s.sec} id="tai-khoan">
        <h2>
          <span className={s.num}>3</span>
          <T vi="Tài khoản & bảo mật" en="Account & security" />
        </h2>
        <T
          as="p"
          vi="Bạn chịu trách nhiệm giữ bí mật thông tin đăng nhập và mọi hoạt động diễn ra dưới tài khoản của mình. Vui lòng thông báo cho chúng tôi ngay khi phát hiện truy cập trái phép. Thông tin bạn cung cấp khi đăng ký (tên đăng nhập, email, số điện thoại) phải chính xác và cập nhật."
          en="You are responsible for keeping your sign-in credentials confidential and for all activity under your account. Please notify us as soon as you notice any unauthorized access. Information you provide when registering (username, email, phone number) must be accurate and kept up to date."
        />
      </section>

      <section className={s.sec} id="su-dung-hop-le">
        <h2>
          <span className={s.num}>4</span>
          <T vi="Sử dụng hợp lệ" en="Acceptable use" />
        </h2>
        <T
          as="p"
          vi="Bạn đồng ý không sử dụng ứng dụng để: vi phạm pháp luật hiện hành; can thiệp, phá hoại hoặc truy cập trái phép vào hệ thống, dữ liệu của chúng tôi hoặc của người dùng khác; sao chép, dịch ngược hoặc khai thác mã nguồn ứng dụng ngoài phạm vi pháp luật cho phép; mạo danh tổ chức hoặc cá nhân khác khi tham gia tính năng Doanh nghiệp/Đội."
          en="You agree not to use the app to: violate applicable law; interfere with, disrupt, or gain unauthorized access to our systems or data, or those of other users; copy, reverse-engineer, or exploit the app's source code beyond what the law permits; or impersonate another organization or individual when using the Organization/Team feature."
        />
      </section>

      <section className={s.sec} id="du-lieu-ban-tao">
        <h2>
          <span className={s.num}>5</span>
          <T vi="Dữ liệu bạn tạo ra" en="Data you create" />
        </h2>
        <T
          as="p"
          vi={
            <>
              Dữ liệu chấm công, loại công, phụ cấp và ghi chú bạn nhập vào vẫn thuộc quyền sở hữu
              của bạn. Chúng tôi chỉ xử lý dữ liệu này để cung cấp dịch vụ đồng bộ khi bạn ở chế độ
              Doanh nghiệp — chi tiết xem thêm ở{' '}
              <Link href="/privacy">Chính sách quyền riêng tư</Link>.
            </>
          }
          en={
            <>
              Work-log entries, work types, allowances, and notes you enter remain your own property.
              We only process this data to provide the sync service while you are in Organization
              mode — see the <Link href="/privacy">Privacy Policy</Link> for details.
            </>
          }
        />
      </section>

      <section className={s.sec} id="so-huu-tri-tue">
        <h2>
          <span className={s.num}>6</span>
          <T vi="Quyền sở hữu trí tuệ" en="Intellectual property" />
        </h2>
        <T
          as="p"
          vi="Ứng dụng Sổ Chấm Công, bao gồm mã nguồn, thiết kế, thương hiệu và logo, là tài sản của nhà phát triển. Điều khoản này không cấp cho bạn quyền sở hữu nào đối với ứng dụng ngoài quyền sử dụng cá nhân, phi thương mại theo đúng mục đích của ứng dụng."
          en="The Sổ Chấm Công app, including its source code, design, branding, and logo, is the property of the developer. These terms grant you no ownership rights in the app beyond a personal, non-commercial license for its intended use."
        />
      </section>

      <section className={s.sec} id="mien-tru">
        <h2>
          <span className={s.num}>7</span>
          <T
            vi="Miễn trừ bảo đảm & giới hạn trách nhiệm"
            en="Disclaimer of warranties & limitation of liability"
          />
        </h2>
        <T
          as="p"
          vi={'Ứng dụng được cung cấp "nguyên trạng", không bảo đảm không có lỗi hoặc luôn sẵn sàng liên tục. Trong phạm vi pháp luật cho phép, chúng tôi không chịu trách nhiệm cho các thiệt hại gián tiếp phát sinh từ việc sử dụng hoặc không thể sử dụng ứng dụng, bao gồm mất dữ liệu do lỗi thiết bị hoặc gỡ cài đặt.'}
          en={'The app is provided "as is", with no warranty that it is error-free or continuously available. To the extent permitted by law, we are not liable for indirect damages arising from your use or inability to use the app, including data loss caused by device failure or uninstallation.'}
        />
      </section>

      <section className={s.sec} id="cham-dut">
        <h2>
          <span className={s.num}>8</span>
          <T vi="Chấm dứt" en="Termination" />
        </h2>
        <T
          as="p"
          vi={
            <>
              Bạn có thể ngừng sử dụng ứng dụng hoặc yêu cầu xoá tài khoản bất kỳ lúc nào — xem trang{' '}
              <Link href="/delete-account">Yêu cầu xoá tài khoản</Link>. Chúng tôi có thể tạm ngưng
              hoặc chấm dứt quyền truy cập tài khoản nếu phát hiện vi phạm nghiêm trọng điều khoản
              này.
            </>
          }
          en={
            <>
              You may stop using the app or request account deletion at any time — see our{' '}
              <Link href="/delete-account">Request Account Deletion</Link> page. We may suspend or
              terminate account access if we detect a serious violation of these terms.
            </>
          }
        />
      </section>

      <section className={s.sec} id="thay-doi">
        <h2>
          <span className={s.num}>9</span>
          <T vi="Thay đổi điều khoản" en="Changes to these terms" />
        </h2>
        <T
          as="p"
          vi={'Chúng tôi có thể cập nhật điều khoản này theo thời gian, đặc biệt khi có tính năng mới. Ngày "Có hiệu lực từ" ở đầu trang sẽ được cập nhật tương ứng. Việc tiếp tục sử dụng ứng dụng sau khi thay đổi có hiệu lực đồng nghĩa bạn chấp nhận điều khoản mới.'}
          en={'We may update these terms from time to time, particularly as new features ship. The "Effective from" date at the top of this page will be updated accordingly. Continuing to use the app after a change takes effect means you accept the new terms.'}
        />
      </section>

      <section className={s.sec} id="luat-ap-dung">
        <h2>
          <span className={s.num}>10</span>
          <T vi="Luật áp dụng" en="Governing law" />
        </h2>
        <T
          as="p"
          vi="Điều khoản này được điều chỉnh theo pháp luật Việt Nam. Mọi tranh chấp phát sinh sẽ được giải quyết trên cơ sở thương lượng thiện chí trước khi đưa ra cơ quan có thẩm quyền."
          en="These terms are governed by the laws of Vietnam. Any disputes will first be resolved through good-faith negotiation before being brought to a competent authority."
        />
      </section>

      <section className={s.sec} id="lien-he">
        <h2>
          <span className={s.num}>11</span>
          <T vi="Liên hệ" en="Contact" />
        </h2>
        <T
          as="p"
          vi="Nếu bạn có câu hỏi về điều khoản này, vui lòng liên hệ:"
          en="If you have questions about these terms, please contact:"
        />
        <div className={s.contactCard}>
          <div>
            <T as="h3" vi="Phạm Đình Thơ — Nhà phát triển" en="Phạm Đình Thơ — Developer" />
            <T
              as="p"
              vi="Chúng tôi phản hồi các yêu cầu trong thời gian sớm nhất có thể."
              en="We respond to requests as promptly as possible."
            />
          </div>
          <a className={s.btn} href={`mailto:${CONTACT_EMAIL}`}>
            {CONTACT_EMAIL}
          </a>
        </div>
      </section>
    </DocShell>
  )
}
