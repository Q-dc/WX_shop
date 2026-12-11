/**
 * 评论：吃席与菜品共用 comments 表
 * comment_count 由数据库触发器在插入时 +1
 */
import { supabase, withReturning, oneRequired } from '@/utils/supabase.js'
import { getLocalProfile, requireAuthUserId } from '@/api/auth.js'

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
 * 快照缺头像时，用 profiles 当前头像补上（仅展示，不回写）
 * @param {Array<object>} rows
 */
async function fillMissingAvatars(rows) {
	const list = rows || []
	const needIds = []
	list.forEach((row) => {
		if (row && row.user_id && !normalizeAvatarUrl(row.avatar_snapshot)) {
			needIds.push(row.user_id)
		}
	})
	if (!needIds.length) {
		return list.map((row) => ({
			...row,
			avatar_snapshot: normalizeAvatarUrl(row.avatar_snapshot)
		}))
	}
	const uniq = Array.from(new Set(needIds))
	const { data, error } = await supabase
		.from('profiles')
		.select('id, avatar_url, nickname')
		.in('id', uniq)
	if (error) {
		return list.map((row) => ({
			...row,
			avatar_snapshot: normalizeAvatarUrl(row.avatar_snapshot)
		}))
	}
	const byId = {}
	;(data || []).forEach((p) => {
		byId[p.id] = p
	})
	return list.map((row) => {
		const snap = normalizeAvatarUrl(row.avatar_snapshot)
		if (snap) return { ...row, avatar_snapshot: snap }
		const p = byId[row.user_id]
		return {
			...row,
			avatar_snapshot: normalizeAvatarUrl((p && p.avatar_url) || ''),
			username_snapshot: row.username_snapshot || (p && p.nickname) || '微信用户'
		}
	})
}

/**
 * 拉取评论（匿名可读）
 * @param {'plan'|'dish'} targetType
 * @param {string} targetId
 */
export async function fetchComments(targetType, targetId) {
	const { data, error } = await supabase
		.from('comments')
		.select('id, target_type, target_id, user_id, username_snapshot, avatar_snapshot, content, created_at')
		.eq('target_type', targetType)
		.eq('target_id', targetId)
		.order('created_at', { ascending: false })
		.limit(50)
	raise(error, '加载评论失败')
	return fillMissingAvatars(data || [])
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
	return {
		...row,
		avatar_snapshot: normalizeAvatarUrl(row.avatar_snapshot || profile.avatar_url || '')
	}
}
