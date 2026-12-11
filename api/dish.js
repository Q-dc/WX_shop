/**
 * 菜品：列表、上传、点赞收藏、可见性、软删除、套用模板
 * 点赞/收藏只写关联表，计数由数据库触发器维护
 */
import {
	supabase,
	supabaseAnonKey,
	supabaseUrl as SUPABASE_URL,
	withReturning,
	oneOrNull,
	oneRequired
} from '@/utils/supabase.js'
import { getAuthUserId, getLocalProfile, getLocalSession, requireAuthUserId } from '@/api/auth.js'
import { markDirty, prependMenuDish, MENU_CACHE_KEY } from '@/utils/cache.js'

/** 每页条数 */
export const PAGE_SIZE = 20

/** 列表常用字段 */
const DISH_LIST_COLS =
	'id, name, image_url, use_default_image, description, tutorial_platform, tutorial_platform_other, tutorial_reference, creator_id, creator_nickname_snapshot, creator_avatar_snapshot, like_count, favorite_count, comment_count, is_public, created_at'

/**
 * 转义 like/ilike 通配符（supabase-uni 用 PostgREST 的 * 通配，勿用 %）
 * @param {string} s
 */
function escapeIlike(s) {
	return String(s || '').replace(/[*_\\]/g, '\\$&')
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
 * 首页 banner：只拉公开菜的封面 URL（轻量）
 * @param {number} [limit]
 * @returns {Promise<string[]>}
 */
export async function fetchHeroImageUrls(limit = 12) {
	const size = Math.max(3, Math.min(Number(limit) || 12, 24))
	// 多取一些再在本地滤空图（supabase-uni 过滤器能力有限）
	const { data, error } = await supabase
		.from('dishes')
		.select('image_url, use_default_image')
		.is('deleted_at', null)
		.eq('is_public', true)
		.eq('use_default_image', false)
		.order('created_at', { ascending: false })
		.range(0, size * 2 - 1)
	raise(error, '加载封面失败')
	return (data || [])
		.map((d) => d && d.image_url)
		.filter((url) => !!String(url || '').trim())
		.slice(0, size)
}

/**
 * 菜单 / 用户主页菜品列表
 * @param {{ page?: number, pageSize?: number, keyword?: string, creatorId?: string, onlyPublic?: boolean, includePrivateOwn?: boolean }} opts
 */
export async function fetchDishes(opts = {}) {
	const page = opts.page || 0
	const pageSize = opts.pageSize || PAGE_SIZE
	const from = page * pageSize
	const keyword = String(opts.keyword || '').trim()

	/** 列表公共条件（每次新建 builder，避免链式污染） */
	function baseQuery() {
		let query = supabase
			.from('dishes')
			.select(DISH_LIST_COLS)
			.is('deleted_at', null)
			.order('created_at', { ascending: false })
		if (opts.creatorId) query = query.eq('creator_id', opts.creatorId)
		// 逛别人主页 / 菜单默认只看公开菜
		if (opts.onlyPublic) query = query.eq('is_public', true)
		return query
	}

	// supabase-uni 无 .or：关键字时菜名、描述各查一次再合并去重
	if (keyword) {
		const q = `*${escapeIlike(keyword)}*`
		const scanTo = Math.min(199, from + pageSize * 5)
		const [nameRes, descRes] = await Promise.all([
			baseQuery().ilike('name', q).range(0, scanTo),
			baseQuery().ilike('description', q).range(0, scanTo)
		])
		raise(nameRes.error, '加载菜品失败')
		raise(descRes.error, '加载菜品失败')
		const map = {}
		;(nameRes.data || []).concat(descRes.data || []).forEach((row) => {
			if (row && row.id) map[row.id] = row
		})
		const merged = Object.keys(map)
			.map((id) => map[id])
			.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
		const list = merged.slice(from, from + pageSize)
		return { list, hasMore: merged.length > from + pageSize }
	}

	const { data, error } = await baseQuery().range(from, from + pageSize - 1)
	raise(error, '加载菜品失败')
	const list = data || []
	return { list, hasMore: list.length === pageSize }
}

/**
 * 菜品详情（私密/已删对他人不可见，由 RLS 挡）
 * @param {string} dishId
 */
export async function fetchDish(dishId) {
	const { data, error } = await oneOrNull(
		supabase.from('dishes').select('*').eq('id', dishId).is('deleted_at', null)
	)
	raise(error, '加载菜品失败')
	return data
}

/**
 * 我上传的菜（分页；含私密，不含已删）
 * @param {{ page?: number, pageSize?: number }} [opts]
 */
export async function fetchMyDishes(opts = {}) {
	const userId = await requireAuthUserId()
	return fetchDishes({
		creatorId: userId,
		page: opts.page || 0,
		pageSize: opts.pageSize || PAGE_SIZE
	})
}

/**
 * 某人的公开菜（分页，他人主页）
 * @param {string} creatorId
 * @param {{ page?: number, pageSize?: number }} [opts]
 */
export async function fetchUserPublicDishes(creatorId, opts = {}) {
	return fetchDishes({
		creatorId,
		onlyPublic: true,
		page: opts.page || 0,
		pageSize: opts.pageSize || PAGE_SIZE
	})
}

/**
 * 读取公开资料（可被点头像进入）
 * @param {string} userId auth uid
 */
export async function fetchPublicProfile(userId) {
	const { data, error } = await oneOrNull(
		supabase
			.from('profiles')
			.select('id, nickname, avatar_url, public_id, created_at')
			.eq('id', userId)
	)
	raise(error, '加载用户资料失败')
	return data
}

/**
 * 当前用户是否已点赞 / 收藏
 * @param {string} dishId
 */
export async function fetchDishFlags(dishId) {
	const userId = getAuthUserId()
	if (!userId) return { liked: false, favored: false }
	await requireAuthUserId()
	const [likeRes, favRes] = await Promise.all([
		oneOrNull(
			supabase.from('dish_likes').select('dish_id').eq('user_id', userId).eq('dish_id', dishId)
		),
		oneOrNull(
			supabase.from('favorites').select('dish_id').eq('user_id', userId).eq('dish_id', dishId)
		)
	])
	raise(likeRes.error, '读取点赞状态失败')
	raise(favRes.error, '读取收藏状态失败')
	return { liked: !!likeRes.data, favored: !!favRes.data }
}

/**
 * 上传菜品图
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
	const row = await oneRequired(
		withReturning(
			supabase.from('dishes').insert({
				name,
				image_url: payload.image_url || '',
				use_default_image: payload.use_default_image !== false,
				description: String(payload.description || '').trim(),
				tutorial_reference: String(payload.tutorial_reference || '').trim(),
				tutorial_platform: payload.tutorial_platform || '',
				tutorial_platform_other: String(payload.tutorial_platform_other || '').trim(),
				is_public: payload.is_public !== false,
				creator_id: userId,
				creator_nickname_snapshot: snap.nickname,
				creator_avatar_snapshot: snap.avatar
			})
		).select('*'),
		'发布失败，请重新登录后再试'
	)
	// 写入菜单缓存首位，回列表不冷刷且立刻能看到
	prependMenuDish(row)
	return row
}

/**
 * 修改自己的菜
 * @param {string} dishId
 * @param {object} payload
 */
export async function updateDish(dishId, payload) {
	const userId = await requireAuthUserId()
	const name = String(payload.name || '').trim()
	if (!name) throw new Error('请填写菜名')
	const patch = {
		name,
		image_url: payload.image_url || '',
		use_default_image: !!payload.use_default_image,
		description: String(payload.description || '').trim(),
		tutorial_reference: String(payload.tutorial_reference || '').trim(),
		tutorial_platform: payload.tutorial_platform || '',
		tutorial_platform_other: String(payload.tutorial_platform_other || '').trim(),
		updated_at: new Date().toISOString()
	}
	if (typeof payload.is_public === 'boolean') patch.is_public = payload.is_public
	const { data, error } = await oneOrNull(
		withReturning(supabase.from('dishes').update(patch))
			.eq('id', dishId)
			.eq('creator_id', userId)
			.is('deleted_at', null)
			.select('*')
	)
	raise(error, '保存菜品失败')
	if (!data) throw new Error('只能修改自己上传的菜')
	markDirty(MENU_CACHE_KEY)
	return data
}

/**
 * 设置菜品是否对他人可见
 * @param {string} dishId
 * @param {boolean} isPublic
 */
export async function setDishPublic(dishId, isPublic) {
	const userId = await requireAuthUserId()
	const { data, error } = await oneOrNull(
		withReturning(
			supabase.from('dishes').update({
				is_public: !!isPublic,
				updated_at: new Date().toISOString()
			})
		)
			.eq('id', dishId)
			.eq('creator_id', userId)
			.is('deleted_at', null)
			.select('id, is_public')
	)
	raise(error, '设置可见性失败')
	if (!data) throw new Error('只能设置自己的菜')
	markDirty(MENU_CACHE_KEY)
	return data
}

/**
 * 软删除自己的菜（席上关联仍保留快照）
 * 不走 RETURNING：软删后 deleted_at 非空，旧 SELECT 策略会挡回读
 * @param {string} dishId
 */
export async function softDeleteDish(dishId) {
	const userId = await requireAuthUserId()
	const { error } = await supabase
		.from('dishes')
		.update({
			deleted_at: new Date().toISOString(),
			updated_at: new Date().toISOString()
		})
		.eq('id', dishId)
		.eq('creator_id', userId)
		.is('deleted_at', null)
	raise(error, '删除失败')
	markDirty(MENU_CACHE_KEY)
	return { id: dishId }
}

/**
 * 点赞
 * @param {string} dishId
 */
export async function likeDish(dishId) {
	const userId = await requireAuthUserId()
	const { error } = await supabase.from('dish_likes').insert({ user_id: userId, dish_id: dishId })
	if (isDuplicate(error)) return
	raise(error, '点赞失败')
	markDirty(MENU_CACHE_KEY)
}

/**
 * 取消点赞
 * @param {string} dishId
 */
export async function unlikeDish(dishId) {
	const userId = await requireAuthUserId()
	const { error } = await supabase.from('dish_likes').delete().eq('user_id', userId).eq('dish_id', dishId)
	raise(error, '取消点赞失败')
	markDirty(MENU_CACHE_KEY)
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
	markDirty(MENU_CACHE_KEY)
}

/**
 * 取消收藏
 * @param {string} dishId
 */
export async function unfavoriteDish(dishId) {
	const userId = await requireAuthUserId()
	const { error } = await supabase.from('favorites').delete().eq('user_id', userId).eq('dish_id', dishId)
	raise(error, '取消收藏失败')
	markDirty(MENU_CACHE_KEY)
}

/**
 * 我的收藏（分页）
 * @param {{ page?: number, pageSize?: number }} [opts]
 */
export async function fetchMyFavorites(opts = {}) {
	const userId = await requireAuthUserId()
	const page = opts.page || 0
	const pageSize = opts.pageSize || PAGE_SIZE
	const from = page * pageSize
	const { data, error } = await supabase
		.from('favorites')
		.select(
			`created_at, dishes:dishes!favorites_dish_id_fkey(${DISH_LIST_COLS})`
		)
		.eq('user_id', userId)
		.order('created_at', { ascending: false })
		.range(from, from + pageSize - 1)
	raise(error, '加载收藏失败')
	const list = (data || []).map((row) => row.dishes).filter((d) => d && !d.deleted_at)
	return { list, hasMore: (data || []).length === pageSize }
}
