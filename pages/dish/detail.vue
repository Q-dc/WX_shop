<template>
	<!-- 菜品详情：对齐 Figma DishDetailScreen -->
	<view class="page" v-if="dish">
		<nav-bar title="菜品详情" />

		<!-- 头图：无图时显示占位符，避免空白块 -->
		<view class="hero-wrap">
			<image
				v-if="hasImage"
				class="hero"
				:src="cover"
				mode="aspectFill"
				@error="onCoverError"
			/>
			<view v-else class="hero-empty">
				<text class="hero-emoji">🍽</text>
			</view>
		</view>

		<view class="sheet">
			<view class="title-row">
				<text class="name">{{ dish.name }}</text>
				<view v-if="isOwner" class="edit-btn" @tap="goEdit">
					<text class="edit-txt">修改菜品</text>
				</view>
			</view>
			<text class="who">由 {{ dish.creator_nickname_snapshot || '微信用户' }} 上传</text>
			<text v-if="dish.description" class="desc">{{ dish.description }}</text>

			<view v-if="dish.tutorial_reference" class="tutorial" @tap="onCopy">
				<text class="star">★</text>
				<view class="tutorial-body">
					<text class="k">{{ tutorialText || '教程参考' }}</text>
					<text class="ref">{{ dish.tutorial_reference }}</text>
				</view>
				<text class="copy">复制</text>
			</view>
		</view>

		<view class="actions">
			<view class="act" @tap="onLike">
				<text class="ico" :class="{ on: liked }">{{ liked ? '♥' : '♡' }}</text>
				<text class="num">{{ dish.like_count || 0 }}</text>
			</view>
			<view class="act" @tap="onFav">
				<text class="ico bookmark" :class="{ onFav: favored }">{{ favored ? '★' : '☆' }}</text>
				<text class="num">{{ dish.favorite_count || 0 }}</text>
			</view>
			<view class="act">
				<text class="ico soft">💬</text>
				<text class="num">{{ dish.comment_count || 0 }}</text>
			</view>
		</view>

		<view class="sec">
			<text class="sec-title">全部评论</text>
			<view v-if="comments.length" class="comment-card">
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
			</view>
			<text v-else class="quiet">还没有评论，来说点什么</text>

			<view class="inline-composer">
				<input
					class="box"
					:value="draft"
					placeholder="说点什么…"
					placeholder-class="ph"
					maxlength="200"
					@input="onDraft"
				/>
				<button class="send" :disabled="sending || !draft.trim()" @tap="onSend">发送</button>
			</view>
		</view>
	</view>
	<view v-else class="page">
		<nav-bar title="菜品详情" />
		<empty-state v-if="missing" title="这道菜不存在" />
	</view>
</template>

<script>
import NavBar from '@/components/nav-bar.vue'
import EmptyState from '@/components/empty-state.vue'
import { getAuthUserId, isLoggedIn, requireLogin, ensureAuthReady } from '@/api/auth.js'
import {
	fetchDish,
	fetchDishFlags,
	likeDish,
	unlikeDish,
	favoriteDish,
	unfavoriteDish
} from '@/api/dish.js'
import { fetchComments, createComment } from '@/api/comment.js'
import { dishCover, DISH_DEFAULT, platformLabel, formatCommentTime } from '@/utils/format.js'
import { withLoading } from '@/utils/loading.js'

