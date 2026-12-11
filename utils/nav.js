/**
 * 页面跳转兜底（主 Tab 用 reLaunch，与底栏一致）
 */

/** 底部三个主入口 */
const TAB_PATHS = {
	'/pages/home/home': true,
	'/pages/menu/menu': true,
	'/pages/profile/profile': true
}

/**
 * 是否为主 Tab 页
 * @param {string} url
 */
export function isTabPage(url) {
	const path = String(url || '').split('?')[0]
	return !!TAB_PATHS[path]
}

/**
 * 跳到主入口页
 * @param {string} url
 */
export function goTab(url) {
	const path = String(url || '').split('?')[0]
	uni.reLaunch({ url: path })
}

/**
 * 无法返回时的兜底跳转
 * @param {string} url
 */
export function goFallback(url) {
	uni.reLaunch({ url: String(url || '').split('?')[0] || '/pages/home/home' })
}
