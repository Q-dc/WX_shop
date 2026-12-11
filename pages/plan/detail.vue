<template>
	<!-- 吃席详情：成员、分享加入、菜单、评论 -->
	<view class="page" v-if="plan">
		<nav-bar :title="plan.title || '吃席'" />

		<view class="hero">
			<text v-if="plan.status === 'deleted'" class="deleted">这场吃席已删除</text>
			<text class="time">{{ timeText }}</text>
			<text v-if="plan.address" class="addr">{{ plan.address }}</text>
			<text class="who">{{ plan.creator_nickname_snapshot || '微信用户' }} 发起</text>

			<view v-if="showActions && plan.status !== 'deleted'" class="hero-actions">
				<!-- 微信要求 open-type=share 才能拉起转发 -->
				<button class="share-btn" open-type="share">分享给好友</button>
				<button
					v-if="!joined && !joining"
					class="join-btn"
					:loading="joining"
					@tap="onJoin"
				>
					加入这场吃席
				</button>
				<button v-else-if="joined && !isOwner" class="leave-btn" @tap="onLeave">退出</button>
				<text v-else-if="joined" class="joined-tag">已在席上</text>
			</view>
		</view>

		<!-- 成员列表：谁点了加入 -->
		<view class="sec" v-if="showActions && plan.status !== 'deleted'">
			<view class="sec-head">
				<text class="sec-title">席上的人 {{ members.length }}</text>
			</view>
			<view v-if="members.length" class="members">
				<view v-for="m in members" :key="m.id" class="member" @tap="goUser(m)">
					<view class="m-avatar" :style="{ background: avatarColor(m.user_id) }">
						<image
							v-if="m.avatar_snapshot"
							class="m-img"
							:src="m.avatar_snapshot"
							mode="aspectFill"
						/>
						<text v-else class="m-letter">{{ letter(m.nickname_snapshot) }}</text>
					</view>
					<text class="m-name">{{ m.nickname_snapshot || '微信用户' }}</text>
					<text v-if="m.role === 'owner'" class="m-role">发起</text>
				</view>
			</view>
			<text v-else class="quiet">还没有人加入，分享给好友吧</text>
		</view>

		<view class="sec">
			<view class="sec-head">
				<text class="sec-title">这桌菜</text>
				<text v-if="showActions && plan.status !== 'deleted'" class="link" @tap="onAdd">加一道</text>
			</view>
			<view v-for="item in items" :key="item.id" class="dish" @tap="goDish(item)">
				<image class="cover" :src="coverOf(item)" mode="aspectFill" />
				<view class="meta">
					<text class="name">{{ (item.dishes && item.dishes.name) || item.dish_name_snapshot || '菜品' }}</text>
					<text class="sub">{{ itemDesc(item) }}</text>
				</view>
				<text v-if="showActions && canRemove(item)" class="remove" @tap.stop="onRemove(item)">撤下</text>
			</view>
			<text v-if="!items.length" class="quiet">还没人把菜摆上来</text>
		</view>

		<view v-if="showActions" class="sec">
			<text class="sec-title">评论 {{ plan.comment_count || 0 }}</text>
			<view v-for="item in comments" :key="item.id" class="comment">
				<!-- 有头像快照则展示图，否则首字占位 -->
				<view class="c-avatar" :style="{ background: avatarColor(item.user_id) }" @tap="goCommentUser(item)">
					<image
						v-if="item.avatar_snapshot"
						class="c-img"
						:src="item.avatar_snapshot"
						mode="aspectFill"
					/>
					<text v-else class="c-letter">{{ letter(item.username_snapshot) }}</text>
				</view>
				<view class="c-body">
					<view class="c-top">
						<text class="c-name" @tap="goCommentUser(item)">{{ item.username_snapshot || '微信用户' }}</text>
						<text class="c-time">{{ timeOf(item.created_at) }}</text>
					</view>
					<text class="c-text">{{ item.content }}</text>
				</view>
			</view>
			<text v-if="!comments.length" class="quiet">还没有评论</text>
		</view>

		<button v-if="showActions && isOwner && plan.status !== 'deleted'" class="danger" @tap="onDelete">删除这场吃席</button>

		<view v-if="showActions" class="composer">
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
import { getAuthUserId, getLocalProfile, isLoggedIn, requireLogin, ensureAuthReady } from '@/api/auth.js'
import {
	fetchPlan,
	fetchPlanItems,
	fetchPlanMembers,
	joinPlan,
	leavePlan,
	softDeletePlan,
	removePlanItem
} from '@/api/plan.js'
import { fetchComments, createComment } from '@/api/comment.js'
import { formatDiningTime, formatCommentTime, planItemCover } from '@/utils/format.js'
import { withLoading } from '@/utils/loading.js'
import { goTab } from '@/utils/nav.js'
import { fetchLoginActionsVisible } from '@/api/settings.js'

