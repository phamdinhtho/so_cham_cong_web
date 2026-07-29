import type { Metadata } from 'next'
import Link from 'next/link'
import { DocShell, type TocItem } from '@/components/DocShell'
import { Hero } from '@/components/Hero'
import { IconClock, IconCloud, IconInfo, IconLock, IconXCircle } from '@/components/icons'
import { T } from '@/components/T'
import { CONTACT_EMAIL } from '@/lib/nav'
import s from '@/styles/doc.module.css'

export const metadata: Metadata = {
  title: 'Chính sách quyền riêng tư',
  description:
    'Chính sách quyền riêng tư của ứng dụng Sổ Chấm Công — thu thập, sử dụng và bảo vệ dữ liệu người dùng.',
}

const TOC: TocItem[] = [
  { id: 'gioi-thieu', vi: 'Giới thiệu', en: 'Introduction' },
  { id: 'hai-che-do', vi: 'Hai chế độ sử dụng', en: 'Two usage modes' },
  { id: 'thu-thap', vi: 'Thông tin thu thập', en: 'Information we collect' },
  { id: 'khong-thu-thap', vi: 'Chúng tôi KHÔNG thu thập', en: 'What we do NOT collect' },
  { id: 'su-dung', vi: 'Cách sử dụng thông tin', en: 'How we use information' },
  { id: 'bao-mat', vi: 'Lưu trữ & bảo mật', en: 'Storage & security' },
  { id: 'chia-se', vi: 'Chia sẻ với bên thứ ba', en: 'Third-party sharing' },
  { id: 'quyen-hen', vi: 'Quyền truy cập thiết bị', en: 'Device permissions' },
  { id: 'quyen-cua-ban', vi: 'Quyền của bạn', en: 'Your rights' },
  { id: 'luu-giu', vi: 'Thời gian lưu giữ dữ liệu', en: 'Data retention' },
  { id: 'tre-em', vi: 'Trẻ em', en: "Children's privacy" },
  { id: 'thay-doi', vi: 'Thay đổi chính sách', en: 'Changes to this policy' },
  { id: 'lien-he', vi: 'Liên hệ', en: 'Contact' },
]

/** Các ô "KHÔNG thu thập" ở mục 4 — chỉ có tiêu đề, không có nội dung. */
const NOT_COLLECTED: { vi: string; en: string }[] = [
  { vi: 'Vị trí (GPS)', en: 'Location (GPS)' },
  { vi: 'Danh bạ / máy ảnh / thư viện ảnh', en: 'Contacts / camera / photo library' },
  { vi: 'Mã định danh quảng cáo', en: 'Advertising identifiers' },
  {
    vi: 'Dữ liệu phân tích hành vi bên thứ ba (SDK quảng cáo/analytics)',
    en: 'Third-party behavioral analytics or ad SDKs',
  },
]

