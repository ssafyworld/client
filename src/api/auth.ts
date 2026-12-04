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
}

export interface SignupPayload {
  username: string
  password: string
  real_name: string
  student_id: string
  campus: Campus | ''
  class_number: number | ''
}

export interface LoginPayload {
  username: string
  password: string
}

export const authApi = {
  signup: (payload: SignupPayload) => request<Me>('POST', '/api/auth/signup/', payload),
  login: (payload: LoginPayload) => request<Me>('POST', '/api/auth/login/', payload),
  logout: () => request<void>('POST', '/api/auth/logout/'),
  me: () => request<Me>('GET', '/api/auth/me/'),
  setNickname: (nickname: string) => request<Me>('PUT', '/api/auth/me/nickname/', { nickname }),
  setAvatarColors: (colors: string[]) =>
    request<Me>('PUT', '/api/auth/me/avatar-colors/', { avatar_colors: colors }),
}

export function hasAvatar(user: Me) {
  return user.nickname !== null && user.avatar_colors !== null
}
