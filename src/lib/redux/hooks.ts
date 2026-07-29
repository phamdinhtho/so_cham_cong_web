import { useDispatch, useSelector, type TypedUseSelectorHook } from 'react-redux'
import type { AppDispatch, RootState } from './store'

// Bọc lại useDispatch/useSelector đã gắn type — dùng 2 hook này ở component,
// không import useDispatch/useSelector trần từ react-redux (mất type RootState/AppDispatch).
export const useAppDispatch: () => AppDispatch = useDispatch
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector
