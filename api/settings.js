/**
 * 应用开关：读 app_settings 控制前端显隐
 */
import { supabase, oneOrNull } from '@/utils/supabase.js'

/** 登录完整操作区 + 首页发起/待吃席/底栏 */
export const LOGIN_ACTIONS_KEY = 'login_actions_visible'

/** 内存缓存，避免每个 Tab 重复打接口 */
let cachedLoginActions = null
let cachedAt = 0
const CACHE_MS = 60 * 1000

/**
 * 读取某个开关是否开启（失败时用默认值）
 * @param {string} key
 * @param {boolean} [fallback=false]
 * @returns {Promise<boolean>}
 */
export async function isSettingEnabled(key, fallback = false) {
	try {
		const { data, error } = await oneOrNull(
			supabase.from('app_settings').select('enabled').eq('key', key)
		)
		if (error || !data) return fallback
		return !!data.enabled
	} catch (e) {
		return fallback
	}
}

/**
 * 是否展示完整登录/发起相关能力（默认 false）
 * @param {{ force?: boolean }} [opts]
 * @returns {Promise<boolean>}
 */
export async function fetchLoginActionsVisible(opts = {}) {
	if (!opts.force && cachedLoginActions !== null && Date.now() - cachedAt < CACHE_MS) {
		return cachedLoginActions
	}
	const enabled = await isSettingEnabled(LOGIN_ACTIONS_KEY, false)
	cachedLoginActions = enabled
	cachedAt = Date.now()
	return enabled
}

/** 清开关缓存（后台改完立刻生效时用） */
export function clearSettingsCache() {
	cachedLoginActions = null
	cachedAt = 0
}

/**
 * 发起吃席 / 上传 / 发评等 UGC 入口守卫
 * 开关关闭时提示并回首页，返回 false
 * @param {{ silent?: boolean, fallback?: string }} [opts]
 * @returns {Promise<boolean>}
 */
export async function ensureLoginActionsVisible(opts = {}) {
	const ok = await fetchLoginActionsVisible()
	if (ok) return true
	if (!opts.silent) {
		uni.showToast({ title: '功能暂未开放', icon: 'none' })
	}
	const url = opts.fallback || '/pages/home/home'
	setTimeout(() => {
		uni.reLaunch({ url })
	}, 250)
	return false
}
