'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { ApiError, WEB_ERROR_CODE } from '@/lib/api-types'
import { apiErrorCode } from '@/lib/api-errors'

/**
 * Server Actions ghi **bản ghi công cấp tổ chức** — spec
 * `../../../../../../specs/org_attendance_entry/`.
 *
 * Trước file này, web **chỉ đọc** được bản ghi công tổ chức: mọi tham chiếu
 * `/entries?scope=org` trong repo đều là `GET`. Backend đã hoàn thiện đường ghi từ
 * `org_entries` (`[api]` 13/13), nên chủ doanh nghiệp mở web **xem được** bảng công,
 * **in được** phiếu công, mà **không nhập được công**.
 *
 * 🔴 **Thiếu `?scope=org` ⇒ `personal`, và nó KHÔNG báo lỗi.**
 *
 * Đó là mặc định của backend và phải như vậy — app v1.x đang chạy trên máy người
 * dùng thật không bao giờ gửi tham số này. Hệ quả cho **file này** nặng hơn mọi file
 * action org khác: quên `?scope=org` ở đây nghĩa là **ghi một ngày công vào bản ghi
 * cá nhân của chính người đang đăng nhập**, trả `200 OK`, và người chấm tin rằng đã
 * chấm cho nhân viên. Không có lỗi nào để lần theo.
 *
 * Vì vậy mọi đường dẫn đi qua `ORG_SCOPE` — không viết chuỗi rời từng chỗ.
 */

/** 🔴 Thiếu là rơi về đường **cá nhân** trong im lặng. Không nội suy, không viết tay. */
const ORG_SCOPE = 'scope=org'

export interface ActionResult {
  ok: boolean
  errorCode?: string
  /** 0.6 / REQ-4 — chỉ `createOrgEntry`: ngày có đơn nghỉ đã duyệt. Không phải lỗi. */
  leaveConflict?: { leave_request_id: string; leave_type: string; start_date: string; end_date: string } | null
}

export interface CreateOrgEntryInput {
  /** `organization_members.id` của người **bị chấm** — không phải `users.id`. */
  member_id: string
  work_type_id: string
  /** `yyyy-MM-dd`. */
  date: string
  hours: number
  note?: string | null
  /**
   * Công trình / địa điểm — **tuỳ chọn** (O12 REQ-2.2, chốt OQ-3).
   *
   * 🔴 Đây là **ngữ cảnh để lọc và báo cáo, KHÔNG phải trục phân quyền.** Phạm vi
   * quyền của Quản lý đi theo **nhân sự** (xem `specs/org_teams/`) — đừng để bất kỳ
   * luật quyền nào, ở web hay backend, đọc field này.
   */
  workplace_id?: string | null
  /**
   * O23 — nhập hộ trọn ca bằng cặp mốc ISO. **Cả hai hoặc không cái nào**
   * (server enforce); có cặp thì `hours` gửi kèm bị server bỏ qua và tính
   * lại từ cặp mốc.
   */
  clock_in?: string
  clock_out?: string
}

export interface UpdateOrgEntryInput {
  work_type_id?: string
  date?: string
  hours?: number
  note?: string | null
  /** Công trình — gửi `null` là **bỏ gán**, khác hẳn không gửi gì. */
  workplace_id?: string | null
  /**
   * Lý do sửa — **bắt buộc với Chủ**, tuỳ chọn với Quản lý (REQ-9.1/9.2).
   *
   * Server enforce (`assert_reason_when_owner_edits`), nhưng UI phải chặn **trước**:
   * REQ-9.3 nói rõ không được để người dùng bấm Lưu rồi mới nhận 400.
   */
  reason?: string
  /** O23 — sửa/điền cặp mốc (đường xử lý "thiếu giờ ra"). Cùng luật với Create. */
  clock_in?: string
  clock_out?: string
}

/**
 * ⚠️ Đường dẫn phải là khuôn route **`/[locale]/entries`**, không phải `/entries`.
 *
 * Mọi trang nằm dưới `[locale]`, nên `revalidatePath('/entries')` khớp **không** route
 * nào và thất bại **im lặng**: action trả `ok`, bảng vẫn hiện dữ liệu cũ, người dùng
 * bấm lại lần nữa và tạo **bản ghi trùng**. Bẫy này đã có tiền lệ trong repo
 * (`org/actions.ts`, `settings/org-work-type-actions.ts`).
 *
 * Revalidate luôn `/overview` (ma trận bảng công tháng) và `/slip` (phiếu công): một
 * bản ghi công mới đổi số của **cả ba** màn. Bỏ sót thì hai màn kia hiện số cũ và
 * người dùng không biết nên tin màn nào.
 */
function revalidateAttendance() {
  revalidatePath('/[locale]/entries', 'page')
  revalidatePath('/[locale]/overview', 'page')
  revalidatePath('/[locale]/slip', 'page')
}

