/**
 * 应用开关：读 app_settings；本地同步缓存避免首屏闪一下
 */
import { supabase, oneOrNull } from '@/utils/supabase.js'

/** UGC 发布/分享/交流入口开关（个人主体未开放社交类目时关） */
export const LOGIN_ACTIONS_KEY = 'login_actions_visible'
/** 本地持久化，供首屏同步读取 */
const STORAGE_KEY = 'shop_setting_login_actions_v1'

/** 内存缓存 */
let cachedLoginActions = null
let cachedAt = 0
const CACHE_MS = 5 * 60 * 1000
/** 进行中的请求，多页面 onShow 共用一个 */
let inflight = null

/**
 * 同步读上次开关（无网络，防闪）
 * 从未缓存过时默认 true，避免 true 场景下按钮晚出现闪一下
 * @returns {boolean}
 */
export function peekLoginActionsVisible() {
	if (cachedLoginActions !== null) return cachedLoginActions
	try {
		const raw = uni.getStorageSync(STORAGE_KEY)
		if (raw === true || raw === 1 || raw === '1') return true
		if (raw === false || raw === 0 || raw === '0') return false
	} catch (e) {}
	return true
}

/**
 * 写入内存 + 本地
 * @param {boolean} enabled
 */
function remember(enabled) {
	cachedLoginActions = !!enabled
	cachedAt = Date.now()
	try {
		uni.setStorageSync(STORAGE_KEY, cachedLoginActions)
	} catch (e) {}
}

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
 * 是否允许 UGC 发布/分享/评论等社交入口
 * @param {{ force?: boolean }} [opts]
 * @returns {Promise<boolean>}
 */
export async function fetchLoginActionsVisible(opts = {}) {
	if (!opts.force && cachedLoginActions !== null && Date.now() - cachedAt < CACHE_MS) {
		return cachedLoginActions
	}
	if (!opts.force && inflight) return inflight

	inflight = (async () => {
		const enabled = await isSettingEnabled(LOGIN_ACTIONS_KEY, peekLoginActionsVisible())
		remember(enabled)
		return enabled
	})().finally(() => {
		inflight = null
	})

	return inflight
}

/** 清开关缓存 */
export function clearSettingsCache() {
	cachedLoginActions = null
	cachedAt = 0
	inflight = null
	try {
		uni.removeStorageSync(STORAGE_KEY)
	} catch (e) {}
}

/**
 * 新增/编辑页守卫（发起吃席、上传菜、选菜等）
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
