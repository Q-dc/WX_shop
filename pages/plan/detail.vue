<template>
	<!-- 吃席详情：菜单、评论、软删除 -->
	<view class="page" v-if="plan">
		<nav-bar :title="plan.title || '吃席'" />

		<view class="hero">
			<text v-if="plan.status === 'deleted'" class="deleted">这场吃席已删除</text>
			<text class="time">{{ timeText }}</text>
			<text v-if="plan.address" class="addr">{{ plan.address }}</text>
			<text class="who">{{ plan.creator_nickname_snapshot || '微信用户' }} 发起</text>
		</view>

		<view class="sec">
			<view class="sec-head">
				<text class="sec-title">这桌菜</text>
				<text v-if="plan.status !== 'deleted'" class="link" @tap="onAdd">加一道</text>
			</view>
			<view v-for="item in items" :key="item.id" class="dish" @tap="goDish(item)">
				<image class="cover" :src="coverOf(item)" mode="aspectFill" />
				<view class="meta">
					<text class="name">{{ (item.dishes && item.dishes.name) || item.dish_name_snapshot || '菜品' }}</text>
					<text class="sub">{{ itemDesc(item) }}</text>
				</view>
				<text v-if="canRemove(item)" class="remove" @tap.stop="onRemove(item)">撤下</text>
			</view>
			<text v-if="!items.length" class="quiet">还没人把菜摆上来</text>
		</view>

		<view class="sec">
			<text class="sec-title">评论 {{ plan.comment_count || 0 }}</text>
			<view v-for="item in comments" :key="item.id" class="comment">
				<view class="c-avatar">{{ letter(item.username_snapshot) }}</view>
				<view class="c-body">
					<view class="c-top">
						<text class="c-name">{{ item.username_snapshot || '微信用户' }}</text>
						<text class="c-time">{{ timeOf(item.created_at) }}</text>
					</view>
					<text class="c-text">{{ item.content }}</text>
				</view>
			</view>
			<text v-if="!comments.length" class="quiet">还没有评论</text>
		</view>

		<button v-if="isOwner && plan.status !== 'deleted'" class="danger" @tap="onDelete">删除这场吃席</button>

		<view class="composer">
			<input class="box" :value="draft" placeholder="说一句" maxlength="200" @input="onDraft" />
			<button class="send" :disabled="sending" @tap="onSend">发送</button>
		</view>
	</view>
	<view v-else class="page">
		<nav-bar title="吃席" />
		<empty-state v-if="missing" title="这场吃席不存在或已删除" />
	</view>
</template>

<script>
import NavBar from '@/components/nav-bar.vue'
import EmptyState from '@/components/empty-state.vue'
import { getAuthUserId, isLoggedIn, requireLogin, ensureAuthReady } from '@/api/auth.js'
import { fetchPlan, fetchPlanItems, softDeletePlan, removePlanItem } from '@/api/plan.js'
import { fetchComments, createComment } from '@/api/comment.js'
import { formatDiningTime, formatCommentTime, planItemCover } from '@/utils/format.js'
import { withLoading } from '@/utils/loading.js'