/**
 * Chấm công cho một nhân sự.
 *
 * ✅ **`workplace_id` gửi được** (`specs/org_workplaces/` A6/W8): công trình cấp tổ
 * chức tồn tại, `create_org` lưu nó, `update_org` nhận nó — xác minh qua
 * `assert_org_owned`, KHÔNG phải `assert_owned` (cái đó lọc theo `user_id`).
 *
 * ⚠️ **Tuỳ chọn, không bắt buộc** (OQ-3) — ô chọn phải có mục "không gán công trình".
 *
 * ⚪ **Không gửi `status`** — trạng thái do server quyết theo `require_approval`
 * (`resolve_status`, `org_entries` REQ-8). Web tự đặt trạng thái là dựng **luật thứ
 * hai** cho cùng một quyết định, và hai luật đó sẽ lệch nhau.
 */
export async function createOrgEntry(input: CreateOrgEntryInput): Promise<ActionResult> {
  try {
    const created = await apiFetch<{
      leave_conflict?: { leave_request_id: string; leave_type: string; start_date: string; end_date: string } | null
    } | null>(`/entries?${ORG_SCOPE}`, {
      method: 'POST',
      body: {
        member_id: input.member_id,
        work_type_id: input.work_type_id,
        date: input.date,
        hours: input.hours,
        // `null` khi trống, không phải chuỗi rỗng: `''` là một ghi chú "có nội dung
        // rỗng", còn `null` là "không có ghi chú".
        note: input.note?.trim() ? input.note.trim() : null,
        ...(input.workplace_id !== undefined && { workplace_id: input.workplace_id }),
        ...(input.clock_in !== undefined && { clock_in: input.clock_in }),
        ...(input.clock_out !== undefined && { clock_out: input.clock_out }),
      },
    })
    revalidateAttendance()
    // 0.6 / REQ-4 — ngày có đơn nghỉ đã duyệt: KHÔNG phải lỗi, nhưng phải nói ra.
    return { ok: true, leaveConflict: created?.leave_conflict ?? null }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/**
 * Sửa một bản ghi công của tổ chức.
 *
 * Chỉ gửi field **có mặt**: hai Quản lý có thể sửa cùng một bảng công, nên gửi cả bộ
 * mỗi lần là **ghi đè** những trường người khác vừa đổi bằng giá trị mình đọc từ
 * trước.
 *
 * ⚠️ **Không gọi hàm này khi người dùng chưa đổi gì.**
 * `assert_reason_when_owner_edits` chạy **trước** `compute_changes` ở server, nên Chủ
 * sẽ nhận **400** dù cuối cùng không có dòng nhật ký nào được ghi. Nơi so sánh với giá
 * trị ban đầu là component, không phải đây — server không biết "người dùng có chạm
 * vào ô nào không".
 */
export async function updateOrgEntry(
  id: string,
  input: UpdateOrgEntryInput,
): Promise<ActionResult> {
  try {
    await apiFetch(`/entries/${id}?${ORG_SCOPE}`, {
      method: 'PUT',
      body: {
        ...(input.work_type_id !== undefined && { work_type_id: input.work_type_id }),
        ...(input.date !== undefined && { date: input.date }),
        ...(input.hours !== undefined && { hours: input.hours }),
        ...(input.note !== undefined && { note: input.note?.trim() ? input.note.trim() : null }),
        // `!== undefined` chứ không truthy: gửi `null` là **bỏ gán công trình**, một
        // thao tác hợp lệ và khác hẳn "không gửi gì".
        ...(input.workplace_id !== undefined && { workplace_id: input.workplace_id }),
        ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
        ...(input.clock_in !== undefined && { clock_in: input.clock_in }),
        ...(input.clock_out !== undefined && { clock_out: input.clock_out }),
      },
    })
    revalidateAttendance()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/**
 * Xoá **mềm** một bản ghi công của tổ chức (`deleted_at`).
 *
 * 🔴 `reason` đi trong **body của `DELETE`**, không phải `?reason=`.
 *
 * Lý do: `reason` là chữ người dùng viết **về người khác** (*"Tư nghỉ vì tang gia"*).
 * Đưa vào URL nghĩa là nó nằm trong access log của proxy dạng chữ thô, vô thời hạn,
 * cho cả người không có quyền đọc dữ liệu tổ chức đó.
 *
 * ⚠️ **Rủi ro đã biết**: một số proxy **cắt body của `DELETE`** → Chủ nhận
 * `400 "Phải nhập lý do…"` **dù đã nhập**. Đây là lý do `tasks.md` A9 bắt buộc kiểm
 * qua đúng đường triển khai thật, không chỉ localhost. Nếu bị cắt: lùi về `?reason=`.
 */
export async function deleteOrgEntry(id: string, reason?: string): Promise<ActionResult> {
  try {
    await apiFetch(`/entries/${id}?${ORG_SCOPE}`, {
      method: 'DELETE',
      ...(reason?.trim() ? { body: { reason: reason.trim() } } : {}),
    })
    revalidateAttendance()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// O23 — chấm giờ vào–ra (`specs/clock_in_out/` W5)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * `ActionResult` + `details` của lỗi backend.
 *
 * Cần cho đúng một chỗ: `ORG_013` mang khung giờ (`shift_start`/`shift_end`)
 * để `OrgClockCard` in được *"Ngoài khung giờ chấm (08:00–17:30)"* thay vì
 * một câu chung chung — K7, và là lý do `details` tồn tại ở mã lỗi đó.
 * `ActionResult` thường không mang details; đừng mở rộng ngược các action cũ.
 */
export interface ClockActionResult extends ActionResult {
  details?: Record<string, unknown>
}

function clockFailure(error: unknown): ClockActionResult {
  return {
    ok: false,
    errorCode: apiErrorCode(error) ?? undefined,
    details:
      error instanceof ApiError && typeof error.details === 'object' && error.details !== null
        ? (error.details as Record<string, unknown>)
        : undefined,
  }
}

/**
 * Vào ca — cho CHÍNH người đang đăng nhập. **Không gửi mốc giờ nào**: giờ là
 * của server (REQ-1.3); client gửi được giờ thì "vào ca lúc 8h" chỉ là lời khai.
 */
export async function clockIn(
  workTypeId: string,
  workplaceId?: string | null,
  /** O6a — vị trí trình duyệt (ca bật `require_location`). Web không có API
   *  phát hiện mock nên `location_mocked` luôn `false` — lớp bán kính + người
   *  duyệt xử phần còn lại (REQ-5). */
  geo?: { lat: number; lng: number; accuracy_m: number } | null,
  /** O6b — UUID trình duyệt (lib/device.ts); máy lạ → server treo chờ duyệt. */
  deviceId?: string | null,
): Promise<ClockActionResult> {
  try {
    await apiFetch(`/entries/clock-in?${ORG_SCOPE}`, {
      method: 'POST',
      body: {
        work_type_id: workTypeId,
        ...(workplaceId ? { workplace_id: workplaceId } : {}),
        ...(geo ? { ...geo, location_mocked: false } : {}),
        ...(deviceId ? { device_id: deviceId } : {}),
      },
    })
    revalidateAttendance()
    return { ok: true }
  } catch (error) {
    return clockFailure(error)
  }
}

/** Tan ca — đóng bản ghi mở của chính mình. Quá 16h server trả `ORG_014`. */
export async function clockOut(
  entryId: string,
  geo?: { lat: number; lng: number; accuracy_m: number } | null,
  deviceId?: string | null,
): Promise<ClockActionResult> {
  try {
    await apiFetch(`/entries/${entryId}/clock-out?${ORG_SCOPE}`, {
      method: 'POST',
      body: {
        ...(geo ? { ...geo, location_mocked: false } : {}),
        ...(deviceId ? { device_id: deviceId } : {}),
      },
    })
    revalidateAttendance()
    return { ok: true }
  } catch (error) {
    return clockFailure(error)
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Duyệt / từ chối bản ghi chờ — `../../specs/org_entry_approval/` REQ-3
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Quyền theo `approval_mode` enforce ở **server** (`assert_can_approve_entries`):
 * `owner` → chỉ Chủ (403 `ORG_004`) · `manager`/`auto` → Chủ + Quản lý (`ORG_005`).
 * Web chỉ quyết render (xem `lib/org-approval.ts`) — bố cục, không phải bảo mật.
 *
 * `ORG_016` (409) = bản ghi đã được xử lý rồi — người khác vừa duyệt trước;
 * revalidate không chạy ở nhánh lỗi nên nơi gọi phải tự `router.refresh()` để
 * danh sách hết cũ.
 */
export async function approveOrgEntry(entryId: string): Promise<ActionResult> {
  try {
    await apiFetch(`/entries/${entryId}/approve?${ORG_SCOPE}`, { method: 'POST' })
    revalidateAttendance()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/**
 * `reason` BẮT BUỘC (REQ-3.2) — chặn ở đây ngoài việc UI đã chặn: action là
 * đường mọi lời gọi phải đi qua. Đi trong body, không query param — chữ viết
 * về quyết định trên công của người khác không được nằm trong access log.
 */
export async function rejectOrgEntry(entryId: string, reason: string): Promise<ActionResult> {
  const trimmed = reason.trim()
  if (!trimmed) return { ok: false, errorCode: WEB_ERROR_CODE.ORG_REASON_REQUIRED }
  try {
    await apiFetch(`/entries/${entryId}/reject?${ORG_SCOPE}`, {
      method: 'POST',
      body: { reason: trimmed },
    })
    revalidateAttendance()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}
