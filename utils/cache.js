/**
 * 简单本地缓存：先出旧数据，再静默刷新
 */

/**
 * 读缓存
 * @param {string} key
 * @returns {any|null}
 */
export function readCache(key) {
	try {
		const raw = uni.getStorageSync(key)
		if (raw == null || raw === '') return null
		if (typeof raw === 'string') {
			try {
				return JSON.parse(raw)
			} catch (e) {
				return null
			}
		}
		return raw
	} catch (e) {
		return null
	}
}

/**
 * 写缓存
 * @param {string} key
 * @param {any} value
 */
export function writeCache(key, value) {
	try {
		uni.setStorageSync(key, value)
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
export const HOME_CACHE_KEY = 'shop_cache_home_v1'
/** 菜单列表缓存 key */
export const MENU_CACHE_KEY = 'shop_cache_menu_v1'
