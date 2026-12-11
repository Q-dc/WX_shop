<template>
	<!-- 我发起的吃席 -->
	<view class="page">
		<nav-bar title="我的吃席" fallback="/pages/profile/profile" />
		<view class="list">
			<plan-card v-for="item in plans" :key="item.id" :plan="item" @open="goDetail(item)" />
			<empty-state
				v-if="!plans.length && !loading"
				title="你还没有发起吃席"
				:desc="canMutate ? '从首页开始一场' : ''"
				:action-text="canMutate ? '发起吃席计划' : ''"
				@action="onCreate"
			/>
		</view>
	</view>
</template>

<script>
import NavBar from '@/components/nav-bar.vue'
import PlanCard from '@/components/plan-card.vue'
import EmptyState from '@/components/empty-state.vue'
import { requireLogin } from '@/api/auth.js'
import { fetchMyPlans } from '@/api/plan.js'
import { withLoading } from '@/utils/loading.js'
import { fetchLoginActionsVisible, peekLoginActionsVisible } from '@/api/settings.js'

export default {
	components: { NavBar, PlanCard, EmptyState },
	data() {
		return {
			/** 我的吃席 */
			plans: [],
			/** 加载中 */
			loading: false,
			/** 是否允许发起 */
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
		this.load()
	},
	onPullDownRefresh() {
		this.load(true)
	},
	methods: {
		/** 拉取我发起且未删除的吃席 */
		async load(silent) {
			this.loading = true
			const run = async () => {
				this.plans = await fetchMyPlans()
			}
			try {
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
			uni.navigateTo({ url: '/pages/plan/detail?id=' + item.id })
		},
		/** 去发起 */
		onCreate() {
			uni.navigateTo({ url: '/pages/plan/create' })
		}
	}
}
</script>

<style scoped>
.page {
	min-height: 100vh;
	background: #f9f8f2;
}
.list {
	padding: 8px 20px 32px;
}
</style>
