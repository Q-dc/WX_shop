/**
 * 本地缓存：stale-while-revalidate
 * - 展示用：可读过期数据，避免 Tab reLaunch 后冷刷
 * - 脏标：数据变了不清空列表，下次静默刷新
 */

/**
 * 读缓存
 * @param {string} key
 * @param {{ maxAgeMs?: number, allowStale?: boolean }} [opts]
 *   maxAgeMs：超过则视为过期；allowStale=true 时仍返回 data（默认 false 过期返回 null）
 * @returns {any|null}
 */
export function readCache(key, opts = {}) {
	try {
		const raw = uni.getStorageSync(key)
		if (raw == null || raw === '') return null
		let parsed = raw
		if (typeof raw === 'string') {
			try {
				parsed = JSON.parse(raw)
			} catch (e) {
				return null
			}
		}
		// 新格式 { t, data }
		if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && 'data' in parsed) {
			const maxAge = opts.maxAgeMs
			const expired =
				typeof maxAge === 'number' &&
				maxAge > 0 &&
				parsed.t &&
				Date.now() - Number(parsed.t) > maxAge
			if (expired && !opts.allowStale) return null
			return parsed.data
		}
		// 旧格式：直接是业务数据
		return parsed
	} catch (e) {
		return null
	}
}

/**
 * 缓存写入时间（无则 0）
 * @param {string} key
 */
export function readCacheTime(key) {
	try {
		const raw = uni.getStorageSync(key)
		if (raw == null || raw === '') return 0
		const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
		if (parsed && typeof parsed === 'object' && parsed.t) return Number(parsed.t) || 0
		return 0
	} catch (e) {
		return 0
	}
}

/**
 * 写缓存（带时间戳）
 * @param {string} key
 * @param {any} value
 */
export function writeCache(key, value) {
	try {
		uni.setStorageSync(key, { t: Date.now(), data: value })
	} catch (e) {}
}

/**
 * 清缓存
 * @param {string} key
 */
export function clearCache(key) {
	try {
		uni.removeStorageSync(key)
	} catch (e) {}
	clearDirty(key)
}

/**
 * 脏标 key
 * @param {string} key
 */
function dirtyKey(key) {
	return String(key) + '__dirty'
}

/**
 * 标记需静默刷新（保留旧列表给首屏）
 * @param {string} key
 */
export function markDirty(key) {
	try {
		uni.setStorageSync(dirtyKey(key), 1)
	} catch (e) {}
}

/**
 * 是否脏
 * @param {string} key
 */
export function isDirty(key) {
	try {
		return !!uni.getStorageSync(dirtyKey(key))
	} catch (e) {
		return false
	}
}

/**
 * 清脏标
 * @param {string} key
 */
export function clearDirty(key) {
	try {
		uni.removeStorageSync(dirtyKey(key))
	} catch (e) {}
}

/**
 * 把一条菜插到菜单缓存最前（上传后立刻可见）
 * @param {object} dish
 */
export function prependMenuDish(dish) {
	if (!dish || !dish.id) return
	try {
		const list = readCache(MENU_CACHE_KEY, { allowStale: true }) || []
		const next = [dish].concat(list.filter((d) => d && d.id !== dish.id))
		writeCache(MENU_CACHE_KEY, next.slice(0, 40))
		markDirty(MENU_CACHE_KEY)
	} catch (e) {}
}

/** 吃席列表缓存 key */
export const HOME_CACHE_KEY = 'shop_cache_home_v2'
/** 菜单列表缓存 key */
export const MENU_CACHE_KEY = 'shop_cache_menu_v2'
/** 首页 banner 图缓存 */
export const HERO_CACHE_KEY = 'shop_cache_hero_v1'

/** 首页列表默认 TTL：3 分钟 */
export const HOME_CACHE_TTL = 3 * 60 * 1000
/** Banner 图 TTL：10 分钟 */
export const HERO_CACHE_TTL = 10 * 60 * 1000
/** 菜单列表新鲜窗口：45 秒内且无脏标可跳过请求 */
export const MENU_FRESH_MS = 45 * 1000
/** 菜单展示缓存可读多久的旧数据（仍会静默刷新） */
export const MENU_CACHE_TTL = 30 * 60 * 1000
