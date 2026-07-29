import { combineReducers, configureStore } from '@reduxjs/toolkit'

// `combineReducers({})` (object rỗng) không phải reducer hợp lệ — Redux throw
// "Store does not have a valid reducer". Thêm slice thật thì xoá `placeholder`
// này (xem .claude/commands/new-store.md) — đây chỉ là chỗ giữ tối thiểu để
// `configureStore` không lỗi khi chưa có slice nào.
const rootReducer = combineReducers({
  placeholder: (state: null = null) => state,
})

export const store = configureStore({
  reducer: rootReducer,
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
