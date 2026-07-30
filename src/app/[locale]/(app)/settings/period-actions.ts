'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import { MONTHLY_GOAL_SETTING_KEY, PAY_PERIOD_SETTING_KEY } from '@/lib/stats'

/**
 * Ghi **ngày chốt công** (P10) và **mục tiêu công** (P6) lên `/user-settings`.
 *
 * ## Vì sao web ĐƯỢC phép sửa 2 giá trị này
 *
 * Trước 2026-07-30 web chỉ **đọc**, với lý do: `PUT /user-settings` sẽ bị app ghi
 * đè ở lần "Sao lưu lên máy chủ" kế tiếp (last-writer-wins, không merge). Lý lẽ đó
 * **thiếu một nhóm người dùng**: `specs/personal_web_app/requirements.md` nói rõ
 * web phục vụ cả người *"chưa/không cài app di động"*. Với họ **không có xung đột
 * nào** — mà nếu web chỉ đọc thì họ bị kẹt ở tháng dương lịch + mục tiêu mặc định
 * 26 công **vĩnh viễn**, không có đường nào đổi.
 *
 * Rủi ro ghi đè chỉ áp cho người dùng **cả hai nền tảng**, và đó là rủi ro **đã
 * tồn tại** giữa 2 điện thoại — không phải cái được tạo ra ở đây. UI nói thẳng
 * điều đó (`settings.syncWarning`) thay vì im lặng.
 *
 * ## Chỉ gửi key mình sửa
 *
 * `upsert_many` của backend chỉ chạm đúng những key được gửi, nên ghi
 * `pay_period_end_day` **không** làm mất `last_synced_device_id`/`last_synced_at`
 * mà app dùng cho cảnh báo an toàn dữ liệu. Đừng "dọn dẹp" bằng cách gửi cả bộ.
 */

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

export async function updatePeriodSettings(input: {
  /** `0` = tháng dương lịch; `1..28` = ngày chốt công. */
  payPeriodEndDay: number
  monthlyGoal: number
}): Promise<ActionResult> {
  // Chặn ở đây chứ không chỉ ở client: Server Action là một endpoint thật, gọi
  // trực tiếp được. Giới hạn 0..28 khớp `pay_period` REQ-1.2 — 29/30/31 không hợp
  // lệ vì tháng 2 không có những ngày đó.
  if (
    !Number.isInteger(input.payPeriodEndDay) ||
    input.payPeriodEndDay < 0 ||
    input.payPeriodEndDay > 28
  ) {
    return { ok: false, errorCode: 'WEB_INVALID_PAY_PERIOD' }
  }
  if (!Number.isFinite(input.monthlyGoal) || input.monthlyGoal <= 0) {
    return { ok: false, errorCode: 'WEB_INVALID_GOAL' }
  }

  try {
    await apiFetch('/user-settings', {
      method: 'PUT',
      body: {
        items: [
          { key: PAY_PERIOD_SETTING_KEY, value: String(input.payPeriodEndDay) },
          { key: MONTHLY_GOAL_SETTING_KEY, value: String(input.monthlyGoal) },
        ],
      },
    })

    revalidatePath('/[locale]/settings', 'page')
    // Ngày chốt công đổi ranh giới KỲ → đổi mọi con số ở 3 màn còn lại. Bỏ sót
    // một cái là để người dùng nhìn số của kỳ cũ mà tưởng là kỳ mới.
    revalidatePath('/[locale]/overview', 'page')
    revalidatePath('/[locale]/entries', 'page')
    revalidatePath('/[locale]/reconcile', 'page')
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}
