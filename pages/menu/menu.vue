<template>
	<!-- 菜单：大家上传的菜（账单式：缓存上屏 + 触底分页） -->
	<view class="page">
		<view
			class="header"
			:style="{
				paddingTop: headerPaddingTop + 'px',
				paddingRight: headerPaddingRight + 'px'
			}"
		>
			<view class="nav" :style="{ minHeight: navBarHeight + 'px' }">
				<text class="title">菜单</text>
			</view>
			<view class="search-wrap">
				<input
					class="search"
					placeholder="搜索菜名或描述…"
					placeholder-class="ph"
					:value="keyword"
					confirm-type="search"
					@input="onSearch"
				/>
			</view>
		</view>

		<view class="grid" v-if="dishes.length">
			<view class="cell" v-for="item in dishes" :key="item.id">
				<dish-card
					:dish="cardDish(item)"
					:show-social="canMutate"
					@open="goDetail(item)"
					@like="onLike(item)"
					@fav="onFav(item)"
				/>
			</view>
		</view>
		<empty-state
			v-else-if="!loading"
			icon="🥢"
			title="菜单还是空的"
			:desc="canMutate ? '上传一道你会做的菜' : '稍后再来看看'"
			:action-text="canMutate ? '上传菜品' : ''"
			@action="onUpload"
		/>
		<view v-if="dishes.length" class="more-tip">
			<text v-if="loadingMore">加载中...</text>
			<text v-else-if="!hasMore">没有更多了</text>
		</view>

		<!-- 上传 FAB = 新增入口 -->
		<view v-if="canMutate" class="fab" @tap="onUpload">
			<text class="fab-plus">+</text>
		</view>
		<tab-bar current="/pages/menu/menu" />
	</view>
</template>

<script>
import TabBar from '@/components/tab-bar.vue'
import DishCard from '@/components/dish-card.vue'
import EmptyState from '@/components/empty-state.vue'
import { ensureAuthReady, isLoggedIn, isGuest, requireLogin } from '@/api/auth.js'
import { fetchDishes, likeDish, unlikeDish, favoriteDish, unfavoriteDish } from '@/api/dish.js'
import { getCapsuleSafeArea } from '@/utils/safe-area.js'
import { withLoading } from '@/utils/loading.js'
import {
	readCache,
	writeCache,
	readCacheTime,
	isDirty,
	clearDirty,
	markDirty,
	MENU_CACHE_KEY,
	MENU_FRESH_MS
} from '@/utils/cache.js'
import { peekLoginActionsVisible } from '@/api/settings.js'