export default {
	components: { NavBar, EmptyState },
	data() {
		return {
			/** 吃席 id */
			planId: '',
			/** 吃席详情 */
			plan: null,
			/** 席上的菜 */
			items: [],
			/** 评论 */
			comments: [],
			/** 评论草稿 */
			draft: '',
			/** 发送中 */
			sending: false,
			/** 找不到 */
			missing: false,
			/** 撤菜中，避免连点 */
			removing: false
		}
	},
	computed: {
		/** 开席时间 */
		timeText() {
			return formatDiningTime(this.plan && this.plan.dining_time)
		},
		/** 是否创建者 */
		isOwner() {
			const id = getAuthUserId()
			return !!(id && this.plan && this.plan.creator_id === id)
		}
	},
	onLoad(query) {
		this.planId = (query && query.id) || ''
	},
	onShow() {
		if (isLoggedIn()) ensureAuthReady().catch(() => {})
		this.load()
	},
	methods: {
		/** 分享这场吃席 */
		getShareMessage() {
			return {
				title: (this.plan && this.plan.title) || '吃席啦',
				path: '/pages/plan/detail?id=' + this.planId
			}
		},
		/** 分享到朋友圈 */
		getShareTimeline() {
			return {
				title: (this.plan && this.plan.title) || '吃席啦',
				query: 'id=' + this.planId
			}
		},
		/** 菜品封面 */
		coverOf(item) {
			return planItemCover(item)
		},
		/** 菜品一句说明 */
		itemDesc(item) {
			const text = item.dishes && item.dishes.description
			return text || '点击查看做法'
		},
		/** 评论时间 */
		timeOf(iso) {
			return formatCommentTime(iso)
		},
		/** 昵称首字 */
		letter(name) {
			return String(name || '友').trim().slice(0, 1)
		},
		/** 已登录且席未删除即可撤菜 */
		canRemove() {
			if (!this.plan || this.plan.status === 'deleted') return false
			return !!getAuthUserId()
		},
		/** 加载详情、菜和评论 */
		async load() {
			if (!this.planId) {
				this.missing = true
				return
			}
			try {
				await withLoading(async () => {
					const plan = await fetchPlan(this.planId)
					if (!plan) {
						this.plan = null
						this.missing = true
						return
					}
					this.missing = false
					this.plan = plan
					this.items = await fetchPlanItems(this.planId)
					this.comments = await fetchComments('plan', this.planId)
				})
			} catch (e) {
				uni.showToast({ title: e.message || '加载失败', icon: 'none' })
			}
		},
		/** 打开菜品 */
		goDish(item) {
			if (!item.dish_id) return
			uni.navigateTo({ url: '/pages/dish/detail?id=' + item.dish_id })
		},
		/** 去加菜 */
		onAdd() {
			if (!requireLogin()) return
			uni.navigateTo({ url: '/pages/plan/select-dishes?mode=add&planId=' + this.planId })
		},
		/** 确认后撤下一道菜 */
		onRemove(item) {
			if (this.removing) return
			if (!requireLogin()) return
			uni.showModal({
				title: '撤下这道菜',
				content: '确定从这场吃席撤下吗？',
				confirmColor: '#E8332A',
				success: (res) => {
					if (!res.confirm) return
					this.doRemove(item)
				}
			})
		},
		/** 撤菜，失败则回滚 */
		doRemove(item) {
			if (this.removing || !this.plan) return
			const prevItems = this.items.slice()
			const prevCount = this.plan.dish_count || 0
			this.removing = true
			this.items = this.items.filter((row) => row.id !== item.id)
			this.plan.dish_count = Math.max(0, prevCount - 1)
			removePlanItem(item.id)
				.catch((e) => {
					this.items = prevItems
					this.plan.dish_count = prevCount
					uni.showToast({ title: e.message || '撤菜失败', icon: 'none' })
				})
				.finally(() => {
					this.removing = false
				})
		},
		/** 输入评论 */
		onDraft(e) {
			this.draft = String((e.detail && e.detail.value) || '')
		},
		/** 发送评论，失败则回滚 */
		async onSend() {
			if (!requireLogin()) return
			const content = String(this.draft || '').trim()
			if (!content || this.sending) return
			const tempId = 'tmp-' + Date.now()
			const temp = {
				id: tempId,
				content,
				username_snapshot: '我',
				created_at: new Date().toISOString()
			}
			const prevCount = this.plan.comment_count || 0
			this.comments = [temp].concat(this.comments)
			this.plan.comment_count = prevCount + 1
			this.draft = ''
			this.sending = true
			try {
				const row = await createComment({
					targetType: 'plan',
					targetId: this.planId,
					content
				})
				const index = this.comments.findIndex((item) => item.id === tempId)
				if (index >= 0) this.$set(this.comments, index, row)
			} catch (e) {
				this.comments = this.comments.filter((item) => item.id !== tempId)
				this.plan.comment_count = prevCount
				this.draft = content
				uni.showToast({ title: e.message || '评论失败', icon: 'none' })
			} finally {
				this.sending = false
			}
		},
		/** 软删除吃席 */
		onDelete() {
			uni.showModal({
				title: '删除吃席',
				content: '删除后他人将看不到这场吃席',
				confirmColor: '#E8332A',
				success: async (res) => {
					if (!res.confirm) return
					try {
						await softDeletePlan(this.planId)
						uni.showToast({ title: '已删除', icon: 'success' })
						setTimeout(() => {
							uni.navigateBack({ fail: () => uni.reLaunch({ url: '/pages/home/home' }) })
						}, 400)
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
	padding-bottom: calc(72px + env(safe-area-inset-bottom));
	box-sizing: border-box;
}
.hero,
.sec {
	margin: 8px 20px 0;
	background: #fff;
	border-radius: 18px;
	padding: 16px;
}
.deleted {
	display: block;
	color: #e8332a;
	font-size: 13px;
	font-weight: 700;
	margin-bottom: 6px;
}
.time {
	display: block;
	font-size: 22px;
	font-weight: 800;
	color: #e8332a;
}
.addr,
.who {
	display: block;
	margin-top: 6px;
	font-size: 14px;
	color: #5c6785;
}
.sec-head {
	display: flex;
	justify-content: space-between;
	align-items: center;
}
.sec-title {
	font-size: 16px;
	font-weight: 800;
	color: #0f1a3d;
}
.link {
	color: #1244cc;
	font-size: 14px;
	font-weight: 700;
}
.dish {
	display: flex;
	align-items: center;
	margin-top: 12px;
}
.cover {
	width: 56px;
	height: 56px;
	border-radius: 12px;
	background: #efece3;
}
.meta {
	flex: 1;
	margin-left: 10px;
	min-width: 0;
}
.name {
	display: block;
	font-size: 15px;
	font-weight: 700;
	color: #0f1a3d;
}
.sub {
	display: block;
	margin-top: 4px;
	font-size: 12px;
	color: #8b93a7;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}
.remove {
	color: #e8332a;
	font-size: 13px;
	padding: 8px;
}
.quiet {
	display: block;
	margin-top: 12px;
	color: #8b93a7;
	font-size: 13px;
}
.comment {
	display: flex;
	margin-top: 14px;
}
.c-avatar {
	width: 32px;
	height: 32px;
	border-radius: 50%;
	background: #efece3;
	color: #1244cc;
	font-weight: 700;
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 14px;
}
.c-body {
	flex: 1;
	margin-left: 10px;
}
.c-top {
	display: flex;
	justify-content: space-between;
}
.c-name {
	font-size: 13px;
	font-weight: 700;
	color: #0f1a3d;
}
.c-time {
	font-size: 11px;
	color: #8b93a7;
}
.c-text {
	display: block;
	margin-top: 4px;
	font-size: 14px;
	color: #0f1a3d;
	line-height: 1.45;
}
.danger {
	margin: 18px 20px 0;
	height: 46px;
	line-height: 46px;
	border-radius: 999px;
	background: #fff;
	color: #e8332a;
	font-size: 15px;
	font-weight: 700;
	border: 1px solid #f3c7c4;
}
.danger::after {
	border: none;
}
.composer {
	position: fixed;
	left: 0;
	right: 0;
	bottom: 0;
	display: flex;
	gap: 8px;
	padding: 10px 16px calc(10px + env(safe-area-inset-bottom));
	background: #f9f8f2;
}
.box {
	flex: 1;
	height: 40px;
	background: #fff;
	border-radius: 999px;
	padding: 0 14px;
	font-size: 14px;
}
.send {
	width: 72px;
	height: 40px;
	line-height: 40px;
	border-radius: 999px;
	background: #1244cc;
	color: #fff;
	font-size: 14px;
	font-weight: 700;
	padding: 0;
	margin: 0;
}
.send::after {
	border: none;
}
</style>
