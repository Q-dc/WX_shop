/**
 * 菜品：列表、上传、点赞与收藏
 * 点赞/收藏只写关联表，计数由数据库触发器维护
 */
import {
	supabase,
	supabaseAnonKey,
	supabaseUrl as SUPABASE_URL,
	withReturning
} from '@/utils/supabase.js'
import { getAuthUserId, getLocalProfile, getLocalSession, requireAuthUserId } from '@/api/auth.js'

/** 每页条数 */
export const PAGE_SIZE = 20

/**
 * 转义 ilike 特殊字符
 * @param {string} s
 */
function escapeIlike(s) {
	return String(s || '').replace(/[%_\\]/g, '\\$&')
}

/**
 * 把接口错误抛成 Error
 * @param {{ message?: string, code?: string } | null} error
 * @param {string} fallback
 */
function raise(error, fallback) {
	if (error) throw new Error(error.message || fallback)
}

/** 唯一约束冲突视为已成功（重复点赞） */
function isDuplicate(error) {
	if (!error) return false
	if (error.code === '23505') return true
	const msg = String(error.message || '')
	return msg.indexOf('duplicate') !== -1 || msg.indexOf('23505') !== -1
}

/** 创建者昵称与头像快照 */
function creatorSnapshot() {
	const profile = getLocalProfile() || {}
	return {
		nickname: profile.nickname || '微信用户',
		avatar: profile.avatar_url || ''
	}
}

/**
 * 菜单列表
 * @param {{ page?: number, pageSize?: number, keyword?: string, creatorId?: string }} opts
 */
export async function fetchDishes(opts = {}) {
	const page = opts.page || 0
	const pageSize = opts.pageSize || PAGE_SIZE
	const from = page * pageSize
	let query = supabase
		.from('dishes')
		.select(
			'id, name, image_url, use_default_image, description, tutorial_platform, tutorial_platform_other, creator_id, creator_nickname_snapshot, creator_avatar_snapshot, like_count, favorite_count, comment_count, created_at'
		)
		.order('created_at', { ascending: false })
	if (opts.creatorId) query = query.eq('creator_id', opts.creatorId)
	const keyword = String(opts.keyword || '').trim()
	if (keyword) {
		const q = `%${escapeIlike(keyword)}%`
		// 菜名或描述模糊搜（对齐 Figma）
		query = query.or(`name.ilike.${q},description.ilike.${q}`)
	}
	const { data, error } = await query.range(from, from + pageSize - 1)
	raise(error, '加载菜品失败')
	const list = data || []
	return { list, hasMore: list.length === pageSize }
}

/**
 * 菜品详情
 * @param {string} dishId
 */
export async function fetchDish(dishId) {
	const { data, error } = await supabase.from('dishes').select('*').eq('id', dishId).maybeSingle()
	raise(error, '加载菜品失败')
	return data
}

/** 我上传的菜（最多翻 10 页） */
export async function fetchMyDishes() {
	const userId = await requireAuthUserId()
	const all = []
	let page = 0
	let hasMore = true
	while (hasMore && page < 10) {
		const res = await fetchDishes({ creatorId: userId, page, pageSize: 50 })
		all.push.apply(all, res.list)
		hasMore = res.hasMore
		page += 1
	}
	return all
}

/**
 * 当前用户是否已点赞 / 收藏（未登录返回 false）
 * @param {string} dishId
 */
export async function fetchDishFlags(dishId) {
	const userId = getAuthUserId()
	if (!userId) return { liked: false, favored: false }
	await requireAuthUserId()
	const [likeRes, favRes] = await Promise.all([
		supabase
			.from('dish_likes')
			.select('dish_id')
			.eq('user_id', userId)
			.eq('dish_id', dishId)
			.maybeSingle(),
		supabase
			.from('favorites')
			.select('dish_id')
			.eq('user_id', userId)
			.eq('dish_id', dishId)
			.maybeSingle()
	])
	raise(likeRes.error, '读取点赞状态失败')
	raise(favRes.error, '读取收藏状态失败')
	return { liked: !!likeRes.data, favored: !!favRes.data }
}

/**
 * 上传菜品图，路径第一段为 auth uid
 * @param {string} localPath
 */
