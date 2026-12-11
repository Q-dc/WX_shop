/**
 * 评论：吃席与菜品共用 comments 表
 * comment_count 由数据库触发器在插入时 +1
 */
import { supabase, withReturning, oneRequired } from '@/utils/supabase.js'
import { getLocalProfile, requireAuthUserId } from '@/api/auth.js'
import { markDirty, MENU_CACHE_KEY, HOME_CACHE_KEY } from '@/utils/cache.js'

/**
 * 把接口错误抛成 Error
 * @param {{ message?: string } | null} error
 * @param {string} fallback
 */
function raise(error, fallback) {
	if (error) throw new Error(error.message || fallback)
}

/**
 * 修正历史错误的头像公开地址
 * @param {string} url
 */
function normalizeAvatarUrl(url) {
	if (!url) return ''
	return String(url).replace(
		'/storage/v1/object/avatars/public/',
		'/storage/v1/object/public/avatars/'
	)
}

/**
 * 拉取评论（与吃席详情同一套 supabase 查询）
 * @param {'plan'|'dish'} targetType
 * @param {string} targetId
 */
export async function fetchComments(targetType, targetId) {
	const type = String(targetType || '').trim()
	const id = String(targetId || '').trim()
	if (!type || !id) return []

	// 不加 order：适配器拼 nullslast 偶发异常；本地排序更稳
	const res = await supabase
		.from('comments')
		.select(
			'id,target_type,target_id,user_id,username_snapshot,avatar_snapshot,content,created_at'
		)
		.eq('target_type', type)
		.eq('target_id', id)

	const data = res && res.data
	const error = res && res.error
	// 仅真实错误才抛；空对象 / 无 message 不挡数据
	if (error && (error.message || error.code)) {
		raise(error, '加载评论失败')
	}

	const rows = Array.isArray(data) ? data.slice() : []
	rows.sort((a, b) => {
		const ta = new Date((a && a.created_at) || 0).getTime()
		const tb = new Date((b && b.created_at) || 0).getTime()
		return tb - ta
	})
	return rows.map((row) => ({
		id: row.id,
		target_type: row.target_type,
		target_id: row.target_id,
		user_id: row.user_id,
		username_snapshot: row.username_snapshot || '微信用户',
		avatar_snapshot: normalizeAvatarUrl(row.avatar_snapshot),
		content: row.content || '',
		created_at: row.created_at
	}))
}

/**
 * 发表评论
 * @param {{ targetType: 'plan'|'dish', targetId: string, content: string }} payload
 */
export async function createComment(payload) {
	const userId = await requireAuthUserId()
	const content = String(payload.content || '').trim()
	if (!content) throw new Error('请先写点什么')
	if (content.length > 200) throw new Error('评论最多 200 字')
	const profile = getLocalProfile() || {}
	const row = await oneRequired(
		withReturning(
			supabase.from('comments').insert({
				target_type: payload.targetType,
				target_id: payload.targetId,
				user_id: userId,
				username_snapshot: profile.nickname || '微信用户',
				avatar_snapshot: normalizeAvatarUrl(profile.avatar_url || ''),
				content
			})
		).select('*'),
		'评论失败，请重新登录后再试'
	)
	// 脏标静默刷新，不清空列表缓存（避免 Tab 回菜单冷刷）
	if (payload.targetType === 'dish') markDirty(MENU_CACHE_KEY)
	if (payload.targetType === 'plan') markDirty(HOME_CACHE_KEY)
	return {
		...row,
		avatar_snapshot: normalizeAvatarUrl(row.avatar_snapshot || profile.avatar_url || '')
	}
}