/** 头像底色 */
const AVATAR_COLORS = ['#1244CC', '#E8332A', '#F5A623', '#2E7D32', '#6A1B9A', '#00838F']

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
			/** 成员 */
			members: [],
			/** 是否已加入 */
			joined: false,
			/** 加入中 */
			joining: false,
			/** 评论 */
			comments: [],
			/** 评论草稿 */
			draft: '',
			/** 发送中 */
			sending: false,
			/** 找不到 */
			missing: false,
			/** 撤菜中 */
			removing: false,
			/** 是否已成功加载过当前席 */
			loadedOnce: false,
			/** 需要静默刷新（从加菜等写操作返回） */
			needRefresh: false,
			/** 分享/评论/加菜等：跟 login_actions_visible */
			showActions: false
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
		this.loadedOnce = false
	},
	async onShow() {
		try {
			this.showActions = await fetchLoginActionsVisible()
		} catch (e) {
			this.showActions = false
		}
		if (isLoggedIn()) ensureAuthReady().catch(() => {})
		const hasData = this.loadedOnce && this.plan && this.plan.id === this.planId
		if (hasData && !this.needRefresh) {
			// 同席再进：静默刷新，不挡界面
			this.load({ silent: true, joinAfter: this.showActions })
			return
		}
		this.needRefresh = false
		this.load({ silent: false, joinAfter: this.showActions })
	},
	onPullDownRefresh() {
		this.load({ fromPull: true, joinAfter: true })
	},
	methods: {
		/** 分享给微信好友（右上角菜单 + 按钮共用）；席名放最前 */
		getShareMessage() {
			const title = (this.plan && this.plan.title) || '一场吃席'
			const time = this.timeText || ''
			return {
				title: time ? `${title} · ${time}` : `来吃席：${title}`,
				path: '/pages/plan/detail?id=' + this.planId
			}
		},
		/** 分享到朋友圈 */
		getShareTimeline() {
			const title = (this.plan && this.plan.title) || '一场吃席'
			const time = this.timeText || ''
			return {
				title: time ? `${title} · ${time}` : `来吃席：${title}`,
				query: 'id=' + this.planId
			}
		},
		/** 头像色 */
		avatarColor(userId) {
			const s = String(userId || '')
			const code = s ? s.charCodeAt(s.length - 1) : 0
			return AVATAR_COLORS[code % AVATAR_COLORS.length]
		},
		/** 评论头像进用户主页 */
		goCommentUser(item) {
			if (!item || !item.user_id) return
			uni.navigateTo({ url: '/pages/profile/user?id=' + item.user_id })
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
		/** 刷新成员态 */
		syncJoined() {
			const uid = getAuthUserId()
			this.joined = !!(uid && this.members.some((m) => m.user_id === uid))
		},
		/**
		 * 加载详情：先出内容结束遮罩，再后台入席
		 * @param {{ fromPull?: boolean, silent?: boolean, joinAfter?: boolean }} opts
		 */
		async load(opts = {}) {
			const fromPull = !!opts.fromPull
			const silent = !!opts.silent || fromPull
			const joinAfter = opts.joinAfter !== false
			if (!this.planId) {
				this.missing = true
				if (fromPull) uni.stopPullDownRefresh()
				return
			}
			const run = async () => {
				const plan = await fetchPlan(this.planId)
				if (!plan) {
					this.plan = null
					this.missing = true
					this.loadedOnce = false
					return
				}
				this.missing = false
				this.plan = plan
				const [items, comments, members] = await Promise.all([
					fetchPlanItems(this.planId),
					fetchComments('plan', this.planId),
					fetchPlanMembers(this.planId)
				])
				this.items = items
				this.comments = comments
				this.members = members
				this.syncJoined()
				this.loadedOnce = true
			}
			try {
				if (silent) await run()
				else await withLoading(run)
			} catch (e) {
				uni.showToast({ title: e.message || '加载失败', icon: 'none' })
			} finally {
				if (fromPull) uni.stopPullDownRefresh()
			}
			// 遮罩结束后再入席，不挡首屏
			if (joinAfter) this.ensureJoined()
		},
		/** 已登录且未在席上则自动加入（不挡 UI） */
		async ensureJoined() {
			if (!isLoggedIn()) return
			if (!this.plan || this.plan.status === 'deleted') return
			if (this.joined || this.joining) return
			this.joining = true
			try {
				const row = await joinPlan(this.planId, this.plan)
				if (row && row.id && !row.already) {
					this.members = this.members.concat([row])
				} else {
					this.members = await fetchPlanMembers(this.planId)
				}
				this.syncJoined()
			} catch (e) {
				// 自动加入失败不打断浏览，仍可手动点加入
			} finally {
				this.joining = false
			}
		},
		/** 手动加入：未登录先登录 */
		async onJoin() {
			const redirect = '/pages/plan/detail?id=' + this.planId
			if (!requireLogin({ redirect })) return
			if (this.joining || this.joined) return
			this.joining = true
			try {
				const row = await joinPlan(this.planId, this.plan)
				if (row && row.id && !row.already) {
					this.members = this.members.concat([row])
				} else {
					this.members = await fetchPlanMembers(this.planId)
				}
				this.syncJoined()
				uni.showToast({ title: '已加入', icon: 'success' })
			} catch (e) {
				uni.showToast({ title: e.message || '加入失败', icon: 'none' })
			} finally {
				this.joining = false
			}
		},
		/** 退出席：退出后首页不再展示 */
		onLeave() {
			uni.showModal({
				title: '退出吃席',
				content: '确定退出这场吃席吗？退出后首页不再展示。',
				confirmColor: '#E8332A',
				success: async (res) => {
					if (!res.confirm) return
					try {
						await leavePlan(this.planId, this.plan)
						this.joined = false
						this.members = this.members.filter((m) => m.user_id !== getAuthUserId())
						uni.showToast({ title: '已退出', icon: 'none' })
						setTimeout(() => {
							uni.navigateBack({
								fail: () => goTab('/pages/home/home')
							})
						}, 400)
					} catch (e) {
						uni.showToast({ title: e.message || '退出失败', icon: 'none' })
					}
				}
			})
		},
		/** 点头像进用户主页 */
		goUser(m) {
			if (!m || !m.user_id) return
			uni.navigateTo({ url: '/pages/profile/user?id=' + m.user_id })
		},
		/** 打开菜品 */
		goDish(item) {
			if (!item.dish_id) return
			uni.navigateTo({ url: '/pages/dish/detail?id=' + item.dish_id })
		},
		/** 去加菜（返回后静默刷新） */
		onAdd() {
			if (!requireLogin({ redirect: '/pages/plan/detail?id=' + this.planId })) return
			this.needRefresh = true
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
		/** 撤菜 */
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
		/** 发送评论 */
		async onSend() {
			if (!requireLogin({ redirect: '/pages/plan/detail?id=' + this.planId })) return
			const content = String(this.draft || '').trim()
			if (!content || this.sending) return
			const tempId = 'tmp-' + Date.now()
			const profile = getLocalProfile() || {}
			const temp = {
				id: tempId,
				content,
				user_id: getAuthUserId(),
				username_snapshot: profile.nickname || '我',
				avatar_snapshot: profile.avatar_url || '',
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
							uni.navigateBack({ fail: () => goTab('/pages/home/home') })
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
.hero-actions {
	margin-top: 14px;
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
}
.share-btn,
.join-btn,
.leave-btn {
	margin: 0;
	height: 36px;
	line-height: 36px;
	padding: 0 14px;
	border-radius: 12px;
	font-size: 13px;
	font-weight: 700;
}
.share-btn {
	background: #1244cc;
	color: #fff;
}
.join-btn {
	background: #e8332a;
	color: #fff;
}
.leave-btn {
	background: #f0ede8;
	color: #555;
}
.share-btn::after,
.join-btn::after,
.leave-btn::after {
	border: none;
}
.joined-tag {
	font-size: 12px;
	font-weight: 600;
	color: #1244cc;
	background: #eef2ff;
	padding: 6px 10px;
	border-radius: 999px;
}
.members {
	display: flex;
	flex-wrap: wrap;
	gap: 14px 12px;
	margin-top: 12px;
}
.member {
	width: 56px;
	display: flex;
	flex-direction: column;
	align-items: center;
}
.m-avatar {
	width: 44px;
	height: 44px;
	border-radius: 50%;
	overflow: hidden;
	display: flex;
	align-items: center;
	justify-content: center;
}
.m-img {
	width: 100%;
	height: 100%;
}
.m-letter {
	color: #fff;
	font-size: 16px;
	font-weight: 700;
}
.m-name {
	margin-top: 4px;
	font-size: 11px;
	color: #0f1a3d;
	max-width: 56px;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	text-align: center;
}
.m-role {
	margin-top: 2px;
	font-size: 10px;
	color: #e8332a;
	font-weight: 600;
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
	overflow: hidden;
	background: #efece3;
	color: #fff;
	font-weight: 700;
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 14px;
	flex-shrink: 0;
}
.c-img {
	width: 100%;
	height: 100%;
}
.c-letter {
	color: #fff;
	font-size: 14px;
	font-weight: 700;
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
	line-height: 40px;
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
