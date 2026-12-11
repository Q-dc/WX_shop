<template>
	<!-- 我收藏的菜 -->
	<view class="page">
		<nav-bar title="我的收藏" fallback="/pages/profile/profile" />
		<view class="grid" v-if="dishes.length">
			<view class="cell" v-for="item in dishes" :key="item.id">
				<dish-card :dish="item" @open="goDetail(item)" />
			</view>
		</view>
		<empty-state v-else-if="!loading" icon="♥" title="还没有收藏" desc="在菜品页点一下收藏" />
	</view>
</template>

<script>
import NavBar from '@/components/nav-bar.vue'
import DishCard from '@/components/dish-card.vue'
import EmptyState from '@/components/empty-state.vue'
import { requireLogin } from '@/api/auth.js'
import { fetchMyFavorites } from '@/api/dish.js'
import { withLoading } from '@/utils/loading.js'

export default {
	components: { NavBar, DishCard, EmptyState },
	data() {
		return {
			/** 收藏的菜 */
			dishes: [],
			/** 加载中 */
			loading: false
		}
	},
	onShow() {
		if (!requireLogin({ replace: true })) return
		this.load()
	},
	onPullDownRefresh() {
		this.load(true)
	},
	methods: {
		/** 拉取收藏 */
		async load(silent) {
			this.loading = true
			try {
				const run = async () => {
					this.dishes = await fetchMyFavorites()
				}
				if (silent) await run()
				else await withLoading(run)
			} catch (e) {
				uni.showToast({ title: e.message || '加载失败', icon: 'none' })
			} finally {
				this.loading = false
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
}
.grid {
	display: flex;
	flex-wrap: wrap;
	padding: 8px 14px 24px;
	box-sizing: border-box;
}
.cell {
	width: 50%;
	padding: 6px;
	box-sizing: border-box;
}
</style>