export default {
	components: { NavBar, EmptyState },
	data() {
		return {
			/** 菜品 id */
			dishId: '',
			/** 菜品 */
			dish: null,
			/** 评论 */
			comments: [],
			/** 是否已点赞 */
			liked: false,
			/** 是否已收藏 */
			favored: false,
			/** 点赞请求中 */
			likeBusy: false,
			/** 收藏请求中 */
			favBusy: false,
			/** 评论草稿 */
			draft: '',
			/** 发送中 */
			sending: false,
			/** 封面失败 */
			coverBroken: false,
			/** 不存在 */
			missing: false
		}
	},
	computed: {
		/** 是否有可展示的自定义图 */
		hasImage() {
			if (this.coverBroken || !this.dish) return false
			if (this.dish.use_default_image) return false
			return !!this.dish.image_url
		},
		/** 封面 */
		cover() {
			if (this.coverBroken) return DISH_DEFAULT
			return dishCover(this.dish)
		},
		/** 教程平台文案 */
		tutorialText() {
			if (!this.dish) return ''
			return platformLabel(this.dish.tutorial_platform, this.dish.tutorial_platform_other)
		},
		/** 是否上传者 */
		isOwner() {
			const id = getAuthUserId()
			return !!(id && this.dish && this.dish.creator_id === id)
		}
	},
	onLoad(query) {
		this.dishId = (query && query.id) || ''
	},
	onShow() {
		if (isLoggedIn()) ensureAuthReady().catch(() => {})
		this.load()
	},
	methods: {
		/** 分享这道菜 */
		getShareMessage() {
			return {
				title: (this.dish && this.dish.name) || '吃席啦',
				path: '/pages/dish/detail?id=' + this.dishId
			}
		},
		/** 分享到朋友圈 */
		getShareTimeline() {
			return {
				title: (this.dish && this.dish.name) || '吃席啦',
				query: 'id=' + this.dishId
			}
		},
		/** 封面失败 */
		onCoverError() {
			this.coverBroken = true
		},
		/** 评论时间 */
		timeOf(iso) {
			return formatCommentTime(iso)
		},
		/** 昵称首字 */
		letter(name) {
			return String(name || '友').trim().slice(0, 1)
		},
		/** 加载菜品、状态和评论 */
		async load() {
			if (!this.dishId) {
				this.missing = true
				return
			}
			try {
				await withLoading(async () => {
					const dish = await fetchDish(this.dishId)
					if (!dish) {
						this.dish = null
						this.missing = true
						return
					}
					this.missing = false
					this.coverBroken = false
					this.dish = dish
					this.comments = await fetchComments('dish', this.dishId)
					if (isLoggedIn()) {
						try {
							const flags = await fetchDishFlags(this.dishId)
							this.liked = flags.liked
							this.favored = flags.favored
						} catch (e) {
							// 点赞态读取失败不挡详情
							this.liked = false
							this.favored = false
						}
					} else {
						this.liked = false
						this.favored = false
					}
				})
			} catch (e) {
				uni.showToast({ title: e.message || '加载失败', icon: 'none' })
			}
		},
		/** 去编辑 */
		goEdit() {
			uni.navigateTo({ url: '/pages/dish/edit?id=' + this.dishId })
		},
		/** 复制教程 */
		onCopy() {
			const text = (this.dish && this.dish.tutorial_reference) || ''
			if (!text) return
			uni.setClipboardData({ data: text })
		},
		/** 点赞 */
		async onLike() {
			if (!requireLogin({ redirect: '/pages/dish/detail?id=' + this.dishId })) return
			if (this.likeBusy || !this.dish) return
			const was = this.liked
			const prev = this.dish.like_count || 0
			this.likeBusy = true
			this.liked = !was
			this.dish.like_count = Math.max(0, prev + (was ? -1 : 1))
			try {
				if (was) await unlikeDish(this.dish.id)
				else await likeDish(this.dish.id)
			} catch (e) {
				this.liked = was
				this.dish.like_count = prev
				uni.showToast({ title: e.message || '操作失败', icon: 'none' })
			} finally {
				this.likeBusy = false
			}
		},
		/** 收藏 */
		async onFav() {
			if (!requireLogin({ redirect: '/pages/dish/detail?id=' + this.dishId })) return
			if (this.favBusy || !this.dish) return
			const was = this.favored
			const prev = this.dish.favorite_count || 0
			this.favBusy = true
			this.favored = !was
			this.dish.favorite_count = Math.max(0, prev + (was ? -1 : 1))
			try {
				if (was) await unfavoriteDish(this.dish.id)
				else await favoriteDish(this.dish.id)
			} catch (e) {
				this.favored = was
				this.dish.favorite_count = prev
				uni.showToast({ title: e.message || '操作失败', icon: 'none' })
			} finally {
				this.favBusy = false
			}
		},
		/** 输入评论 */
		onDraft(e) {
			this.draft = String((e.detail && e.detail.value) || '')
		},
		/** 发送评论 */
		async onSend() {
			if (!requireLogin({ redirect: '/pages/dish/detail?id=' + this.dishId })) return
			const content = String(this.draft || '').trim()
			if (!content || this.sending || !this.dish) return
			const tempId = 'tmp-' + Date.now()
			const prev = this.dish.comment_count || 0
			this.comments = [
				{
					id: tempId,
					content,
					username_snapshot: '我',
					created_at: new Date().toISOString()
				}
			].concat(this.comments)
			this.dish.comment_count = prev + 1
			this.draft = ''
			this.sending = true
			try {
				const row = await createComment({
					targetType: 'dish',
					targetId: this.dishId,
					content
				})
				const index = this.comments.findIndex((item) => item.id === tempId)
				if (index >= 0) this.$set(this.comments, index, row)
			} catch (e) {
				this.comments = this.comments.filter((item) => item.id !== tempId)
				this.dish.comment_count = prev
				this.draft = content
				uni.showToast({ title: e.message || '评论失败', icon: 'none' })
			} finally {
				this.sending = false
			}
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
.hero-wrap {
	width: 100%;
	height: 208px;
	background: #ede9e3;
}
.hero {
	width: 100%;
	height: 100%;
	display: block;
}
.hero-empty {
	width: 100%;
	height: 100%;
	display: flex;
	align-items: center;
	justify-content: center;
}
.hero-emoji {
	font-size: 56px;
	opacity: 0.2;
	line-height: 1;
}
.sheet {
	background: #fff;
	padding: 16px;
	border-bottom: 1px solid rgba(0, 0, 0, 0.05);
}
.title-row {
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
	gap: 12px;
}
.name {
	flex: 1;
	font-size: 20px;
	font-weight: 900;
	color: #0f1a3d;
	line-height: 1.25;
}
.edit-btn {
	flex-shrink: 0;
	background: #eef2ff;
	padding: 6px 12px;
	border-radius: 12px;
}
.edit-txt {
	font-size: 12px;
	font-weight: 700;
	color: #1244cc;
}
.who {
	display: block;
	margin-top: 8px;
	font-size: 12px;
	color: #bbbbbb;
}
.desc {
	display: block;
	margin-top: 12px;
	font-size: 14px;
	line-height: 1.55;
	color: #555555;
}
.tutorial {
	margin-top: 12px;
	padding: 10px 12px;
	border-radius: 12px;
	background: #f9f8f2;
	display: flex;
	align-items: center;
	gap: 8px;
}
.star {
	color: #f5a623;
	font-size: 14px;
	flex-shrink: 0;
}
.tutorial-body {
	flex: 1;
	min-width: 0;
}
.k {
	display: block;
	font-size: 10px;
	color: #888888;
	margin-bottom: 2px;
}
.ref {
	display: block;
	font-size: 12px;
	color: #1244cc;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}
.copy {
	flex-shrink: 0;
	font-size: 11px;
	color: #bbbbbb;
}
.actions {
	background: #fff;
	display: flex;
	align-items: center;
	gap: 24px;
	padding: 12px 20px;
	border-bottom: 1px solid rgba(0, 0, 0, 0.05);
}
.act {
	display: flex;
	align-items: center;
	gap: 6px;
}
.ico {
	font-size: 20px;
	color: #cccccc;
	line-height: 1;
}
.ico.on {
	color: #e8332a;
}
.ico.onFav {
	color: #1244cc;
}
.ico.soft {
	font-size: 16px;
	opacity: 0.55;
}
.num {
	font-size: 14px;
	font-weight: 500;
	color: #555555;
}
.sec {
	padding: 16px;
}
.sec-title {
	display: block;
	font-size: 14px;
	font-weight: 700;
	color: #0f1a3d;
	margin-bottom: 12px;
}
.comment-card {
	background: #fff;
	border-radius: 16px;
	border: 1px solid rgba(0, 0, 0, 0.05);
	padding: 0 16px;
	margin-bottom: 12px;
}
.quiet {
	display: block;
	text-align: center;
	padding: 24px 0;
	color: #bbbbbb;
	font-size: 14px;
}
.comment {
	display: flex;
	padding: 12px 0;
	border-bottom: 1px solid rgba(0, 0, 0, 0.05);
}
.comment:last-child {
	border-bottom: none;
}
.c-avatar {
	width: 28px;
	height: 28px;
	border-radius: 50%;
	background: #1244cc;
	color: #fff;
	font-weight: 700;
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 12px;
	flex-shrink: 0;
}
.c-body {
	flex: 1;
	margin-left: 10px;
	min-width: 0;
}
.c-top {
	display: flex;
	align-items: center;
	gap: 8px;
	margin-bottom: 4px;
}
.c-name {
	font-size: 12px;
	font-weight: 700;
	color: #0f1a3d;
}
.c-time {
	font-size: 10px;
	color: #bbbbbb;
}
.c-text {
	display: block;
	font-size: 14px;
	line-height: 1.45;
	color: #444444;
}
.inline-composer {
	display: flex;
	gap: 8px;
	align-items: center;
	margin-top: 4px;
}
.box {
	flex: 1;
	height: 44px;
	line-height: 44px;
	padding: 0 14px;
	background: #fff;
	border-radius: 12px;
	border: 1px solid rgba(0, 0, 0, 0.08);
	font-size: 14px;
	color: #0f1a3d;
	box-sizing: border-box;
}
.ph {
	color: #bbbbbb;
	font-size: 14px;
	line-height: 44px;
}
.send {
	margin: 0;
	height: 44px;
	line-height: 44px;
	padding: 0 16px;
	border-radius: 12px;
	background: #1244cc;
	color: #fff;
	font-size: 14px;
	font-weight: 700;
}
.send::after {
	border: none;
}
.send[disabled] {
	opacity: 0.4;
}
</style>