export async function uploadDishImage(localPath) {
	const userId = await requireAuthUserId()
	if (!localPath) throw new Error('请先选择图片')
	const supabaseUrl = String(SUPABASE_URL || '').replace(/\/$/, '')
	const session = getLocalSession() || {}
	const token = session.access_token || ''
	if (!token) throw new Error('登录已失效，请重新登录')
	const objectPath = `${userId}/dish_${Date.now()}.jpg`
	const uploadUrl = `${supabaseUrl}/storage/v1/object/dishes/${objectPath}`

	await new Promise((resolve, reject) => {
		uni.uploadFile({
			url: uploadUrl,
			filePath: localPath,
			name: 'file',
			header: {
				Authorization: `Bearer ${token}`,
				apikey: supabaseAnonKey,
				'x-upsert': 'true'
			},
			success: (res) => {
				if (res.statusCode >= 200 && res.statusCode < 300) resolve(res)
				else reject(new Error(`上传失败(${res.statusCode}): ${res.data || ''}`))
			},
			fail: reject
		})
	})

	return `${supabaseUrl}/storage/v1/object/public/dishes/${objectPath}`
}

/**
 * 发布一道菜
 * @param {object} payload
 */
export async function createDish(payload) {
	const userId = await requireAuthUserId()
	const name = String(payload.name || '').trim()
	if (!name) throw new Error('请填写菜名')
	const snap = creatorSnapshot()
	const { data, error } = await withReturning(
		supabase.from('dishes').insert({
			name,
			image_url: payload.image_url || '',
			use_default_image: payload.use_default_image !== false,
			description: String(payload.description || '').trim(),
			tutorial_reference: String(payload.tutorial_reference || '').trim(),
			tutorial_platform: payload.tutorial_platform || '',
			tutorial_platform_other: String(payload.tutorial_platform_other || '').trim(),
			creator_id: userId,
			creator_nickname_snapshot: snap.nickname,
			creator_avatar_snapshot: snap.avatar
		})
	)
		.select('*')
		.single()
	raise(error, '发布菜品失败')
	if (!data || !data.id) {
		throw new Error('发布失败，请重新登录后再试')
	}
	return data
}

/**
 * 修改自己的菜。不改点赞数，计数只由触发器写
 * @param {string} dishId
 * @param {object} payload
 */
export async function updateDish(dishId, payload) {
	const userId = await requireAuthUserId()
	const name = String(payload.name || '').trim()
	if (!name) throw new Error('请填写菜名')
	const { data, error } = await withReturning(
		supabase.from('dishes').update({
			name,
			image_url: payload.image_url || '',
			use_default_image: !!payload.use_default_image,
			description: String(payload.description || '').trim(),
			tutorial_reference: String(payload.tutorial_reference || '').trim(),
			tutorial_platform: payload.tutorial_platform || '',
			tutorial_platform_other: String(payload.tutorial_platform_other || '').trim(),
			updated_at: new Date().toISOString()
		})
	)
		.eq('id', dishId)
		.eq('creator_id', userId)
		.select('*')
		.maybeSingle()
	raise(error, '保存菜品失败')
	if (!data) throw new Error('只能修改自己上传的菜')
	return data
}

/**
 * 点赞。重复点赞视为成功
 * @param {string} dishId
 */
export async function likeDish(dishId) {
	const userId = await requireAuthUserId()
	const { error } = await supabase.from('dish_likes').insert({ user_id: userId, dish_id: dishId })
	if (isDuplicate(error)) return
	raise(error, '点赞失败')
}

/**
 * 取消点赞
 * @param {string} dishId
 */
export async function unlikeDish(dishId) {
	const userId = await requireAuthUserId()
	const { error } = await supabase.from('dish_likes').delete().eq('user_id', userId).eq('dish_id', dishId)
	raise(error, '取消点赞失败')
}

/**
 * 收藏
 * @param {string} dishId
 */
export async function favoriteDish(dishId) {
	const userId = await requireAuthUserId()
	const { error } = await supabase.from('favorites').insert({ user_id: userId, dish_id: dishId })
	if (isDuplicate(error)) return
	raise(error, '收藏失败')
}

/**
 * 取消收藏
 * @param {string} dishId
 */
export async function unfavoriteDish(dishId) {
	const userId = await requireAuthUserId()
	const { error } = await supabase.from('favorites').delete().eq('user_id', userId).eq('dish_id', dishId)
	raise(error, '取消收藏失败')
}

/** 我的收藏，按收藏时间倒序 */
export async function fetchMyFavorites() {
	const userId = await requireAuthUserId()
	const { data, error } = await supabase
		.from('favorites')
		.select(
			'created_at, dishes:dishes!favorites_dish_id_fkey(id, name, image_url, use_default_image, like_count, favorite_count, comment_count, creator_nickname_snapshot, description)'
		)
		.eq('user_id', userId)
		.order('created_at', { ascending: false })
	raise(error, '加载收藏失败')
	return (data || []).map((row) => row.dishes).filter(Boolean)
}
