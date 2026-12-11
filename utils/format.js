/**
 * 吃席时间、评论时间与教程平台文案
 */

/** 菜品无图时的本地占位图 */
export const DISH_DEFAULT = '/static/dish-default.png'

/** 教程平台编码 → 中文名（对齐 Figma 参考软件） */
export const PLATFORM_LABELS = {
	xiaohongshu: '小红书',
	douyin: '抖音',
	bilibili: '哔哩哔哩',
	'wechat-channels': '微信视频号',
	'wechat-official': '微信公众号',
	xiachufang: '下厨房',
	web: '网页',
	other: '其他',
	/** 兼容旧数据 */
	channels: '微信视频号',
	kuaishou: '快手'
}

/** 平台选择器选项，顺序与 PLATFORM_LABELS 一致 */
export const PLATFORM_OPTIONS = Object.keys(PLATFORM_LABELS).map((value) => ({
	value,
	label: PLATFORM_LABELS[value]
}))

/**
 * 平台展示文案；选「其他」时用自定义名称
 * @param {string} platform
 * @param {string} [other]
 */
export function platformLabel(platform, other) {
	if (!platform) return ''
	if (platform === 'other') return String(other || '').trim() || PLATFORM_LABELS.other
	return PLATFORM_LABELS[platform] || platform
}

/**
 * 菜品封面：默认图或上传图
 * @param {{ image_url?: string, use_default_image?: boolean }} dish
 */
export function dishCover(dish) {
	if (!dish || dish.use_default_image || !dish.image_url) return DISH_DEFAULT
	return dish.image_url
}

/**
 * 席面菜品封面：优先现图，其次快照
 * @param {{ dish_image_snapshot?: string, dishes?: object }} item
 */
export function planItemCover(item) {
	const dish = item && item.dishes
	if (dish && !dish.use_default_image && dish.image_url) return dish.image_url
	if (item && item.dish_image_snapshot) return item.dish_image_snapshot
	return DISH_DEFAULT
}

/** 补零 */
function pad(n) {
	return `${n}`.padStart(2, '0')
}

/** 是否同一天 */
function sameDay(a, b) {
	return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

/**
 * 吃席时间：今晚 / 今早 / 明天 / 日期
 * @param {string} iso
 */
export function formatDiningTime(iso) {
	if (!iso) return ''
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return ''
	const now = new Date()
	const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
	if (sameDay(d, now)) {
		if (d.getHours() >= 16) return `今晚 ${hm}`
		if (d.getHours() < 11) return `今早 ${hm}`
		return `今天 ${hm}`
	}
	const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
	if (sameDay(d, tomorrow)) return `明天 ${hm}`
	const week = ['日', '一', '二', '三', '四', '五', '六']
	const year = d.getFullYear() !== now.getFullYear() ? `${d.getFullYear()}年` : ''
	return `${year}${d.getMonth() + 1}月${d.getDate()}日 周${week[d.getDay()]} ${hm}`
}

/**
 * 评论时间：刚刚 / 分钟前 / 昨天
 * @param {string} iso
 */
export function formatCommentTime(iso) {
	if (!iso) return ''
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return ''
	const now = new Date()
	const diff = now.getTime() - d.getTime()
	const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
	if (diff >= 0 && diff < 60 * 1000) return '刚刚'
	if (diff >= 0 && diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)}分钟前`
	if (sameDay(d, now)) return `${Math.max(1, Math.floor(diff / 3600000))}小时前`
	const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
	if (sameDay(d, yest)) return `昨天 ${hm}`
	const year = d.getFullYear() !== now.getFullYear() ? `${d.getFullYear()}年` : ''
	return `${year}${d.getMonth() + 1}月${d.getDate()}日 ${hm}`
}

/**
 * 手机号打码
 * @param {string} phone
 */
export function maskPhone(phone) {
	const s = String(phone || '')
	if (s.length < 7) return s || '—'
	return `${s.slice(0, 3)}****${s.slice(-4)}`
}

/**
 * 今天 0 点的 ISO，首页用来滤掉已过期的席
 */
export function startOfTodayISO() {
	const now = new Date()
	return new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
}

/** 今天 YYYY-MM-DD */
export function todayString() {
	const now = new Date()
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/**
 * 日期 + 时间合成 ISO（按本地时区）
 * @param {string} dateStr YYYY-MM-DD
 * @param {string} timeStr HH:mm
 */
export function toISODateTime(dateStr, timeStr) {
	const [y, m, d] = String(dateStr || '').split('-').map((n) => Number(n))
	const [hh, mm] = String(timeStr || '').split(':').map((n) => Number(n))
	if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) return ''
	return new Date(y, m - 1, d, hh, mm, 0).toISOString()
}

/**
 * ISO 拆回日期与时间，用于恢复草稿
 * @param {string} iso
 */
export function splitDateTime(iso) {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return null
	return {
		date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
		time: `${pad(d.getHours())}:${pad(d.getMinutes())}`
	}
}
