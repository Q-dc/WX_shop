/**
 * 吃席计划：列表、创建、软删除、加菜
 */
import { supabase, withReturning, oneOrNull, oneRequired } from '@/utils/supabase.js'
import { getAuthUserId, getLocalProfile, requireAuthUserId } from '@/api/auth.js'
import { startOfTodayISO } from '@/utils/format.js'
import { clearCache, markDirty, HOME_CACHE_KEY } from '@/utils/cache.js'

/** 每页条数 */
export const PAGE_SIZE = 20
/** 发起吃席的本地草稿 */
const DRAFT_KEY = 'shop_plan_draft'

/**
 * 把接口错误抛成中文 Error
 * @param {{ message?: string } | null} error
 * @param {string} fallback
 */
function raise(error, fallback) {
	if (error) throw new Error(error.message || fallback)
}

/** 当前用户昵称与头像快照 */
function creatorSnapshot() {
	const profile = getLocalProfile() || {}
	return {
		nickname: profile.nickname || '微信用户',
		avatar: profile.avatar_url || ''
	}
}

/**
 * 保存发起吃席草稿
 * @param {{ title: string, address: string, dining_time: string }} draft
 */
export function savePlanDraft(draft) {
	try {
		uni.setStorageSync(DRAFT_KEY, draft)
	} catch (e) {}
}

/** 读取草稿 */
export function readPlanDraft() {
	try {
		const raw = uni.getStorageSync(DRAFT_KEY)
		if (!raw) return null
		if (typeof raw === 'string') return JSON.parse(raw)
		return raw
	} catch (e) {
		return null
	}
}

/** 清除草稿 */
export function clearPlanDraft() {
	try {
		uni.removeStorageSync(DRAFT_KEY)
	} catch (e) {}
}

/**
 * 为计划列表附上菜品圆图预览（每席最多 6 道，字段精简）
 * @param {Array<object>} plans
 */
async function attachDishPreviews(plans) {
	const list = plans || []
	if (!list.length) return list
	const ids = list.map((p) => p.id).filter(Boolean)
	if (!ids.length) return list
	const { data, error } = await supabase
		.from('plan_items')
		.select(
			'plan_id, dish_image_snapshot, created_at, dishes:dishes!plan_items_dish_id_fkey(image_url, use_default_image)'
		)
		.in('plan_id', ids)
		.order('created_at', { ascending: true })
	raise(error, '加载菜品预览失败')
	const byPlan = {}
	;(data || []).forEach((row) => {
		if (!byPlan[row.plan_id]) byPlan[row.plan_id] = []
		if (byPlan[row.plan_id].length < 6) byPlan[row.plan_id].push(row)
	})
	return list.map((plan) => ({
		...plan,
		preview_items: byPlan[plan.id] || []
	}))
}

/**
 * 首页：我还在席上的、未过期进行中吃席（退出后不再出现）
 * @param {{ page?: number, pageSize?: number }} opts
 */
export async function fetchActivePlans(opts = {}) {
	const page = opts.page || 0
	const pageSize = opts.pageSize || PAGE_SIZE
	const from = page * pageSize
	const userId = getAuthUserId()
	// 未登录：首页不展示他人席
	if (!userId) return { list: [], hasMore: false }

	// 成员席 + 自己发起的并行拉取（supabase-uni 无 .or）
	const [memRes, ownedRes] = await Promise.all([
		supabase.from('plan_members').select('plan_id').eq('user_id', userId),
		supabase
			.from('meal_plans')
			.select('id')
			.eq('creator_id', userId)
			.eq('status', 'active')
			.gte('dining_time', startOfTodayISO())
	])
	raise(memRes.error, '加载吃席失败')
	raise(ownedRes.error, '加载吃席失败')

	const idMap = {}
	;(memRes.data || []).forEach((m) => {
		if (m && m.plan_id) idMap[m.plan_id] = true
	})
	;(ownedRes.data || []).forEach((p) => {
		if (p && p.id) idMap[p.id] = true
	})
	const planIds = Object.keys(idMap)
	if (!planIds.length) return { list: [], hasMore: false }

	const { data, error } = await supabase
		.from('meal_plans')
		.select(
			'id, title, dining_time, address, creator_id, creator_nickname_snapshot, creator_avatar_snapshot, dish_count, comment_count, status, created_at'
		)
		.in('id', planIds)
		.eq('status', 'active')
		.gte('dining_time', startOfTodayISO())
		.order('dining_time', { ascending: true })
		.range(from, from + pageSize - 1)
	raise(error, '加载吃席失败')
	const list = await attachDishPreviews(data || [])
	return { list, hasMore: (data || []).length === pageSize }
}

