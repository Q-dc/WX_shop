<template>
	<!-- 选菜：对齐 Figma CreatePlan2 -->
	<view class="page">
		<nav-bar title="选择菜品" />

		<!-- 步骤条：第 2 步高亮 -->
		<view class="steps">
			<view class="step">
				<view class="num done">✓</view>
				<text class="step-txt">填写信息</text>
			</view>
			<view class="step-line on" />
			<view class="step">
				<view class="num on">2</view>
				<text class="step-txt on">选择菜品</text>
			</view>
		</view>

		<view class="search-box">
			<input
				class="search"
				placeholder="搜索菜品名称…"
				placeholder-class="ph"
				:value="keyword"
				confirm-type="search"
				@input="onSearch"
			/>
		</view>

		<view class="list">
			<view
				v-for="item in dishes"
				:key="item.id"
				class="row"
				:class="{ on: isSelected(item.id), off: isLocked(item.id) }"
				@tap="toggle(item)"
			>
				<view class="check" :class="{ on: isSelected(item.id), lock: isLocked(item.id) }">
					<text v-if="isSelected(item.id)" class="tick">✓</text>
				</view>
				<image class="cover" :src="coverOf(item)" mode="aspectFill" />
				<view class="meta">
					<text class="name">{{ item.name }}</text>
					<text v-if="item.description" class="desc">{{ shortDesc(item.description) }}</text>
				</view>
			</view>
			<empty-state
				v-if="!dishes.length && !loading"
				icon="🥢"
				title="没有可选的菜"
				desc="先上传一道，再把它摆上桌子"
				action-text="上传菜品"
				@action="goUpload"
			/>
			<view v-if="dishes.length" class="more-tip">
				<text v-if="loadingMore">加载中...</text>
				<text v-else-if="!hasMore">没有更多了</text>
			</view>
		</view>

		<view class="bar">
			<text v-if="selectedIds.length" class="picked">已选 {{ selectedIds.length }} 道菜</text>
			<view class="bar-row">
				<button class="back-btn" @tap="onBackEdit">返回修改</button>
				<button class="ok" :loading="submitting" :disabled="submitting" @tap="onConfirm">
					{{ confirmText }}
				</button>
			</view>
		</view>
	</view>
</template>

<script>
import NavBar from '@/components/nav-bar.vue'
import EmptyState from '@/components/empty-state.vue'
import { requireLogin } from '@/api/auth.js'
import {
	readPlanDraft,
	clearPlanDraft,
	createPlan,
	addPlanItems,
	fetchPlanItems
} from '@/api/plan.js'
import { fetchDishes } from '@/api/dish.js'
import { dishCover } from '@/utils/format.js'
import { withLoading } from '@/utils/loading.js'
import { ensureLoginActionsVisible } from '@/api/settings.js'

