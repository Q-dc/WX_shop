/**
 * Supabase 客户端（uni-app + 微信小程序）
 * 当前项目：WX_shop_hd（waxkyykltlwpolntgvlq）
 * 必须显式传入 uni；auth 用 uni.storage 持久化会话
 */
import { createClient } from '@supabase-uni/supabase-js'
import './uni-polyfill.js'

/** 正式项目地址 */
const PROJECT_URL = 'https://waxkyykltlwpolntgvlq.supabase.co'
/** 公开 anon key（可写在前端，不是 AppSecret） */
const PROJECT_ANON_KEY =
	'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndheGt5eWtsdGx3cG9sbnRndmxxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3MDk3MzUsImV4cCI6MjExMjI4NTczNX0.ynqBRP7Yl-C7_p-fRUwMTFkG8DdWrn00Mz0CbEfu9EQ'

const envUrl = process.env.VUE_APP_SUPABASE_URL || ''
const envKey = process.env.VUE_APP_SUPABASE_ANON_KEY || ''

/** 若 .env 仍指向别的项目，强制改用吃席啦项目 */
function resolveUrl() {
	if (envUrl && envUrl.indexOf('waxkyykltlwpolntgvlq') !== -1) return envUrl
	return PROJECT_URL
}

/** 解析 anon key */
function resolveAnonKey() {
	if (envKey && envUrl && envUrl.indexOf('waxkyykltlwpolntgvlq') !== -1) return envKey
	return PROJECT_ANON_KEY
}

export const supabaseUrl = resolveUrl()
export const supabaseAnonKey = resolveAnonKey()

try {
	if (typeof uni !== 'undefined') {
		const g = typeof globalThis !== 'undefined' ? globalThis : null
		if (g && !g.uni) g.uni = uni
	}
} catch (e) {}

/** uni.storage 适配 auth 持久化 */
const uniAuthStorage = {
	getItem: (key) => {
		try {
			return uni.getStorageSync(key) || null
		} catch (e) {
			return null
		}
	},
	setItem: (key, value) => {
		uni.setStorageSync(key, value)
	},
	removeItem: (key) => {
		uni.removeStorageSync(key)
	}
}

export const supabase = createClient({
	url: supabaseUrl,
	anonKey: supabaseAnonKey,
	uni: typeof uni !== 'undefined' ? uni : undefined,
	auth: {
		persistSession: true,
		autoRefreshToken: true,
		storage: uniAuthStorage
	}
})

/** Edge Function 基础地址 */
export const FUNCTIONS_URL = `${supabaseUrl}/functions/v1`

/**
 * uni 适配器 insert/update 后 .select() 不会自动加 Prefer:return=representation
 * 导致写入成功但 data 为 null。调用 .select() 前先包一层。
 * @param {any} builder insert/update 返回的查询构造器
 */
export function withReturning(builder) {
	if (builder && builder._headers) {
		const prev = String(builder._headers.prefer || builder._headers.Prefer || '')
		if (prev.indexOf('return=') === -1) {
			builder._headers.prefer = prev ? `${prev},return=representation` : 'return=representation'
		}
	}
	return builder
}

/**
 * 安全取 0/1 行。uni 适配器的 maybeSingle===single，0 行会报
 * “Cannot coerce the result to a single JSON object”
 * @param {any} builder 已带过滤条件的查询构造器
 */
export async function oneOrNull(builder) {
	if (builder && builder._headers) {
		builder._headers.accept = 'application/json'
	}
	if (builder && typeof builder.limit === 'function') {
		builder.limit(1)
	}
	const { data, error } = await builder
	if (error) return { data: null, error }
	const row = Array.isArray(data) ? data[0] || null : data || null
	return { data: row, error: null }
}

/**
 * 写入后回读一行；失败或空则抛错
 * @param {any} builder withReturning(...).select(...)
 * @param {string} fallback
 */
export async function oneRequired(builder, fallback) {
	const { data, error } = await oneOrNull(builder)
	if (error) throw new Error(error.message || fallback)
	if (!data || !data.id) throw new Error(fallback)
	return data
}

export default supabase