export default {
	components: { TabBar, DishCard, EmptyState },
	data() {
		return {
			/** 顶距 */
			headerPaddingTop: 20,
			/** 右距，避开胶囊 */
			headerPaddingRight: 16,
			/** 导航高度 */
			navBarHeight: 44,
			/** 搜索关键字 */
			keyword: '',
			/** 菜品列表 */
			dishes: [],
			/** 当前页 */
			page: 0,
			/** 是否还有更多 */
			hasMore: true,
			/** 首屏/刷新请求中 */
			loading: false,
			/** 触底加载更多中（与 loading 分开，手感更快） */
			loadingMore: false,
			/** 搜索防抖 */
			timer: null,
			/** 本地点赞态 dishId → bool */
			likedMap: {},
			/** 本地收藏态 dishId → bool */
			favMap: {},
			/** 防连点 */
			busyMap: {},
			/** 上次拉取时间 */
			lastFetchAt: 0,
			/** 是否允许上传等新增入口 */
			canMutate: peekLoginActionsVisible()
		}
	},
	onShow() {
		if (!isLoggedIn() && !isGuest()) {
			uni.reLaunch({ url: '/pages/login/login' })
			return
		}
		const safe = getCapsuleSafeArea()
		this.headerPaddingTop = safe.headerPaddingTop
		this.headerPaddingRight = safe.headerPaddingRight
		this.navBarHeight = safe.navBarHeight
		this.canMutate = peekLoginActionsVisible()
		// Tab reLaunch 后内存空：先用本地缓存上屏，避免冷刷
		this.applyMenuCache()
		if (isLoggedIn()) ensureAuthReady().catch(() => {})
		if (this.keyword) {
			this.reload()
			return
		}
		const dirty = isDirty(MENU_CACHE_KEY)
		const fetchedAt = this.lastFetchAt || readCacheTime(MENU_CACHE_KEY)
		const fresh = fetchedAt && Date.now() - fetchedAt < MENU_FRESH_MS
		// 有列表且新鲜且无脏：直接展示，不请求
		if (!dirty && fresh && this.dishes.length) {
			this.lastFetchAt = fetchedAt
			return
		}
		// 有旧列表：静默刷新；无列表：才出遮罩
		this.reload()
	},
	onPullDownRefresh() {
		markDirty(MENU_CACHE_KEY)
		this.reload()
	},
	onReachBottom() {
		this.loadMore()
	},
	methods: {
		/** 无关键字时读菜单缓存上屏（允许过期数据） */
		applyMenuCache() {
			if (this.keyword || this.dishes.length) return false
			const cached = readCache(MENU_CACHE_KEY, { allowStale: true })
			if (!cached || !cached.length) return false
			this.dishes = cached
			this.hasMore = true
			this.page = 0
			this.lastFetchAt = readCacheTime(MENU_CACHE_KEY) || this.lastFetchAt
			return true
		},
		/** 输入搜索 */
		onSearch(e) {
			this.keyword = String((e.detail && e.detail.value) || '')
			if (this.timer) clearTimeout(this.timer)
			this.timer = setTimeout(() => this.reload(), 300)
		},
		/** 刷新第一页 */
		reload() {
			return this.fetchPage(0, true)
		},
		/** 触底下一页 */
		loadMore() {
			if (this.loading || this.loadingMore || !this.hasMore) return
			this.fetchPage(this.page + 1, false)
		},
		/**
		 * 拉取菜品
		 * @param {number} page
		 * @param {boolean} reset
		 */
		async fetchPage(page, reset) {
			if (reset) {
				if (this.loading) return
				this.loading = true
			} else {
				if (this.loadingMore || this.loading) return
				this.loadingMore = true
			}
			// 已有内容 / 触底：静默；空列表首屏才遮罩
			const silent = !reset || this.dishes.length > 0
			const run = async () => {
				const res = await fetchDishes({ page, keyword: this.keyword })
				// 新数组引用，避免小程序静默刷新后同 key 不重绘
				const list = Array.isArray(res.list) ? res.list.slice() : []
				this.dishes = reset ? list : this.dishes.concat(list)
				this.page = page
				this.hasMore = res.hasMore
				this.lastFetchAt = Date.now()
				if (reset && !this.keyword) {
					writeCache(MENU_CACHE_KEY, this.dishes)
					clearDirty(MENU_CACHE_KEY)
				}
			}
			try {
				await withLoading(run, '加载中', { silent })
			} catch (e) {
				uni.showToast({ title: e.message || '加载失败', icon: 'none' })
			} finally {
				this.loading = false
				this.loadingMore = false
				uni.stopPullDownRefresh()
			}
		},
		/** 去上传（需登录） */
		onUpload() {
			if (!requireLogin()) return
			uni.navigateTo({ url: '/pages/dish/edit' })
		},
		/** 打开菜品详情 */
		goDetail(item) {
			uni.navigateTo({ url: '/pages/dish/detail?id=' + item.id })
		},
		/**
		 * 卡片展示数据（合并本地点赞/收藏态）
		 * @param {object} item
		 */
		cardDish(item) {
			return {
				...item,
				liked: !!this.likedMap[item.id],
				favorited: !!this.favMap[item.id]
			}
		},
		/**
		 * 列表内点赞切换
		 * @param {object} item
		 */
		async onLike(item) {
			if (!requireLogin() || !item || !item.id || this.busyMap[item.id]) return
			this.$set(this.busyMap, item.id, true)
			const was = !!this.likedMap[item.id]
			try {
				if (was) {
					await unlikeDish(item.id)
					this.$set(this.likedMap, item.id, false)
					item.like_count = Math.max(0, (item.like_count || 0) - 1)
				} else {
					await likeDish(item.id)
					this.$set(this.likedMap, item.id, true)
					item.like_count = (item.like_count || 0) + 1
				}
			} catch (e) {
				uni.showToast({ title: e.message || '操作失败', icon: 'none' })
			} finally {
				this.$set(this.busyMap, item.id, false)
			}
		},
		/**
		 * 列表内收藏切换
		 * @param {object} item
		 */
		async onFav(item) {
			if (!requireLogin() || !item || !item.id || this.busyMap['f_' + item.id]) return
			this.$set(this.busyMap, 'f_' + item.id, true)
			const was = !!this.favMap[item.id]
			try {
				if (was) {
					await unfavoriteDish(item.id)
					this.$set(this.favMap, item.id, false)
					item.favorite_count = Math.max(0, (item.favorite_count || 0) - 1)
				} else {
					await favoriteDish(item.id)
					this.$set(this.favMap, item.id, true)
					item.favorite_count = (item.favorite_count || 0) + 1
				}
			} catch (e) {
				uni.showToast({ title: e.message || '操作失败', icon: 'none' })
			} finally {
				this.$set(this.busyMap, 'f_' + item.id, false)
			}
		}
	}
}
</script>

<style scoped>
.page {
	min-height: 100vh;
	background: #f9f8f2;
	padding-bottom: calc(88px + env(safe-area-inset-bottom));
	box-sizing: border-box;
}
.header {
	padding-left: 20px;
	box-sizing: border-box;
}
.nav {
	display: flex;
	align-items: center;
}
.title {
	font-size: 28px;
	font-weight: 800;
	color: #0f1a3d;
}
.search-wrap {
	margin: 12px 16px 8px 0;
}
.search {
	height: 44px;
	line-height: 44px;
	padding: 0 14px;
	background: #fff;
	border-radius: 12px;
	border: 1px solid rgba(0, 0, 0, 0.08);
	font-size: 14px;
	color: #0f1a3d;
	box-sizing: border-box;
}
.ph {
	color: #bbbbbb;
	font-size: 14px;
	line-height: 44px;
}
.grid {
	display: flex;
	flex-wrap: wrap;
	padding: 8px 10px 0;
	box-sizing: border-box;
}
.cell {
	width: 50%;
	padding: 6px;
	box-sizing: border-box;
}
.more-tip {
	text-align: center;
	color: #8b93a7;
	font-size: 12px;
	padding: 8px 0 20px;
}
.fab {
	position: fixed;
	right: 16px;
	bottom: calc(72px + env(safe-area-inset-bottom));
	z-index: 40;
	width: 48px;
	height: 48px;
	border-radius: 50%;
	background: #e8332a;
	display: flex;
	align-items: center;
	justify-content: center;
	box-shadow: 0 8px 20px rgba(232, 51, 42, 0.35);
}
.fab-plus {
	color: #fff;
	font-size: 28px;
	font-weight: 500;
	line-height: 1;
	margin-top: -2px;
}
</style>
