<template>
	<!-- 吃席首页：顶部可滑动 banner，右上角用上传美食图 -->
	<view class="page">
		<view class="hero" :style="{ paddingTop: headerPaddingTop + 'px' }">
			<swiper
				class="hero-swiper"
				:style="{ height: heroHeight + 'px' }"
				:current="heroIndex"
				circular
				autoplay
				:interval="4500"
				:duration="400"
				@change="onHeroChange"
			>
				<swiper-item v-for="(slide, idx) in heroSlides" :key="idx">
					<view class="slide">
						<!-- 右上美食图：来自公开上传图，无则默认图 -->
						<view class="hero-img-wrap">
							<image class="hero-img" :src="slide.image" mode="aspectFill" />
						</view>

						<view class="hero-inner" :style="{ paddingRight: headerPaddingRight + 'px' }">
							<view class="brand-block">
								<text class="brand">吃席啦</text>
								<text class="en">SUNDAY TABLE</text>
							</view>
							<text class="tagline">{{ slide.tagline }}</text>

							<view class="big">
								<text class="line dark">{{ slide.line1 }}</text>
								<text class="line dark">{{ slide.line2 }}</text>
								<view class="hot-wrap">
									<text class="line hot">{{ slide.line3 }}</text>
									<image class="underline" src="/static/hero-underline.png" mode="widthFix" />
								</view>
							</view>

							<text class="sub">{{ slide.sub }}</text>
						</view>
					</view>
				</swiper-item>
			</swiper>

			<view class="cta-row" :style="{ paddingRight: headerPaddingRight + 'px' }">
				<!-- 仅隐藏「发起」新增入口 -->
				<button v-if="canMutate" class="cta" @tap="onCreate">
					<text class="cta-plus">+</text>
					<text class="cta-txt">发起吃席计划</text>
				</button>
				<view class="dots" :class="{ alone: !canMutate }">
					<view
						v-for="(slide, idx) in heroSlides"
						:key="'d' + idx"
						class="dot"
						:class="dotClass(idx)"
					/>
				</view>
			</view>
		</view>

		<!-- 待吃席列表始终展示；空态发起按钮跟开关 -->
		<view class="sec">
			<view class="sec-head">
				<text class="sec-title">待吃席</text>
				<text class="sec-count">{{ plans.length }} 个计划</text>
			</view>
			<plan-card v-for="item in plans" :key="item.id" :plan="item" @open="goDetail(item)" />
			<empty-state
				v-if="!plans.length && !loading"
				icon="🍽"
				:title="canMutate ? '还没有吃席计划，快发起一个吧！' : '还没有吃席计划'"
				:action-text="canMutate ? '发起吃席计划' : ''"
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
import { fetchHeroImageUrls } from '@/api/dish.js'
import { peekLoginActionsVisible } from '@/api/settings.js'
import { getCapsuleSafeArea } from '@/utils/safe-area.js'
import { withLoading } from '@/utils/loading.js'
import {
	readCache,
	writeCache,
	isDirty,
	clearDirty,
	HOME_CACHE_KEY,
	HERO_CACHE_KEY,
	HOME_CACHE_TTL,
	HERO_CACHE_TTL
} from '@/utils/cache.js'

/** 首页列表新鲜窗口：无脏标时可跳过请求 */
const HOME_FRESH_MS = 45 * 1000

/** 默认头图 */
const DEFAULT_HERO = '/static/hero-food.png'

/** 三屏文案（图随机换，文案轮换） */
const HERO_COPY = [
	{
		tagline: '· 一起吃饭，才是生活 ·',
		line1: '今晚',
		line2: '吃点',
		line3: '热闹的',
		sub: '好饭 · 好人 · 好时光'
	},
	{
		tagline: '· 一桌好菜，胜过千言 ·',
		line1: '把菜',
		line2: '摆上',
		line3: '同一桌',
		sub: '分享 · 加菜 · 一起吃'
	},
	{
		tagline: '· 热气腾腾，刚刚好 ·',
		line1: '约上',
		line2: '喜欢的',
		line3: '那几道',
		sub: '周末 · 家宴 · 小聚'
	}
]

/**
 * 打乱数组（不改原数组）
 * @param {Array} list
 */
function shuffle(list) {
	const arr = (list || []).slice()
	for (let i = arr.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1))
		const t = arr[i]
		arr[i] = arr[j]
		arr[j] = t
	}
	return arr
}

