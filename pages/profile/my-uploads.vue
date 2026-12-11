<template>
	<!-- 我上传的菜：可见性标记 + 编辑 -->
	<view class="page">
		<nav-bar title="我上传的菜" action-text="上传" fallback="/pages/profile/profile" @action="onCreate" />
		<view class="grid" v-if="dishes.length">
			<view class="cell" v-for="item in dishes" :key="item.id">
				<dish-card
					:dish="item"
					:show-edit="true"
					@open="goDetail(item)"
					@edit="goEdit(item)"
				/>
				<view class="meta-row">
					<text class="vis" :class="{ private: item.is_public === false }">
						{{ item.is_public === false ? '仅自己可见' : '公开' }}
					</text>
					<text class="del" @tap="onDelete(item)">删除</text>
				</view>
			</view>
		</view>
		<empty-state
			v-else-if="!loading"
			icon="🥢"
			title="还没上传过菜"
			action-text="上传一道"
			@action="onCreate"
		/>
	</view>
</template>

<script>
import NavBar from '@/components/nav-bar.vue'
import DishCard from '@/components/dish-card.vue'
import EmptyState from '@/components/empty-state.vue'
import { requireLogin } from '@/api/auth.js'
import { fetchMyDishes, softDeleteDish } from '@/api/dish.js'
import { withLoading } from '@/utils/loading.js'
import { clearCache, MENU_CACHE_KEY } from '@/utils/cache.js'

export default {
	components: { NavBar, DishCard, EmptyState },
	data() {
		return {
			/** 我上传的菜 */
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
		/** 拉取我的菜 */
		async load(silent) {
			this.loading = true
			try {
				const run = async () => {
					this.dishes = await fetchMyDishes()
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
						clearCache(MENU_CACHE_KEY)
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
</style>
