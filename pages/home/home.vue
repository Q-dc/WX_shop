<template>
	<!-- 吃席首页：严格对齐 Figma Make HomeScreen -->
	<view class="page">
		<view class="hero" :style="{ paddingTop: headerPaddingTop + 'px' }">
			<!-- 右上食物图：贴边 + 左下大圆角 -->
			<view class="hero-img-wrap" :style="{ paddingRight: 0 }">
				<image class="hero-img" src="/static/hero-food.png" mode="aspectFill" />
			</view>
 
			<view class="hero-inner" :style="{ paddingRight: headerPaddingRight + 'px' }">
				<view class="brand-block">
					<text class="brand">吃席啦</text>
					<text class="en">SUNDAY TABLE</text>
				</view>
				<text class="tagline">· 一起吃饭，才是生活 ·</text>

				<!-- 大标题三行，第三行蓝色 + 红色手绘下划线 -->
				<view class="big">
					<text class="line dark">今晚</text>
					<text class="line dark">吃点</text>
					<view class="hot-wrap">
						<text class="line hot">热闹的</text>
						<image class="underline" src="/static/hero-underline.png" mode="widthFix" />
					</view>
				</view>

				<text class="sub">好饭 · 好人 · 好时光</text>

				<view class="cta-row">
					<button class="cta" @tap="onCreate">
						<text class="cta-plus">+</text>
						<text class="cta-txt">发起吃席计划</text>
					</button>
					<view class="dots">
						<view class="dot blue" />
						<view class="dot blue" />
						<view class="dot red" />
					</view>
				</view>
			</view>
		</view>

		<view class="sec">
			<view class="sec-head">
				<text class="sec-title">待吃席</text>
				<text class="sec-count">{{ plans.length }} 个计划</text>
			</view>
			<plan-card v-for="item in plans" :key="item.id" :plan="item" @open="goDetail(item)" />
			<empty-state
				v-if="!plans.length && !loading"
				icon="🍽"
				title="还没有吃席计划，快发起一个吧！"
				action-text="发起吃席计划"
				@action="onCreate"
			/>
			<view v-if="plans.length" class="more-tip">
				<text v-if="loading">加载中...</text>
				<text v-else-if="!hasMore">没有更多了</text>
			</view>
		</view>

		<tab-bar current="/pages/home/home" />
	</view>
</template>

<script>
import TabBar from '@/components/tab-bar.vue'
import PlanCard from '@/components/plan-card.vue'
import EmptyState from '@/components/empty-state.vue'
import { ensureAuthReady, isLoggedIn, isGuest, requireLogin } from '@/api/auth.js'
import { fetchActivePlans } from '@/api/plan.js'
import { getCapsuleSafeArea } from '@/utils/safe-area.js'
import { withLoading } from '@/utils/loading.js'
import { readCache, writeCache, HOME_CACHE_KEY } from '@/utils/cache.js'