export default {
	components: { NavBar, EmptyState },
	data() {
		return {
			/** create=新建吃席，否则往已有席加菜 */
			mode: 'create',
			/** 已有吃席 id */
			planId: '',
			/** 搜索词 */
			keyword: '',
			/** 可选菜 */
			dishes: [],
			/** 已选菜 id */
			selectedIds: [],
			/** 已选菜快照 */
			picked: {},
			/** 已经在席上、不可再选的菜 */
			lockedIds: [],
			/** 首屏/刷新中 */
			loading: false,
			/** 触底加载中 */
			loadingMore: false,
			/** 提交中 */
			submitting: false,
			/** 搜索防抖 */
			timer: null,
			/** 是否还有更多 */
			hasMore: true,
			/** 当前页 */
			page: 0
		}
	},
	computed: {
		/** 底部主按钮文案 */
		confirmText() {
			if (this.submitting) return '创建中…'
			if (this.mode === 'create') return '创建吃席计划'
			const n = this.selectedIds.length
			return n ? `加入这桌（${n}）` : '加入这桌'
		}
	},
	async onLoad(query) {
		if (!(await ensureLoginActionsVisible())) return
		if (!requireLogin({ replace: true })) return
		const options = query || {}
		this.mode = options.mode === 'create' || !options.planId ? 'create' : 'add'
		this.planId = options.planId || ''
		if (this.mode === 'create' && !readPlanDraft()) {
			uni.showToast({ title: '请先填写吃席信息', icon: 'none' })
			setTimeout(() => {
				uni.redirectTo({ url: '/pages/plan/create' })
			}, 400)
		}
	},
	async onShow() {
		if (!(await ensureLoginActionsVisible({ silent: true }))) return
		if (!requireLogin()) return
		this.prepare()
	},
	onReachBottom() {
		if (this.loading || this.loadingMore || !this.hasMore) return
		this.load(false)
	},
	methods: {
		/** 封面 */
		coverOf(item) {
			return dishCover(item)
		},
		/** 描述截断 */
		shortDesc(text) {
			const s = String(text || '')
			return s.length > 30 ? s.slice(0, 30) + '…' : s
		},
		/** 是否已选 */
		isSelected(id) {
			return this.selectedIds.indexOf(id) >= 0
		},
		/** 是否已在席上 */
		isLocked(id) {
			return this.lockedIds.indexOf(id) >= 0
		},
		/** 进入时补齐已在席上的菜 */
		async prepare() {
			if (this.planId) {
				try {
					const items = await fetchPlanItems(this.planId)
					this.lockedIds = items.map((item) => item.dish_id)
				} catch (e) {}
			}
			this.load(true)
		},
		/** 搜索 */
		onSearch(e) {
			this.keyword = String((e.detail && e.detail.value) || '')
			if (this.timer) clearTimeout(this.timer)
			this.timer = setTimeout(() => this.load(true), 300)
		},
		/**
		 * 加载可选菜（分页；有数据时静默）
		 * @param {boolean} reset
		 */
		async load(reset) {
			if (reset) {
				if (this.loading) return
				this.loading = true
			} else {
				if (this.loadingMore || this.loading) return
				this.loadingMore = true
			}
			const page = reset ? 0 : this.page + 1
			const silent = !reset || this.dishes.length > 0
			const run = async () => {
				const res = await fetchDishes({ page, keyword: this.keyword, pageSize: 30 })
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
			}
		},
		/** 勾选或取消 */
		toggle(item) {
			if (this.isLocked(item.id)) return
			const index = this.selectedIds.indexOf(item.id)
			if (index >= 0) {
				this.selectedIds.splice(index, 1)
				this.$delete(this.picked, item.id)
				return
			}
			this.selectedIds.push(item.id)
			this.$set(this.picked, item.id, {
				id: item.id,
				name: item.name,
				image_url: item.image_url,
				use_default_image: item.use_default_image
			})
		},
		/** 去上传新菜 */
		goUpload() {
			if (!requireLogin()) return
			uni.navigateTo({ url: '/pages/dish/edit' })
		},
		/** 返回修改信息 */
		onBackEdit() {
			if (this.mode === 'create') {
				uni.navigateBack()
				return
			}
			uni.navigateBack()
		},
		/** 选中的菜品对象 */
		selectedDishes() {
			return this.selectedIds.map((id) => this.picked[id]).filter(Boolean)
		},
		/** 发起或加菜 */
		async onConfirm() {
			if (this.submitting) return
			if (!requireLogin()) return
			const picked = this.selectedDishes()
			if (!picked.length && this.mode !== 'create') {
				uni.showToast({ title: '先选一道菜', icon: 'none' })
				return
			}
			this.submitting = true
			uni.showLoading({ title: '提交中', mask: true })
			try {
				if (this.mode === 'create') {
					const draft = readPlanDraft()
					if (!draft) throw new Error('吃席信息丢了，请返回重填')
					const plan = await createPlan(draft)
					if (picked.length) {
						try {
							await addPlanItems(plan.id, picked)
						} catch (e) {
							uni.showToast({ title: e.message || '部分菜没加上', icon: 'none' })
						}
					}
					clearPlanDraft()
					uni.redirectTo({ url: '/pages/plan/detail?id=' + plan.id })
				} else {
					await addPlanItems(this.planId, picked)
					uni.navigateBack()
				}
			} catch (e) {
				uni.showToast({ title: e.message || '提交失败', icon: 'none' })
			} finally {
				uni.hideLoading()
				this.submitting = false
			}
		}
	}
}
</script>

