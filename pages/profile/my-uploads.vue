<template>
	<!-- 我上传的菜：下拉刷新 + 触底分页 -->
	<view class="page">
		<nav-bar
			title="我上传的菜"
			:action-text="canMutate ? '上传' : ''"
			fallback="/pages/profile/profile"
			@action="onCreate"
		/>
		<view class="grid" v-if="dishes.length">
			<view class="cell" v-for="item in dishes" :key="item.id">
				<dish-card
					:dish="item"
					:show-edit="canMutate"
					@open="goDetail(item)"
					@edit="goEdit(item)"
				/>
				<view class="meta-row">
					<text class="vis" :class="{ private: item.is_public === false }">
						{{ item.is_public === false ? '仅自己可见' : '公开' }}
					</text>
					<text v-if="canMutate" class="del" @tap="onDelete(item)">删除</text>
				</view>
			</view>
		</view>
		<empty-state
			v-else-if="!loading"
			icon="🥢"
			title="还没上传过菜"
			:action-text="canMutate ? '上传一道' : ''"
			@action="onCreate"
		/>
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
import { fetchMyDishes, softDeleteDish } from '@/api/dish.js'
import { withLoading } from '@/utils/loading.js'
import { markDirty, MENU_CACHE_KEY } from '@/utils/cache.js'
import { fetchLoginActionsVisible, peekLoginActionsVisible } from '@/api/settings.js'

export default {
	components: { NavBar, DishCard, EmptyState },
	data() {
		return {
			/** 我上传的菜 */
			dishes: [],
			/** 当前页 */
			page: 0,
			/** 是否还有更多 */
			hasMore: true,
			/** 首屏/刷新中 */
			loading: false,
			/** 触底加载中 */
			loadingMore: false,
			/** 是否允许上传/编辑/删除 */
			canMutate: peekLoginActionsVisible()
		}
	},
	onShow() {
		if (!requireLogin({ replace: true })) return
		fetchLoginActionsVisible()
			.then((v) => {
				this.canMutate = v
			})
			.catch(() => {})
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
				const res = await fetchMyDishes({ page })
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
		/** 打开详情 */
		goDetail(item) {
			uni.navigateTo({ url: '/pages/dish/detail?id=' + item.id })
		},
		/** 去编辑 */
		goEdit(item) {
			uni.navigateTo({ url: '/pages/dish/edit?id=' + item.id })
		},
		/** 上传新菜 */
		onCreate() {
			uni.navigateTo({ url: '/pages/dish/edit' })
		},
		/** 删除 */
		onDelete(item) {
			uni.showModal({
				title: '删除菜品',
				content: `确定删除「${item.name}」？`,
				confirmColor: '#E8332A',
				success: async (res) => {
					if (!res.confirm) return
					try {
						await softDeleteDish(item.id)
						this.dishes = this.dishes.filter((d) => d.id !== item.id)
						markDirty(MENU_CACHE_KEY)
						uni.showToast({ title: '已删除', icon: 'success' })
					} catch (e) {
						uni.showToast({ title: e.message || '删除失败', icon: 'none' })
					}
				}
			})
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
.meta-row {
	display: flex;
	justify-content: space-between;
	align-items: center;
	margin-top: 6px;
	padding: 0 2px;
}
.vis {
	font-size: 11px;
	color: #1244cc;
	font-weight: 600;
}
.vis.private {
	color: #888;
}
.del {
	font-size: 12px;
	color: #e8332a;
	font-weight: 600;
}
.more-tip {
	text-align: center;
	color: #8b93a7;
	font-size: 12px;
	padding: 8px 0 20px;
}
</style>