/**
 * 我发起的吃席（不含已软删除，含菜品圆图）
 */
export async function fetchMyPlans() {
	const userId = await requireAuthUserId()
	const { data, error } = await supabase
		.from('meal_plans')
		.select(
			'id, title, dining_time, address, creator_id, creator_nickname_snapshot, creator_avatar_snapshot, dish_count, comment_count, status, created_at'
		)
		.eq('creator_id', userId)
		.eq('status', 'active')
		.order('dining_time', { ascending: false })
	raise(error, '加载我的吃席失败')
	return attachDishPreviews(data || [])
}

/**
 * 吃席详情（匿名只能看到 active）
 * @param {string} planId
 */
export async function fetchPlan(planId) {
	const { data, error } = await oneOrNull(supabase.from('meal_plans').select('*').eq('id', planId))
	raise(error, '加载吃席失败')
	return data
}

/**
 * 席上的菜
 * @param {string} planId
 */
export async function fetchPlanItems(planId) {
	const { data, error } = await supabase
		.from('plan_items')
		.select(
			'id, plan_id, dish_id, dish_name_snapshot, dish_image_snapshot, added_by, created_at, dishes:dishes!plan_items_dish_id_fkey(id, name, image_url, use_default_image, like_count, description)'
		)
		.eq('plan_id', planId)
		.order('created_at', { ascending: true })
	raise(error, '加载菜单失败')
	return data || []
}

/**
 * 创建吃席。菜品数量由数据库触发器维护
 * @param {{ title: string, dining_time: string, address?: string }} payload
 */
export async function createPlan(payload) {
	const userId = await requireAuthUserId()
	const title = String(payload.title || '').trim()
	if (!title) throw new Error('请填写席面名称')
	if (!payload.dining_time) throw new Error('请选择开席时间')
	const snap = creatorSnapshot()
	const plan = await oneRequired(
		withReturning(
			supabase.from('meal_plans').insert({
				title,
				dining_time: payload.dining_time,
				address: String(payload.address || '').trim(),
				creator_id: userId,
				creator_nickname_snapshot: snap.nickname,
				creator_avatar_snapshot: snap.avatar,
				status: 'active'
			})
		).select('*'),
		'发起失败，请重新登录后再试'
	)
	// 发起人写入成员表，首页「待吃席」才能看到；重复则忽略
	const { error: memErr } = await supabase.from('plan_members').insert({
		plan_id: plan.id,
		user_id: userId,
		nickname_snapshot: snap.nickname,
		avatar_snapshot: snap.avatar,
		role: 'owner'
	})
	if (memErr) {
		const msg = String(memErr.message || '')
		if (memErr.code !== '23505' && msg.indexOf('duplicate') === -1) {
			raise(memErr, '写入席成员失败')
		}
	}
	clearCache(HOME_CACHE_KEY)
	return plan
}

/**
 * 软删除：status = deleted，仅创建者可改
 * @param {string} planId
 */
export async function softDeletePlan(planId) {
	const userId = await requireAuthUserId()
	const { data, error } = await oneOrNull(
		withReturning(
			supabase.from('meal_plans').update({
				status: 'deleted',
				updated_at: new Date().toISOString()
			})
		)
			.eq('id', planId)
			.eq('creator_id', userId)
			.select('id')
	)
	raise(error, '删除失败')
	if (!data) throw new Error('没有权限删除这场吃席')
	clearCache(HOME_CACHE_KEY)
	return data
}

