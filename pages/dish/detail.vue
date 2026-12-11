<template>
	<!-- 菜品详情：点赞、收藏、评论 -->
	<view class="page" v-if="dish">
		<nav-bar title="菜品" :action-text="isOwner ? '编辑' : ''" @action="goEdit" />

		<image class="hero" :src="cover" mode="aspectFill" @error="onCoverError" />

		<view class="sheet">
			<text class="name">{{ dish.name }}</text>
			<text class="who">{{ dish.creator_nickname_snapshot || '微信用户' }}</text>
			<text v-if="dish.description" class="desc">{{ dish.description }}</text>

			<view v-if="tutorialText || dish.tutorial_reference" class="tutorial" @tap="onCopy">
				<text class="k">教程</text>
				<text v-if="tutorialText" class="p">{{ tutorialText }}</text>
				<text v-if="dish.tutorial_reference" class="ref">{{ dish.tutorial_reference }}</text>
			</view>

			<view class="actions">
				<view class="act" :class="{ on: liked }" @tap="onLike">
					<text>{{ liked ? '♥' : '♡' }} {{ dish.like_count || 0 }}</text>
				</view>
				<view class="act" :class="{ on: favored }" @tap="onFav">
					<text>{{ favored ? '★' : '☆' }} {{ dish.favorite_count || 0 }}</text>
				</view>
			</view>
		</view>

		<view class="sec">
			<text class="sec-title">评论 {{ dish.comment_count || 0 }}</text>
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
			<text v-if="!comments.length" class="quiet">还没有评论，来做第一个</text>
		</view>

		<view class="composer">
			<input class="box" :value="draft" placeholder="说一句" maxlength="200" @input="onDraft" />
			<button class="send" :disabled="sending" @tap="onSend">发送</button>
		</view>
	</view>
	<view v-else class="page">
		<nav-bar title="菜品" />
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
		/** 封面失败改占位图 */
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
					this.dish = dish
					this.comments = await fetchComments('dish', this.dishId)
					if (isLoggedIn()) {
						const flags = await fetchDishFlags(this.dishId)
						this.liked = flags.liked
						this.favored = flags.favored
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
		/** 点赞，失败回滚 */
		async onLike() {
			if (!requireLogin()) return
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
		/** 收藏，失败回滚 */
		async onFav() {
			if (!requireLogin()) return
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
		/** 发送评论，失败回滚 */
		async onSend() {
			if (!requireLogin()) return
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
	padding-bottom: calc(72px + env(safe-area-inset-bottom));
	box-sizing: border-box;
}
.hero {
	width: 100%;
	height: 240px;
	background: #efece3;
	display: block;
}
.sheet,
.sec {
	margin: -18px 16px 0;
	background: #fff;
	border-radius: 20px;
	padding: 18px 16px;
	position: relative;
}
.sec {
	margin-top: 12px;
}
.name {
	display: block;
	font-size: 24px;
	font-weight: 800;
	color: #0f1a3d;
}
.who {
	display: block;
	margin-top: 6px;
	font-size: 13px;
	color: #8b93a7;
}
.desc {
	display: block;
	margin-top: 12px;
	font-size: 15px;
	line-height: 1.55;
	color: #0f1a3d;
}
.tutorial {
	margin-top: 14px;
	padding: 12px;
	border-radius: 12px;
	background: #f9f8f2;
}
.k {
	display: block;
	font-size: 12px;
	color: #8b93a7;
}
.p {
	display: block;
	margin-top: 4px;
	font-size: 14px;
	font-weight: 700;
	color: #1244cc;
}
.ref {
	display: block;
	margin-top: 4px;
	font-size: 13px;
	color: #5c6785;
}
.actions {
	display: flex;
	gap: 10px;
	margin-top: 16px;
}
.act {
	flex: 1;
	height: 42px;
	border-radius: 999px;
	background: #f9f8f2;
	color: #5c6785;
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 15px;
	font-weight: 700;
}
.act.on {
	color: #e8332a;
	background: #fdeceb;
}
.sec-title {
	font-size: 16px;
	font-weight: 800;
	color: #0f1a3d;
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
	line-height: 1.45;
	color: #0f1a3d;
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
