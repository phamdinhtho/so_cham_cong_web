'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import { WEB_ERROR_CODE } from '@/lib/api-types'
import type { SalaryModel } from '@/lib/org'

/**
 * Mô hình lương của từng nhân sự + số ngày công chuẩn của tổ chức — O17
 * (`../../../../../specs/org_monthly_salary/`), REQ-1 và REQ-5.
 *
 * Gọi thẳng backend, KHÔNG qua BFF (`/bff/*` chỉ dành cho auth).
 */

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

/**
 * 🔴 Bốn đường, **mỗi đường phải có segment `[locale]`**.
 *
 * Thiếu `[locale]` thì khớp **0** route và **thất bại im lặng** — action trả `ok`, dữ
 * liệu cũ vẫn hiện.
 *
 * Vì sao phải làm mới cả ba màn kia chứ không chỉ `/settings`: đổi mô hình lương của một
 * người **đổi công thức tính tiền của họ**, nên mọi con số ở bảng công, đối soát và phiếu
 * công đều khác đi. Chỉ làm mới `/settings` thì người dùng lưu xong, mở đối soát, thấy
 * **số cũ**, và kết luận là lưu hỏng.
 */
function revalidateSalary() {
  for (const route of ['settings', 'entries', 'reconcile', 'slip']) {
    revalidatePath(`/[locale]/${route}`, 'page')
  }
}

/**
 * REQ-1 — đặt mô hình lương cho một nhân sự.
 *
 * ⚠️ Kiểm `base_salary > 0` ở đây **không thay thế** hai tầng phía server (service +
 * CHECK `members_salary_model_chk`). Nó chỉ để người dùng nhận một câu tiếng Việt giải
 * thích được thay vì một mã lỗi.
 */
export async function updateMemberSalary(
  memberId: string,
  salaryModel: SalaryModel,
  baseSalary?: number,
  /** O22 — đơn giá 1 giờ, bắt buộc khi `salaryModel = 'HOURLY'` (REQ-1.1). */
  hourlyRate?: number,
): Promise<ActionResult> {
  if (salaryModel === 'MONTHLY' && !(typeof baseSalary === 'number' && baseSalary > 0)) {
    return { ok: false, errorCode: WEB_ERROR_CODE.ORG_SALARY_BASE_REQUIRED }
  }
  if (salaryModel === 'HOURLY' && !(typeof hourlyRate === 'number' && hourlyRate > 0)) {
    return { ok: false, errorCode: WEB_ERROR_CODE.ORG_HOURLY_RATE_REQUIRED }
  }

  try {
    await apiFetch(`/organizations/members/${memberId}/salary`, {
      method: 'PATCH',
      body: {
        salary_model: salaryModel,
        /*
         * Chỉ gửi trường tiền của MÔ HÌNH ĐANG CHỌN. Backend tự NULL-hoá trường của
         * mô hình cũ (`update_member_salary`) — gửi kèm một số thừa ở đây chỉ tạo ra
         * câu hỏi *"số này để làm gì"* cho người đọc log.
         */
        ...(salaryModel === 'MONTHLY' ? { base_salary: baseSalary } : {}),
        ...(salaryModel === 'HOURLY' ? { hourly_rate: hourlyRate } : {}),
      },
    })
    revalidateSalary()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/**
 * O8 REQ-1 — số ngày phép năm mặc định của tổ chức.
 *
 * `0` là **hợp lệ**, không phải lỗi: có tổ chức không cho phép năm (thợ theo
 * ngày). Chặn `0` ở đây sẽ ép họ khai một con số không đúng.
 */
export async function updateAnnualLeaveDays(days: number): Promise<ActionResult> {
  if (!Number.isInteger(days) || days < 0 || days > 366) {
    return { ok: false, errorCode: WEB_ERROR_CODE.ORG_PERIOD_INVALID }
  }

  try {
    await apiFetch('/organizations', {
      method: 'PATCH',
      body: { annual_leave_days: days },
    })
    revalidateSalary()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/** REQ-5 — số ngày công chuẩn của kỳ, mẫu số của `lương ngày`. */
export async function updateStandardWorkDays(days: number): Promise<ActionResult> {
  if (!Number.isInteger(days) || days < 1 || days > 31) {
    return { ok: false, errorCode: WEB_ERROR_CODE.ORG_PERIOD_INVALID }
  }

  try {
    await apiFetch('/organizations', {
      method: 'PATCH',
      body: { standard_work_days: days },
    })
    revalidateSalary()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}