/**
 * 把菜加入吃席（已在席上的会跳过）
 * @param {string} planId
 * @param {Array<{ id: string, name?: string, image_url?: string, use_default_image?: boolean }>} dishes
 */
export async function addPlanItems(planId, dishes) {
	const userId = await requireAuthUserId()
	const incoming = dishes || []
	if (!incoming.length) return []
	const existing = await fetchPlanItems(planId)
	const have = {}
	existing.forEach((item) => {
		have[item.dish_id] = true
	})
	const rows = []
	incoming.forEach((dish) => {
		if (!dish || !dish.id || have[dish.id]) return
		rows.push({
			plan_id: planId,
			dish_id: dish.id,
			dish_name_snapshot: dish.name || '',
			dish_image_snapshot: dish.use_default_image ? '' : dish.image_url || '',
			added_by: userId
		})
	})
	if (!rows.length) return []
	const { data, error } = await withReturning(supabase.from('plan_items').insert(rows)).select('*')
	raise(error, '加菜失败')
	// 脏标：回首页静默刷新圆图/菜数，不清空缓存以免冷刷
	markDirty(HOME_CACHE_KEY)
	return data || []
}

/**
 * 从席上撤下一道菜
 * @param {string} itemId
 */
export async function removePlanItem(itemId) {
	await requireAuthUserId()
	const { error } = await supabase.from('plan_items').delete().eq('id', itemId)
	raise(error, '撤菜失败')
	markDirty(HOME_CACHE_KEY)
}

/**
 * 吃席成员列表（按加入时间）
 * @param {string} planId
 */
export async function fetchPlanMembers(planId) {
	const { data, error } = await supabase
		.from('plan_members')
		.select('id, plan_id, user_id, nickname_snapshot, avatar_snapshot, role, created_at')
		.eq('plan_id', planId)
		.order('created_at', { ascending: true })
	raise(error, '加载成员失败')
	return data || []
}

/**
 * 当前用户是否已在席上
 * @param {string} planId
 */
export async function isPlanMember(planId) {
	const userId = getAuthUserId()
	if (!userId) return false
	const { data, error } = await oneOrNull(
		supabase.from('plan_members').select('id').eq('plan_id', planId).eq('user_id', userId)
	)
	raise(error, '读取成员状态失败')
	return !!data
}

/**
 * 登录后加入吃席（重复加入视为成功）
 * @param {string} planId
 * @param {object} [knownPlan] 详情页已拉到的 plan，避免二次请求
 */
export async function joinPlan(planId, knownPlan) {
	const userId = await requireAuthUserId()
	const plan = knownPlan && knownPlan.id === planId ? knownPlan : await fetchPlan(planId)
	if (!plan || plan.status !== 'active') throw new Error('这场吃席不存在或已结束')
	const snap = creatorSnapshot()
	const { data, error } = await oneOrNull(
		withReturning(
			supabase.from('plan_members').insert({
				plan_id: planId,
				user_id: userId,
				nickname_snapshot: snap.nickname,
				avatar_snapshot: snap.avatar,
				role: plan.creator_id === userId ? 'owner' : 'member'
			})
		).select('*')
	)
	if (error) {
		const msg = String(error.message || '')
		if (error.code === '23505' || msg.indexOf('duplicate') !== -1) {
			return { already: true }
		}
		raise(error, '加入失败')
	}
	clearCache(HOME_CACHE_KEY)
	return data || { already: true }
}

/**
 * 退出吃席（发起人不可退，需删席）
 * @param {string} planId
 * @param {object} [knownPlan] 详情页已有 plan 时可传入
 */
export async function leavePlan(planId, knownPlan) {
	const userId = await requireAuthUserId()
	const plan = knownPlan && knownPlan.id === planId ? knownPlan : await fetchPlan(planId)
	if (plan && plan.creator_id === userId) {
		throw new Error('发起人不能退出，可删除这场吃席')
	}
	const { error } = await supabase
		.from('plan_members')
		.delete()
		.eq('plan_id', planId)
		.eq('user_id', userId)
	raise(error, '退出失败')
	clearCache(HOME_CACHE_KEY)
}
