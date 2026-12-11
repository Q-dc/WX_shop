/**
 * 本地缓存：支持 TTL，先出旧数据再静默刷新
 */

/**
 * 读缓存（过期返回 null；兼容旧版直接存数组）
 * @param {string} key
 * @param {{ maxAgeMs?: number }} [opts] maxAgeMs 缺省则不过期（仍读出 data）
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
			if (typeof maxAge === 'number' && maxAge > 0 && parsed.t) {
				if (Date.now() - Number(parsed.t) > maxAge) return null
			}
			return parsed.data
		}
		// 旧格式：直接是业务数据
		return parsed
	} catch (e) {
		return null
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
/** 菜单列表 TTL：3 分钟 */
export const MENU_CACHE_TTL = 3 * 60 * 1000