export default {
	components: { TabBar, PlanCard, EmptyState },
	data() {
		return {
			/** 顶栏安全距离 */
			headerPaddingTop: 20,
			/** 避开胶囊的右距 */
			headerPaddingRight: 16,
			/** 吃席列表 */
			plans: [],
			/** 当前页码，从 0 开始 */
			page: 0,
			/** 是否还有下一页 */
			hasMore: true,
			/** 列表请求中 */
			loading: false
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
		if (!this.plans.length) {
			const cached = readCache(HOME_CACHE_KEY)
			if (cached && cached.length) this.plans = cached
		}
		if (isLoggedIn()) {
			ensureAuthReady().catch(() => {})
		}
		this.reload(!!this.plans.length)
	},
	onPullDownRefresh() {
		this.reload(true)
	},
	onReachBottom() {
		this.loadMore()
	},
	methods: {
		/** 重新拉第一页 */
		async reload(silent) {
			await this.fetchPage(0, true, silent)
		},
		/** 加载下一页 */
		loadMore() {
			if (this.loading || !this.hasMore) return
			this.fetchPage(this.page + 1, false, true)
		},
		/**
		 * 拉取一页吃席
		 * @param {number} page
		 * @param {boolean} reset
		 * @param {boolean} silent
		 */
		async fetchPage(page, reset, silent) {
			if (this.loading) return
			this.loading = true
			const run = async () => {
				const res = await fetchActivePlans({ page })
				this.plans = reset ? res.list : this.plans.concat(res.list)
				this.page = page
				this.hasMore = res.hasMore
				if (reset) writeCache(HOME_CACHE_KEY, this.plans)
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
		/** 打开发起吃席 */
		onCreate() {
			if (!requireLogin()) return
			uni.navigateTo({ url: '/pages/plan/create' })
		},
		/** 打开吃席详情 */
		goDetail(item) {
			uni.navigateTo({ url: '/pages/plan/detail?id=' + item.id })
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
.hero {
	position: relative;
	overflow: hidden;
	background: #f9f8f2;
	padding-bottom: 24px;
}
.hero-img-wrap {
	position: absolute;
	right: 0;
	top: 0;
	width: 170px;
	height: 170px;
	overflow: hidden;
	border-bottom-left-radius: 60px;
	background: #ede9e3;
	z-index: 0;
}
.hero-img {
	width: 100%;
	height: 100%;
	display: block;
}
.hero-inner {
	position: relative;
	z-index: 1;
	padding-left: 20px;
	box-sizing: border-box;
}
.brand {
	display: block;
	font-size: 18px;
	font-weight: 900;
	color: #1244cc;
	letter-spacing: 1px;
	line-height: 1.2;
}
.en {
	display: block;
	margin-top: 2px;
	font-size: 9px;
	letter-spacing: 0.25em;
	font-weight: 500;
	color: #aaaaaa;
	text-transform: uppercase;
}
.tagline {
	display: block;
	margin-top: 10px;
	margin-bottom: 12px;
	font-size: 13px;
	color: #555555;
	font-style: italic;
}
.big {
	display: flex;
	flex-direction: column;
}
.line {
	font-size: 46px;
	line-height: 1.05;
	font-weight: 900;
	letter-spacing: -0.5px;
}
.dark {
	color: #0f1a3d;
}
.hot-wrap {
	position: relative;
	align-self: flex-start;
	padding-bottom: 8px;
}
.hot {
	color: #1244cc;
}
.underline {
	position: absolute;
	left: 0;
	bottom: 0;
	width: 100%;
	height: 10px;
}
.sub {
	display: block;
	margin-top: 16px;
	margin-bottom: 20px;
	font-size: 11px;
	color: #999999;
	letter-spacing: 2px;
}
.cta-row {
	display: flex;
	align-items: center;
	gap: 12px;
}
.cta {
	margin: 0;
	display: flex;
	flex-direction: row;
	align-items: center;
	justify-content: center;
	height: 44px;
	padding: 0 20px;
	border-radius: 16px;
	background: #1244cc;
	box-shadow: 0 4px 14px rgba(18, 68, 204, 0.28);
	line-height: 1;
}
.cta::after {
	border: none;
}
.cta-plus {
	color: #fff;
	font-size: 18px;
	font-weight: 700;
	margin-right: 6px;
	line-height: 1;
}
.cta-txt {
	color: #fff;
	font-size: 14px;
	font-weight: 700;
	line-height: 1;
}
.dots {
	display: flex;
	align-items: center;
	gap: 6px;
}
.dot {
	width: 8px;
	height: 8px;
	border-radius: 50%;
}
.dot.blue {
	background: #1244cc;
}
.dot.red {
	background: #e8332a;
}
.sec {
	padding-top: 8px;
}
.sec-head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 8px 16px 12px;
}
.sec-title {
	font-size: 16px;
	font-weight: 900;
	color: #0f1a3d;
}
.sec-count {
	font-size: 12px;
	color: #888888;
}
.more-tip {
	text-align: center;
	color: #8b93a7;
	font-size: 12px;
	padding: 8px 0 16px;
}
</style>
