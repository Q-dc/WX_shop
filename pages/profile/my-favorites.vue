<template>
	<!-- 我收藏的菜：下拉刷新 + 触底分页 -->
	<view class="page">
		<nav-bar title="我的收藏" fallback="/pages/profile/profile" />
		<view class="grid" v-if="dishes.length">
			<view class="cell" v-for="item in dishes" :key="item.id">
				<dish-card :dish="item" :show-social="false" @open="goDetail(item)" />
			</view>
		</view>
		<empty-state v-else-if="!loading" icon="♥" title="还没有收藏" desc="在菜品页点一下收藏" />
		<view v-if="dishes.length" class="more-tip">
			<text v-if="loadingMore">加载中...</text>
			<text v-else-if="!hasMore">没有更多了</text>
		</view>
	</view>
</template>

<script>
import NavBar from '@/components/nav-bar.vue'
import DishCard from '@/components/dish-card.vue'
import EmptyState from '@/components/empty-state.vue'
import { requireLogin } from '@/api/auth.js'
import { fetchMyFavorites } from '@/api/dish.js'
import { withLoading } from '@/utils/loading.js'
import { ensureLoginActionsVisible } from '@/api/settings.js'

export default {
	components: { NavBar, DishCard, EmptyState },
	data() {
		return {
			/** 收藏的菜 */
			dishes: [],
			/** 当前页 */
			page: 0,
			/** 是否还有更多 */
			hasMore: true,
			/** 首屏/刷新中 */
			loading: false,
			/** 触底加载中 */
			loadingMore: false
		}
	},
	async onShow() {
		// 收藏属社交互动，开关关时挡页
		if (!(await ensureLoginActionsVisible({ fallback: '/pages/profile/profile' }))) return
		if (!requireLogin({ replace: true })) return
		this.reload()
	},
	onPullDownRefresh() {
		this.reload()
	},
	onReachBottom() {
		this.loadMore()
	},
	methods: {
		/** 刷新第一页 */
		reload() {
			return this.fetchPage(0, true)
		},
		/** 下一页 */
		loadMore() {
			if (this.loading || this.loadingMore || !this.hasMore) return
			this.fetchPage(this.page + 1, false)
		},
		/**
		 * 分页拉取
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
			const silent = !reset || this.dishes.length > 0
			const run = async () => {
				const res = await fetchMyFavorites({ page })
				this.dishes = reset ? res.list : this.dishes.concat(res.list)
				this.page = page
				this.hasMore = res.hasMore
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
		/** 打开菜品 */
		goDetail(item) {
			uni.navigateTo({ url: '/pages/dish/detail?id=' + item.id })
		}
	}
}
</script>

<style scoped>
.page {
	min-height: 100vh;
	background: #f9f8f2;
	padding-bottom: 24px;
	box-sizing: border-box;
}
.grid {
	display: flex;
	flex-wrap: wrap;
	padding: 8px 14px 8px;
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
</style>