<style scoped>
.page {
	min-height: 100vh;
	background: #f9f8f2;
	padding-bottom: calc(120px + env(safe-area-inset-bottom));
	box-sizing: border-box;
}
.steps {
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 12px 16px;
	border-bottom: 1px solid rgba(0, 0, 0, 0.05);
	background: #f9f8f2;
}
.step {
	display: flex;
	align-items: center;
	gap: 6px;
	flex-shrink: 0;
}
.num {
	width: 24px;
	height: 24px;
	border-radius: 50%;
	background: #e0ddd8;
	color: #999;
	font-size: 12px;
	font-weight: 700;
	display: flex;
	align-items: center;
	justify-content: center;
	line-height: 24px;
	text-align: center;
}
.num.done {
	background: #e0ddd8;
	color: #999;
}
.num.on {
	background: #1244cc;
	color: #fff;
}
.step-txt {
	font-size: 14px;
	font-weight: 500;
	color: #999;
	line-height: 1.2;
}
.step-txt.on {
	font-weight: 700;
	color: #1244cc;
}
.step-line {
	flex: 1;
	height: 1px;
	background: #e0ddd8;
}
.step-line.on {
	background: #1244cc;
}
.search-box {
	padding: 12px 16px;
	background: #fff;
	border-bottom: 1px solid rgba(0, 0, 0, 0.05);
}
.search {
	height: 42px;
	line-height: 42px;
	padding: 0 14px;
	background: #f4f3ef;
	border-radius: 12px;
	font-size: 14px;
	color: #0f1a3d;
	box-sizing: border-box;
}
.ph {
	color: #bbbbbb;
	font-size: 14px;
	line-height: 42px;
}
.list {
	background: #fff;
	padding-bottom: 8px;
}
.more-tip {
	text-align: center;
	color: #8b93a7;
	font-size: 12px;
	padding: 12px 0 8px;
}
.row {
	display: flex;
	align-items: center;
	gap: 12px;
	padding: 12px 16px;
	border-bottom: 1px solid rgba(0, 0, 0, 0.05);
	background: #fff;
}
.row.on {
	background: #eef2ff;
}
.row.off {
	opacity: 0.5;
}
.check {
	width: 20px;
	height: 20px;
	border-radius: 50%;
	border: 2px solid #cccccc;
	display: flex;
	align-items: center;
	justify-content: center;
	box-sizing: border-box;
	flex-shrink: 0;
}
.check.on {
	background: #1244cc;
	border-color: #1244cc;
}
.check.lock {
	background: #efece3;
	border-color: #efece3;
}
.tick {
	color: #fff;
	font-size: 11px;
	font-weight: 700;
	line-height: 1;
}
.cover {
	width: 40px;
	height: 40px;
	border-radius: 50%;
	background: #ede9e3;
	flex-shrink: 0;
}
.meta {
	flex: 1;
	min-width: 0;
}
.name {
	display: block;
	font-size: 14px;
	font-weight: 700;
	color: #0f1a3d;
	line-height: 1.3;
}
.desc {
	display: block;
	margin-top: 2px;
	font-size: 12px;
	color: #888;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}
.bar {
	position: fixed;
	left: 0;
	right: 0;
	bottom: 0;
	padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
	background: #f9f8f2;
	border-top: 1px solid rgba(0, 0, 0, 0.05);
	box-sizing: border-box;
}
.picked {
	display: block;
	text-align: center;
	font-size: 12px;
	color: #888;
	margin-bottom: 8px;
}
.bar-row {
	display: flex;
	gap: 12px;
}
.back-btn,
.ok {
	flex: 1;
	margin: 0;
	height: 48px;
	line-height: 48px;
	border-radius: 16px;
	font-size: 14px;
	font-weight: 700;
	padding: 0;
}
.back-btn {
	background: #fff;
	color: #1244cc;
	border: 1px solid rgba(18, 68, 204, 0.3);
}
.ok {
	background: #1244cc;
	color: #fff;
}
.back-btn::after,
.ok::after {
	border: none;
}
</style>