export default function PrivacyPage() {
  return (
    <DocShell
      current="privacy"
      subtitle={{ vi: 'Chính sách quyền riêng tư', en: 'Privacy Policy' }}
      toc={TOC}
      hero={
        <Hero
          badge={{
            icon: <IconLock />,
            vi: 'Bảo mật & minh bạch dữ liệu',
            en: 'Data security & transparency',
          }}
          title={{ vi: 'Chính sách quyền riêng tư', en: 'Privacy Policy' }}
          lead={{
            vi: (
              <>
                Ứng dụng <b>Sổ Chấm Công</b> tôn trọng quyền riêng tư của bạn. Trang này giải thích
                rõ ràng dữ liệu nào được thu thập, vì sao, và cách bạn kiểm soát dữ liệu của mình.
              </>
            ),
            en: (
              <>
                The <b>Sổ Chấm Công</b> app respects your privacy. This page explains exactly what
                data is collected, why, and how you stay in control of it.
              </>
            ),
          }}
          meta={[
            {
              vi: (
                <>
                  <b>Có hiệu lực từ:</b> 12/07/2026
                </>
              ),
              en: (
                <>
                  <b>Effective date:</b> Jul 12, 2026
                </>
              ),
            },
            {
              vi: (
                <>
                  <b>Cập nhật lần cuối:</b> 12/07/2026
                </>
              ),
              en: (
                <>
                  <b>Last updated:</b> Jul 12, 2026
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
      <section className={s.sec} id="gioi-thieu">
        <h2>
          <span className={s.num}>1</span>
          <T vi="Giới thiệu" en="Introduction" />
        </h2>
        <T
          as="p"
          vi={
            <>
              <b>Sổ Chấm Công</b> là ứng dụng chấm công cá nhân giúp bạn ghi lại ngày công, loại
              công, giờ làm và phụ cấp để theo dõi thu nhập hằng tháng. Chính sách này áp dụng cho
              ứng dụng di động Sổ Chấm Công (Android/iOS) và mọi dịch vụ máy chủ liên quan dùng để
              đồng bộ dữ liệu khi bạn chọn đăng nhập.
            </>
          }
          en={
            <>
              <b>Sổ Chấm Công</b> ("Attendance Notebook") is a personal work-log app that helps you
              record work days, work types, hours and allowances to track your monthly income. This
              policy covers the Sổ Chấm Công mobile app (Android/iOS) and any backend service used to
              sync your data when you choose to sign in.
            </>
          }
        />
        <T
          as="p"
          className={s.muted}
          vi="Bằng việc tải xuống hoặc sử dụng ứng dụng, bạn đồng ý với việc thu thập và sử dụng thông tin theo chính sách này."
          en="By downloading or using the app, you agree to the collection and use of information as described in this policy."
        />
      </section>

      <section className={s.sec} id="hai-che-do">
        <h2>
          <span className={s.num}>2</span>
          <T vi="Hai chế độ sử dụng" en="Two usage modes" />
        </h2>
        <T
          as="p"
          vi="Khi mở ứng dụng lần đầu, bạn chọn một trong hai chế độ. Mức độ dữ liệu rời khỏi thiết bị của bạn phụ thuộc hoàn toàn vào lựa chọn này:"
          en="On first launch you choose one of two modes. How much of your data ever leaves your device depends entirely on this choice:"
        />
        <div className={s.grid2}>
          <div className={`${s.minicard} ${s.ok}`}>
            <h4>
              <IconLock /> <T vi="Cá nhân (mặc định)" en="Personal (default)" />
            </h4>
            <T
              as="p"
              className={s.muted}
              style={{ margin: 0 }}
              vi={
                <>
                  Hoạt động hoàn toàn ngoại tuyến. Toàn bộ dữ liệu chỉ lưu trong cơ sở dữ liệu cục bộ
                  (SQLite) trên thiết bị của bạn và <b>không</b> được gửi lên bất kỳ máy chủ nào, trừ
                  khi bạn chủ động bật đăng nhập để đồng bộ.
                </>
              }
              en={
                <>
                  Fully offline. All data stays in a local SQLite database on your device and is{' '}
                  <b>never</b> transmitted anywhere unless you actively sign in to enable sync.
                </>
              }
            />
          </div>
          <div className={s.minicard}>
            <h4>
              <IconCloud /> <T vi="Doanh nghiệp" en="Organization" />
            </h4>
            <T
              as="p"
              className={s.muted}
              style={{ margin: 0 }}
              vi={
                <>
                  Yêu cầu đăng nhập/đăng ký tài khoản. Dữ liệu chấm công của bạn được đồng bộ với máy
                  chủ để có thể truy cập từ nhiều thiết bị. <b>Đang phát triển</b> — chưa mở cho
                  người dùng chọn ở phiên bản 1.0.0, dự kiến ra mắt ở bản 2.0.
                </>
              }
              en={
                <>
                  Requires signing in / registering an account. Your work-log data is synced with our
                  server so it can be accessed across devices. <b>Under development</b> — not yet
                  selectable by users in v1.0.0, planned for v2.0.
                </>
              }
            />
          </div>
        </div>
        <T
          as="p"
          className={s.muted}
          vi="Người dùng Cá nhân luôn có thể bật đăng nhập sau này từ mục Cài đặt để chuyển sang đồng bộ trực tuyến, và có thể quay lại chế độ ngoại tuyến bất kỳ lúc nào."
          en="Personal-mode users can enable sign-in later from Settings to switch to online sync, and can return to offline mode at any time."
        />
      </section>

      <section className={s.sec} id="thu-thap">
        <h2>
          <span className={s.num}>3</span>
          <T vi="Thông tin chúng tôi thu thập" en="Information we collect" />
        </h2>

        <T
          as="h3"
          vi="3.1 Thông tin tài khoản (chỉ khi bạn đăng nhập / đăng ký)"
          en="3.1 Account information (only if you sign in / register)"
        />
        <table className={s.data}>
          <tbody>
            <tr>
              <T as="th" vi="Dữ liệu" en="Data" />
              <T as="th" vi="Mục đích" en="Purpose" />
            </tr>
            <tr>
              <T as="td" vi="Tên đăng nhập, email" en="Username, email" />
              <T as="td" vi="Tạo & xác thực tài khoản" en="Account creation & authentication" />
            </tr>
            <tr>
              <T as="td" vi="Số điện thoại (tuỳ chọn)" en="Phone number (optional)" />
              <T as="td" vi="Liên hệ, khôi phục tài khoản" en="Contact, account recovery" />
            </tr>
            <tr>
              <T as="td" vi="Mật khẩu" en="Password" />
              <T
                as="td"
                vi="Được băm (hash) trước khi lưu, chúng tôi không lưu mật khẩu dạng gốc"
                en="Hashed before storage — we never store plain-text passwords"
              />
            </tr>
            <tr>
              <T as="td" vi="Mã OTP xác minh thiết bị" en="Device-verification OTP" />
              <T
                as="td"
                vi="Gửi qua email khi đăng nhập từ thiết bị lạ"
                en="Emailed when signing in from an unrecognized device"
              />
            </tr>
          </tbody>
        </table>

        <T
          as="h3"
          vi="3.2 Dữ liệu chấm công (chỉ đồng bộ nếu bạn đăng nhập)"
          en="3.2 Work-log data (synced only if you're signed in)"
        />
        <ul>
          <T
            as="li"
            vi={
              <>
                <b>Loại công</b> bạn tự tạo: tên, hệ số, đơn giá, màu sắc
              </>
            }
            en={
              <>
                <b>Work types</b> you create: name, coefficient, unit rate, color
              </>
            }
          />
          <T
            as="li"
            vi={
              <>
                <b>Ngày công đã chấm</b>: ngày, loại công, số giờ, ghi chú tuỳ chọn bạn nhập
              </>
            }
            en={
              <>
                <b>Logged entries</b>: date, work type, hours, any note you type in
              </>
            }
          />
          <T
            as="li"
            vi={
              <>
                <b>Phụ cấp định kỳ</b> bạn khai báo: tên, số tiền, tần suất
              </>
            }
            en={
              <>
                <b>Recurring allowances</b> you set up: name, amount, frequency
              </>
            }
          />
          <T
            as="li"
            vi={
              <>
                <b>Tuỳ chọn cài đặt</b>: đơn vị tiền tệ, mục tiêu công tháng, giao diện, giờ nhắc nhở
              </>
            }
            en={
              <>
                <b>App preferences</b>: currency, monthly goal, theme, reminder time
              </>
            }
          />
        </ul>

        <div className={s.callout}>
          <span>
            <IconInfo />
          </span>
          <T
            vi={
              <>
                Ở chế độ Cá nhân, toàn bộ dữ liệu tại mục 3.2{' '}
                <b>chỉ tồn tại trên thiết bị của bạn</b> — chúng tôi không nhìn thấy và không có bản
                sao nào trên máy chủ.
              </>
            }
            en={
              <>
                In Personal mode, everything in section 3.2 <b>exists only on your device</b> — we
                never see it and hold no server-side copy.
              </>
            }
          />
        </div>
      </section>

      <section className={s.sec} id="khong-thu-thap">
        <h2>
          <span className={s.num}>4</span>
          <T vi="Chúng tôi KHÔNG thu thập" en="What we do NOT collect" />
        </h2>
        <T
          as="p"
          vi="Sổ Chấm Công không tích hợp bất kỳ thư viện quảng cáo, phân tích hành vi hay theo dõi bên thứ ba nào. Cụ thể, chúng tôi không thu thập:"
          en="Sổ Chấm Công does not integrate any advertising, behavioral-analytics, or third-party tracking library. Specifically, we do not collect:"
        />
        <div className={s.grid2}>
          {NOT_COLLECTED.map((item) => (
            <div key={item.en} className={`${s.minicard} ${s.no}`}>
              <h4>
                <IconXCircle /> <T vi={item.vi} en={item.en} />
              </h4>
            </div>
          ))}
        </div>
      </section>

      <section className={s.sec} id="su-dung">
        <h2>
          <span className={s.num}>5</span>
          <T vi="Cách chúng tôi sử dụng thông tin" en="How we use information" />
        </h2>
        <ul>
          <T
            as="li"
            vi="Tạo, xác thực và bảo vệ tài khoản của bạn (bao gồm xác minh thiết bị lạ qua OTP)"
            en="Creating, authenticating and securing your account (including OTP device verification)"
          />
          <T
            as="li"
            vi="Đồng bộ dữ liệu chấm công giữa các thiết bị khi bạn đăng nhập"
            en="Syncing your work-log data across devices when you're signed in"
          />
          <T
            as="li"
            vi="Tính toán số công, thu nhập và tiến độ mục tiêu tháng ngay trên thiết bị của bạn"
            en="Computing your work totals, income and monthly-goal progress locally on your device"
          />
          <T
            as="li"
            vi="Gửi thông báo nhắc nhở chấm công hằng ngày mà bạn tự bật (xử lý cục bộ, không qua máy chủ đẩy thông báo)"
            en="Sending the daily check-in reminder you opt into (handled locally — no push-notification server involved)"
          />
        </ul>
        <T
          as="p"
          className={s.muted}
          vi="Chúng tôi không sử dụng dữ liệu của bạn cho mục đích quảng cáo, không bán hay cho thuê dữ liệu dưới bất kỳ hình thức nào."
          en="We do not use your data for advertising purposes, and we never sell or rent it in any form."
        />
      </section>

      <section className={s.sec} id="bao-mat">
        <h2>
          <span className={s.num}>6</span>
          <T vi="Lưu trữ & bảo mật dữ liệu" en="Storage & security" />
        </h2>
        <ul>
          <T
            as="li"
            vi={
              <>
                <b>Trên thiết bị:</b> dữ liệu lưu trong cơ sở dữ liệu SQLite cục bộ, nằm trong vùng
                nhớ riêng của ứng dụng, không ứng dụng khác truy cập được.
              </>
            }
            en={
              <>
                <b>On-device:</b> data lives in a local SQLite database inside the app's private
                sandbox, inaccessible to other apps.
              </>
            }
          />
          <T
            as="li"
            vi={
              <>
                <b>Truyền tải:</b> mọi kết nối tới máy chủ đều qua HTTPS. Phiên đăng nhập dùng cookie{' '}
                <code>HttpOnly</code>, không lưu token dưới dạng văn bản thường trên thiết bị.
              </>
            }
            en={
              <>
                <b>In transit:</b> every connection to our server uses HTTPS. Sessions use an{' '}
                <code>HttpOnly</code> cookie — no plain-text token is stored on device.
              </>
            }
          />
          <T
            as="li"
            vi={
              <>
                <b>Mật khẩu:</b> được băm (hash) một chiều phía máy chủ trước khi lưu; chúng tôi
                không thể xem lại mật khẩu gốc của bạn.
              </>
            }
            en={
              <>
                <b>Passwords:</b> one-way hashed server-side before storage; we cannot ever view your
                original password.
              </>
            }
          />
          <T
            as="li"
            vi={
              <>
                <b>Sao lưu/khôi phục:</b> tính năng xuất CSV/JSON và nhập dữ liệu do chính bạn thực
                hiện và kiểm soát qua ứng dụng chia sẻ tệp của hệ điều hành — chúng tôi không có
                quyền truy cập các tệp này.
              </>
            }
            en={
              <>
                <b>Backup/restore:</b> CSV/JSON export and import are initiated and controlled
                entirely by you through your OS's share sheet — we have no access to these files.
              </>
            }
          />
        </ul>
      </section>

      <section className={s.sec} id="chia-se">
        <h2>
          <span className={s.num}>7</span>
          <T vi="Chia sẻ thông tin với bên thứ ba" en="Third-party sharing" />
        </h2>
        <T
          as="p"
          vi={
            <>
              Chúng tôi <b>không chia sẻ, bán hoặc cho thuê</b> dữ liệu cá nhân của bạn cho bất kỳ
              bên thứ ba nào vì mục đích tiếp thị hoặc thương mại.
            </>
          }
          en={
            <>
              We <b>do not share, sell, or rent</b> your personal data to any third party for
              marketing or commercial purposes.
            </>
          }
        />
        <div className={s.callout}>
          <span>
            <IconClock />
          </span>
          <T
            vi={
              <>
                Đăng nhập nhanh qua Google/Zalo hiện đang <b>"sắp ra mắt"</b> và chưa được kích hoạt
                trong ứng dụng. Khi tính năng này triển khai, chính sách sẽ được cập nhật để nêu rõ
                dữ liệu nào (ví dụ: tên, email công khai) được nhận từ nhà cung cấp đó, trước khi
                tính năng được bật cho người dùng.
              </>
            }
            en={
              <>
                Google/Zalo quick sign-in is currently a <b>"coming soon"</b> stub and is not active
                in the app. When it ships, this policy will be updated to state exactly what data
                (e.g. name, public email) is received from that provider, before the feature is
                enabled for users.
              </>
            }
          />
        </div>
        <T
          as="p"
          className={s.muted}
          vi="Dữ liệu chỉ có thể được tiết lộ nếu pháp luật yêu cầu, hoặc để bảo vệ quyền, tài sản, sự an toàn của người dùng và của chúng tôi."
          en="Data may only be disclosed where required by law, or to protect the rights, property, or safety of users and ourselves."
        />
      </section>

      <section className={s.sec} id="quyen-hen">
        <h2>
          <span className={s.num}>8</span>
          <T vi="Quyền truy cập thiết bị" en="Device permissions" />
        </h2>
        <table className={s.data}>
          <tbody>
            <tr>
              <T as="th" vi="Quyền" en="Permission" />
              <T as="th" vi="Vì sao cần" en="Why it's needed" />
            </tr>
            <tr>
              <T as="td" vi="Thông báo" en="Notifications" />
              <T
                as="td"
                vi="Hiển thị nhắc nhở chấm công hằng ngày (chỉ khi bạn bật)"
                en="Show the daily check-in reminder (only if you enable it)"
              />
            </tr>
            <tr>
              <T as="td" vi="Lưu trữ / chọn tệp" en="Storage / file access" />
              <T
                as="td"
                vi="Lưu & chọn tệp CSV/JSON khi bạn xuất báo cáo hoặc nhập sao lưu"
                en="Save & pick CSV/JSON files when you export a report or import a backup"
              />
            </tr>
          </tbody>
        </table>
        <T
          as="p"
          className={s.muted}
          vi="Ứng dụng không yêu cầu quyền vị trí, máy ảnh, danh bạ hay micro."
          en="The app never requests location, camera, contacts, or microphone permissions."
        />
      </section>

      <section className={s.sec} id="quyen-cua-ban">
        <h2>
          <span className={s.num}>9</span>
          <T vi="Quyền của bạn" en="Your rights" />
        </h2>
        <ul>
          <T
            as="li"
            vi={
              <>
                <b>Truy cập & xuất dữ liệu:</b> xuất báo cáo CSV hoặc bản sao lưu JSON đầy đủ bất kỳ
                lúc nào từ Cài đặt.
              </>
            }
            en={
              <>
                <b>Access & export:</b> export a CSV report or a full JSON backup at any time from
                Settings.
              </>
            }
          />
          <T
            as="li"
            vi={
              <>
                <b>Xoá dữ liệu cục bộ:</b> gỡ ứng dụng hoặc xoá dữ liệu ứng dụng trong cài đặt hệ
                điều hành sẽ xoá toàn bộ dữ liệu trên thiết bị.
              </>
            }
            en={
              <>
                <b>Delete local data:</b> uninstalling the app or clearing app data in OS settings
                removes everything stored on your device.
              </>
            }
          />
          <T
            as="li"
            vi={
              <>
                <b>Xoá tài khoản & dữ liệu trên máy chủ:</b> có thể yêu cầu ngay trong ứng dụng (Cài
                đặt → Xoá tài khoản) hoặc qua trang{' '}
                <Link href="/delete-account">Yêu cầu xoá tài khoản</Link> mà không cần cài đặt app.
              </>
            }
            en={
              <>
                <b>Delete account & server data:</b> request in-app (Settings → Delete account) or
                via our <Link href="/delete-account">Request Account Deletion</Link> page — no app
                install required.
              </>
            }
          />
          <T
            as="li"
            vi={
              <>
                <b>Rút khỏi đồng bộ:</b> chuyển về chế độ Cá nhân/ngoại tuyến bất kỳ lúc nào trong
                Cài đặt để ngừng gửi dữ liệu lên máy chủ.
              </>
            }
            en={
              <>
                <b>Opt out of sync:</b> switch back to offline/Personal mode at any time in Settings
                to stop sending data to our server.
              </>
            }
          />
        </ul>
      </section>

      <section className={s.sec} id="luu-giu">
        <h2>
          <span className={s.num}>10</span>
          <T vi="Thời gian lưu giữ dữ liệu" en="Data retention" />
        </h2>
        <T
          as="p"
          vi="Dữ liệu cục bộ được lưu vô thời hạn trên thiết bị của bạn cho đến khi bạn xoá nó. Dữ liệu tài khoản/đồng bộ trên máy chủ được lưu giữ trong thời gian tài khoản của bạn còn hoạt động và sẽ bị xoá vĩnh viễn sau khi chúng tôi xác nhận yêu cầu xoá tài khoản của bạn."
          en="Local data persists on your device indefinitely until you delete it. Server-side account/sync data is retained for as long as your account is active, and is permanently deleted once we confirm your account-deletion request."
        />
      </section>

      <section className={s.sec} id="tre-em">
        <h2>
          <span className={s.num}>11</span>
          <T vi="Trẻ em" en="Children's privacy" />
        </h2>
        <T
          as="p"
          vi="Sổ Chấm Công không hướng đến và không cố ý thu thập thông tin cá nhân từ trẻ em dưới 13 tuổi. Nếu bạn cho rằng con em mình đã cung cấp thông tin cá nhân cho chúng tôi, vui lòng liên hệ để được xoá dữ liệu."
          en="Sổ Chấm Công is not directed at, and does not knowingly collect personal information from, children under 13. If you believe your child has provided us with personal information, please contact us so it can be removed."
        />
      </section>

      <section className={s.sec} id="thay-doi">
        <h2>
          <span className={s.num}>12</span>
          <T vi="Thay đổi đối với chính sách này" en="Changes to this policy" />
        </h2>
        <T
          as="p"
          vi={'Chúng tôi có thể cập nhật chính sách này theo thời gian, đặc biệt khi có tính năng mới (ví dụ: đăng nhập Google/Zalo). Ngày "Cập nhật lần cuối" ở đầu trang sẽ được thay đổi tương ứng. Chúng tôi khuyến khích bạn xem lại trang này định kỳ.'}
          en={'We may update this policy from time to time, particularly as new features ship (e.g. Google/Zalo sign-in). The "Last updated" date at the top of this page will change accordingly. We encourage you to review this page periodically.'}
        />
      </section>

      <section className={s.sec} id="lien-he">
        <h2>
          <span className={s.num}>13</span>
          <T vi="Liên hệ" en="Contact" />
        </h2>
        <T
          as="p"
          vi="Nếu bạn có câu hỏi về chính sách này hoặc muốn thực hiện quyền của mình (xuất, xoá dữ liệu/tài khoản), vui lòng liên hệ:"
          en="If you have questions about this policy or want to exercise your rights (export, delete data/account), please contact:"
        />
        <div className={s.contactCard}>
          <div>
            <T as="h3" vi="Phạm Đình Thơ — Nhà phát triển" en="Phạm Đình Thơ — Developer" />
            <T
              as="p"
              vi="Chúng tôi phản hồi các yêu cầu về quyền riêng tư trong thời gian sớm nhất có thể."
              en="We respond to privacy-related requests as promptly as possible."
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
