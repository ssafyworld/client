import type { Equipment } from '@/utils/equipment'

import { request } from './http'

export const CAMPUS_OPTIONS = [
  { value: 'SEOUL', label: '서울' },
  { value: 'DAEJEON', label: '대전' },
  { value: 'GWANGJU', label: '광주' },
  { value: 'GUMI', label: '구미' },
  { value: 'BUULGYEONG', label: '부울경' },
] as const

export type Campus = (typeof CAMPUS_OPTIONS)[number]['value']

export interface Me {
  id: number
  username: string
  nickname: string | null
  real_name: string
  student_id: string
  campus: Campus
  class_number: number
  avatar_colors: string[] | null
  expression: string
  equipment: Equipment
}

export interface AppearancePatch extends Partial<Equipment> {
  avatar_colors?: string[]
  expression?: string
}

export interface SignupPayload {
  username: string
  password: string
  real_name: string
  student_id: string
  campus: Campus | ''
  class_number: number | ''
  mattermost_username: string
  verification_code: string
}

export interface LoginPayload {
  username: string
  password: string
}

export const authApi = {
  requestMattermostCode: (mattermost_username: string) =>
    request<void>('POST', '/api/auth/mattermost/code/', { mattermost_username }),
  signup: (payload: SignupPayload) => request<Me>('POST', '/api/auth/signup/', payload),
  login: (payload: LoginPayload) => request<Me>('POST', '/api/auth/login/', payload),
  logout: () => request<void>('POST', '/api/auth/logout/'),
  me: () => request<Me>('GET', '/api/auth/me/'),
  setNickname: (nickname: string) => request<Me>('PUT', '/api/auth/me/nickname/', { nickname }),
  updateAppearance: (patch: AppearancePatch) => request<Me>('PATCH', '/api/auth/me/appearance/', patch),
}

export function hasAvatar(user: Me) {
  return user.nickname !== null && user.avatar_colors !== null
}