export default {
	components: { TabBar, PlanCard, EmptyState },
	data() {
		return {
			/** 顶栏安全距离 */
			headerPaddingTop: 20,
			/** 避开胶囊的右距 */
			headerPaddingRight: 16,
			/** swiper 高度 */
			heroHeight: 320,
			/** 当前 banner 下标 */
			heroIndex: 0,
			/** banner 页：文案 + 图 */
			heroSlides: HERO_COPY.map((c) => ({ ...c, image: DEFAULT_HERO })),
			/** 吃席列表 */
			plans: [],
			/** 当前页码，从 0 开始 */
			page: 0,
			/** 是否还有下一页 */
			hasMore: true,
			/** 列表请求中 */
			loading: false,
			/** 上次列表拉取时间戳，短时跳过 */
			lastFetchAt: 0,
			/** 是否允许新增/编辑/删除入口（同步缓存先上屏，防闪） */
			canMutate: peekLoginActionsVisible()
		}
	},
	async onShow() {
		if (!isLoggedIn() && !isGuest()) {
			uni.reLaunch({ url: '/pages/login/login' })
			return
		}
		const safe = getCapsuleSafeArea()
		this.headerPaddingTop = safe.headerPaddingTop
		this.headerPaddingRight = safe.headerPaddingRight
		this.heroHeight = 300 + Math.max(0, safe.headerPaddingTop - 20)
		// 只读本地缓存，避免每进页打开关接口导致卡顿/闪
		this.canMutate = peekLoginActionsVisible()
		this.loadHeroImages(false)
		const cached = readCache(HOME_CACHE_KEY, { maxAgeMs: HOME_CACHE_TTL, allowStale: true })
		if (!this.plans.length && cached && cached.length) this.plans = cached
		if (isLoggedIn()) {
			ensureAuthReady().catch(() => {})
		}
		const dirty = isDirty(HOME_CACHE_KEY)
		const fresh = this.lastFetchAt && Date.now() - this.lastFetchAt < HOME_FRESH_MS
		// 有列表且新鲜且无脏：直接展示，不请求（脏标优先，加菜/评论后必须静默拉）
		if (!dirty && fresh && this.plans.length) return
		this.reload(!!this.plans.length)
	},
	onPullDownRefresh() {
		this.loadHeroImages(true)
		this.reload(true)
	},
	onReachBottom() {
		this.loadMore()
	},
	methods: {
		/**
		 * 指示点样式：当前红，其余蓝
		 * @param {number} idx
		 */
		dotClass(idx) {
			return idx === this.heroIndex ? 'red' : 'blue'
		},
		/** swiper 切换 */
		onHeroChange(e) {
			const i = e.detail && e.detail.current
			this.heroIndex = typeof i === 'number' ? i : 0
		},
		/**
		 * 用公开上传的美食图随机填右上角（最多 3 张）
		 * @param {boolean} force 下拉刷新时强制重拉
		 */
		async loadHeroImages(force) {
			try {
				if (!force) {
					const cached = readCache(HERO_CACHE_KEY, { maxAgeMs: HERO_CACHE_TTL })
					if (cached && cached.length) {
						this.applyHeroImages(cached)
						return
					}
				}
				const urls = await fetchHeroImageUrls(12)
				const picked = shuffle(urls).slice(0, 3)
				while (picked.length < 3) picked.push(DEFAULT_HERO)
				writeCache(HERO_CACHE_KEY, picked)
				this.applyHeroImages(picked)
			} catch (e) {
				this.applyHeroImages([DEFAULT_HERO, DEFAULT_HERO, DEFAULT_HERO])
			}
		},
		/**
		 * 把图填进三屏文案
		 * @param {string[]} images
		 */
		applyHeroImages(images) {
			const imgs = images && images.length ? images : [DEFAULT_HERO]
			this.heroSlides = HERO_COPY.map((copy, i) => ({
				...copy,
				image: imgs[i % imgs.length] || DEFAULT_HERO
			}))
		},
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
		 * 按 id 合并列表，减少圆图闪动
		 * @param {Array} prev
		 * @param {Array} next
		 */
		mergePlans(prev, next) {
			const map = {}
			;(prev || []).forEach((p) => {
				if (p && p.id) map[p.id] = p
			})
			return (next || []).map((row) => {
				const old = map[row.id]
				if (!old) return row
				// 接口带回 preview_items（含空数组）就用新的；仅缺字段时才保留旧圆图防闪
				return {
					...row,
					preview_items: Array.isArray(row.preview_items)
						? row.preview_items
						: old.preview_items
				}
			})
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
				// 新数组引用，避免小程序同 key 列表不刷新
				const next = reset
					? this.mergePlans(this.plans, res.list)
					: this.plans.concat(res.list || [])
				this.plans = next.slice()
				this.page = page
				this.hasMore = res.hasMore
				this.lastFetchAt = Date.now()
				if (reset) {
					writeCache(HOME_CACHE_KEY, this.plans)
					clearDirty(HOME_CACHE_KEY)
				}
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
	background: #f9f8f2;
	padding-bottom: 8px;
}
.hero-swiper {
	width: 100%;
}
.slide {
	position: relative;
	height: 100%;
	overflow: hidden;
	box-sizing: border-box;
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
	padding-bottom: 8px;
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
	font-size: 11px;
	color: #999999;
	letter-spacing: 2px;
}
.cta-row {
	display: flex;
	align-items: center;
	gap: 12px;
	padding: 12px 0 16px 20px;
	box-sizing: border-box;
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
/* 无发起按钮时指示点靠右 */
/* 无发起按钮时指示点靠右 */
.dots.alone {
	margin-left: auto;
}
.dot {
	width: 8px;
	height: 8px;
	border-radius: 50%;
	background: #1244cc;
	transition: background 0.2s;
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
