'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'

/**
 * Server Actions ghi **ca xếp** (O7 — `../../specs/org_shift_schedule/`).
 * Khuôn Server Action như mọi thao tác org (KHÔNG BFF).
 *
 * Quyền server enforce: Chủ + Quản lý (`assert_can_write_entries`); trùng
 * (người, ca, ngày) → `ORG_019`. Xoá không cần lý do — kế hoạch, không phải
 * chứng từ (REQ-1.2), nên không có prompt lý do nào ở phía gọi.
 */

export interface ShiftActionResult {
  ok: boolean
  errorCode?: string
}

/*
 * 🔴 `revalidatePath` PHẢI mang segment `[locale]` — thiếu nó là khớp 0
 * route và thất bại im lặng (bẫy đã ghi ở spec-design). Revalidate cả
 * `/overview` vì dải đối chiếu ở đó đọc cùng dữ liệu.
 */
function revalidateShiftPages(): void {
  revalidatePath('/[locale]/org/shifts', 'page')
  revalidatePath('/[locale]/overview', 'page')
}

export async function createShiftAssignment(input: {
  member_id: string
  work_type_id: string
  date: string
}): Promise<ShiftActionResult> {
  try {
    await apiFetch('/shift-assignments?scope=org', {
      method: 'POST',
      body: {
        member_id: input.member_id,
        work_type_id: input.work_type_id,
        date: input.date,
      },
    })
    revalidateShiftPages()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

export async function deleteShiftAssignment(id: string): Promise<ShiftActionResult> {
  try {
    await apiFetch(`/shift-assignments/${id}?scope=org`, { method: 'DELETE' })
    revalidateShiftPages()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

// ── Vòng 2 — suất ca mở + tự đăng ký (REQ-6 → 8) ─────────────────────────

export async function createShiftOpening(input: {
  work_type_id: string
  date: string
  capacity: number
}): Promise<ShiftActionResult> {
  try {
    await apiFetch('/shift-openings?scope=org', { method: 'POST', body: input })
    revalidateShiftPages()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

export async function updateShiftOpening(
  id: string,
  input: { capacity: number },
): Promise<ShiftActionResult> {
  try {
    await apiFetch(`/shift-openings/${id}?scope=org`, { method: 'PUT', body: input })
    revalidateShiftPages()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/** Đóng suất — KHÔNG đụng người đã đăng ký (REQ-6). */
export async function deleteShiftOpening(id: string): Promise<ShiftActionResult> {
  try {
    await apiFetch(`/shift-openings/${id}?scope=org`, { method: 'DELETE' })
    revalidateShiftPages()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/** REQ-7 — tự đăng ký, luôn cho CHÍNH MÌNH (server tự lấy membership). */
export async function registerShift(openingId: string): Promise<ShiftActionResult> {
  try {
    await apiFetch('/shift-assignments/register?scope=org', {
      method: 'POST',
      body: { opening_id: openingId },
    })
    revalidateShiftPages()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

// ── Vòng 3 — đổi ca + xác nhận ca (`../../specs/org_shift_swap/`) ─────────
//
// Lỗi riêng: ORG_045 (ca đang có người nhường), ORG_046 (đề nghị vừa đổi
// trạng thái — bấm chậm hơn người khác), ORG_047 (ngày của ca đã qua).
// Server chặn thật mọi luật (chính chủ, scope O12, trùng ca) — action chỉ
// chuyển lỗi về copy nghiệp vụ qua `api-errors.ts`.

/** REQ-1 — nhường ca của CHÍNH MÌNH (server kiểm chính chủ + ngày). */
export async function requestSwap(shiftAssignmentId: string): Promise<ShiftActionResult> {
  try {
    await apiFetch('/shift-swaps?scope=org', {
      method: 'POST',
      body: { shift_assignment_id: shiftAssignmentId },
    })
    revalidateShiftPages()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/** REQ-1.2 — huỷ đề nghị của mình khi chưa được duyệt. */
export async function cancelSwap(swapId: string): Promise<ShiftActionResult> {
  try {
    await apiFetch(`/shift-swaps/${swapId}?scope=org`, { method: 'DELETE' })
    revalidateShiftPages()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/** REQ-2 — nhận ca người khác nhường (server chặn tự nhận + trùng ca). */
export async function claimSwap(swapId: string): Promise<ShiftActionResult> {
  try {
    await apiFetch(`/shift-swaps/${swapId}/claim?scope=org`, { method: 'POST' })
    revalidateShiftPages()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/** REQ-2.1 — người nhận rút lại trước khi duyệt, đề nghị mở lại. */
export async function unclaimSwap(swapId: string): Promise<ShiftActionResult> {
  try {
    await apiFetch(`/shift-swaps/${swapId}/claim?scope=org`, { method: 'DELETE' })
    revalidateShiftPages()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/** REQ-3 — duyệt: server đổi chủ ca + reset xác nhận trong 1 transaction. */
export async function approveSwap(swapId: string): Promise<ShiftActionResult> {
  try {
    await apiFetch(`/shift-swaps/${swapId}/approve?scope=org`, { method: 'POST' })
    revalidateShiftPages()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/** REQ-3 — từ chối; ca giữ nguyên chủ. */
export async function rejectSwap(swapId: string): Promise<ShiftActionResult> {
  try {
    await apiFetch(`/shift-swaps/${swapId}/reject?scope=org`, { method: 'POST' })
    revalidateShiftPages()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/** REQ-4 — xác nhận ca của mình, idempotent (bấm lại giữ mốc đầu). */
export async function confirmShift(shiftAssignmentId: string): Promise<ShiftActionResult> {
  try {
    await apiFetch(`/shift-assignments/${shiftAssignmentId}/confirm?scope=org`, {
      method: 'POST',
    })
    revalidateShiftPages()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/** REQ-2 — ô đích đã có bị bỏ qua, trả về số đã chép/bỏ để UI nói đúng. */
export async function copyWeek(input: {
  source_week_start: string
  target_week_start: string
}): Promise<ShiftActionResult & { copied?: number; skipped?: number }> {
  try {
    const data = await apiFetch<{ copied: number; skipped: number }>(
      '/shift-assignments/copy-week?scope=org',
      {
        method: 'POST',
        body: {
          source_week_start: input.source_week_start,
          target_week_start: input.target_week_start,
        },
      },
    )
    revalidateShiftPages()
    return { ok: true, copied: data.copied, skipped: data.skipped }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}
