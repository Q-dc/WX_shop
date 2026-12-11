<template>
	<!-- Vue2 必须单根；canvas 一并包进根节点 -->
	<view class="root">
		<!-- 菜品详情：评论 / 套模板 / 可见性 / 删除 -->
		<view class="page" v-if="dish">
			<nav-bar title="菜品详情" />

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
					<!-- 编辑入口跟开关 -->
					<view v-if="canMutate && isOwner" class="edit-btn" @tap="goEdit">
						<text class="edit-txt">修改菜品</text>
					</view>
				</view>

				<!-- 点击头像/昵称进主页 -->
				<view class="who-row" @tap="goUser">
					<view class="who-avatar" :style="{ background: avatarColor(dish.creator_id) }">
						<image
							v-if="dish.creator_avatar_snapshot"
							class="who-img"
							:src="dish.creator_avatar_snapshot"
							mode="aspectFill"
						/>
						<text v-else class="who-letter">{{ letter(dish.creator_nickname_snapshot) }}</text>
					</view>
					<view class="who-meta">
						<text class="who">由 {{ dish.creator_nickname_snapshot || '微信用户' }} 上传</text>
						<text class="who-tip">点击查看主页与菜品</text>
					</view>
					<text class="arrow">›</text>
				</view>

				<text v-if="dish.description" class="desc">{{ dish.description }}</text>

				<view v-if="dish.tutorial_reference" class="tutorial" @tap="onCopy">
					<text class="star">★</text>
					<view class="tutorial-body">
						<text class="k">{{ tutorialText || '教程参考' }}</text>
						<text class="ref">{{ dish.tutorial_reference }}</text>
					</view>
					<text class="copy">复制</text>
				</view>

				<!-- 分享/套模板/可见性/删除：属 UGC 社交，开关关闭时整行隐藏 -->
				<view v-if="canMutate" class="tool-row">
					<button class="tool-btn share" open-type="share">分享给好友</button>
					<button v-if="!isOwner" class="tool-btn primary" @tap="onUseTemplate">使用这道菜</button>
					<button v-if="isOwner" class="tool-btn" @tap="onTogglePublic">
						{{ dish.is_public !== false ? '设为仅自己可见' : '设为所有人可见' }}
					</button>
					<button v-if="isOwner" class="tool-btn danger-outline" @tap="onDelete">删除菜品</button>
				</view>
				<text v-if="canMutate && isOwner && dish.is_public === false" class="private-tip">
					当前仅自己可见，分享后好友可能打不开；可先「设为所有人可见」
				</text>
			</view>

			<!-- 点赞/收藏/评论数：社交互动，开关关时隐藏 -->
			<view v-if="canMutate" class="actions">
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
					<text class="num">{{ cmtCount }}</text>
				</view>
			</view>

			<!-- 评论区：用户交流，开关关时隐藏 -->
			<view v-if="canMutate" class="sec">
				<text class="sec-title">全部评论 {{ cmtCount }}</text>
				<view v-for="item in cmtList" :key="item.id" class="comment-row cardish">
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
				<text v-if="cmtCount === 0" class="quiet">还没有评论，来说点什么</text>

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
			<empty-state v-if="missing" title="这道菜不存在或不可见" />
		</view>
		<!-- 仅生成分享图时挂载；画在屏外左侧，避免原生 canvas 盖住详情闪一下 -->
		<canvas
			v-if="shareCanvasOn"
			canvas-id="dishShareCard"
			class="share-canvas"
			:style="{ width: '500px', height: '400px' }"
		/>
	</view>
</template>

<script>
import NavBar from '@/components/nav-bar.vue'
import EmptyState from '@/components/empty-state.vue'
import { getAuthUserId, getLocalProfile, isLoggedIn, requireLogin, ensureAuthReady } from '@/api/auth.js'
import {
	fetchDish,
	fetchDishFlags,
	likeDish,
	unlikeDish,
	favoriteDish,
	unfavoriteDish,
	setDishPublic,
	softDeleteDish
} from '@/api/dish.js'
import { fetchComments, createComment } from '@/api/comment.js'
import { dishCover, DISH_DEFAULT, platformLabel, formatCommentTime } from '@/utils/format.js'
import { withLoading } from '@/utils/loading.js'
import { markDirty, MENU_CACHE_KEY } from '@/utils/cache.js'
import { makeDishShareCard, dishShareTitle } from '@/utils/share-card.js'
import { peekLoginActionsVisible } from '@/api/settings.js'

const AVATAR_COLORS = ['#1244CC', '#E8332A', '#F5A623', '#2E7D32', '#6A1B9A', '#00838F']

export default {
	components: { NavBar, EmptyState },
	data() {
		return {
			dishId: '',
			dish: null,
			/** 评论列表（勿用 comments，小程序侧易异常） */
			cmtList: [],
			/** 加载序号，防止 onShow 并发把列表冲掉 */
			loadSeq: 0,
			liked: false,
			favored: false,
			likeBusy: false,
			favBusy: false,
			draft: '',
			sending: false,
			coverBroken: false,
			missing: false,
			/** 预生成的转发封面本地路径 */
			shareCardPath: '',
			/** 正在生成封面 */
			shareCardBusy: false,
			/** 是否挂载分享画布（用完即卸，防闪屏） */
			shareCanvasOn: false,
			/** 是否允许新增/编辑/删除入口 */
			canMutate: peekLoginActionsVisible()
		}
	},
	computed: {
		hasImage() {
			if (this.coverBroken || !this.dish) return false
			if (this.dish.use_default_image) return false
			return !!this.dish.image_url
		},
		cover() {
			if (this.coverBroken) return DISH_DEFAULT
			return dishCover(this.dish)
		},
		tutorialText() {
			if (!this.dish) return ''
			return platformLabel(this.dish.tutorial_platform, this.dish.tutorial_platform_other)
		},
		isOwner() {
			const id = getAuthUserId()
			return !!(id && this.dish && this.dish.creator_id === id)
		},
		/** 评论数：只在 JS 里算，模板里绝不写 || 链 */
		cmtCount() {
			const nList = Array.isArray(this.cmtList) ? this.cmtList.length : 0
			const nDish = this.dish ? Number(this.dish.comment_count) : 0
			const n = nList > 0 ? nList : nDish > 0 ? nDish : 0
			return Number.isFinite(n) ? n : 0
		}
	},
	onLoad(query) {
		this.dishId = (query && query.id) || ''
		this.cmtList = []
	},
	onShow() {
		this.canMutate = peekLoginActionsVisible()
		if (isLoggedIn()) ensureAuthReady().catch(() => {})
		this.load()
	},
	methods: {
		/** 分享给微信好友（按钮 open-type=share + 右上角菜单） */
		getShareMessage() {
			const name = (this.dish && this.dish.name) || '一道好菜'
			const who = (this.dish && this.dish.creator_nickname_snapshot) || ''
			const msg = {
				// 菜名放最前，聊天列表一眼能扫到
				title: dishShareTitle({ name, creator: who }),
				path: '/pages/dish/detail?id=' + this.dishId
			}
			// 只用预裁好的 5:4 图；原图会被微信偏顶部裁切，看起来不垂直居中
			if (this.shareCardPath) msg.imageUrl = this.shareCardPath
			else this.prepareShareCard()
			return msg
		},
		/** 分享到朋友圈 */
		getShareTimeline() {
			const name = (this.dish && this.dish.name) || '一道好菜'
			const who = (this.dish && this.dish.creator_nickname_snapshot) || ''
			const msg = {
				title: dishShareTitle({ name, creator: who }),
				query: 'id=' + this.dishId
			}
			if (this.shareCardPath) msg.imageUrl = this.shareCardPath
			else this.prepareShareCard()
			return msg
		},
		/** 预生成带文案的分享封面（失败重试一次） */
		async prepareShareCard() {
			// 开关关时不生成分享图
			if (!this.canMutate || !this.dish || this.shareCardBusy) return
			this.shareCardBusy = true
			const who = this.dish.creator_nickname_snapshot || '微信用户'
			const run = () =>
				makeDishShareCard({
					canvasId: 'dishShareCard',
					component: this,
					imageSrc: this.cover || DISH_DEFAULT,
					title: this.dish.name || '一道好菜',
					subtitle: who + ' 上传'
				})
			try {
				// 先挂载屏外画布，导出后再卸掉，避免原生层盖住详情
				this.shareCanvasOn = true
				await this.$nextTick()
				await new Promise((r) => setTimeout(r, 50))
				let path = ''
				try {
					path = await run()
				} catch (e1) {
					path = await run()
				}
				this.shareCardPath = path || ''
			} catch (e) {
				this.shareCardPath = ''
			} finally {
				this.shareCanvasOn = false
				this.shareCardBusy = false
			}
		},
		avatarColor(userId) {
			const s = String(userId || '')
			const code = s ? s.charCodeAt(s.length - 1) : 0
			return AVATAR_COLORS[code % AVATAR_COLORS.length]
		},
		onCoverError() {
			this.coverBroken = true
		},
		timeOf(iso) {
			return formatCommentTime(iso)
		},
		letter(name) {
			return String(name || '友').trim().slice(0, 1)
		},
		/** 进上传者主页 */
		goUser() {
			if (!this.dish || !this.dish.creator_id) return
			uni.navigateTo({ url: '/pages/profile/user?id=' + this.dish.creator_id })
		},
		/** 评论者主页 */
		goCommentUser(item) {
			if (!item || !item.user_id) return
			uni.navigateTo({ url: '/pages/profile/user?id=' + item.user_id })
		},
		async load() {
			if (!this.dishId) {
				this.missing = true
				return
			}
			const seq = ++this.loadSeq
			try {
				await withLoading(async () => {
					const dish = await fetchDish(this.dishId)
					if (seq !== this.loadSeq) return
					if (!dish) {
						this.dish = null
						this.missing = true
						this.cmtList = []
						return
					}
					this.missing = false
					this.coverBroken = false
					this.dish = dish

					let list = []
					try {
						list = await fetchComments('dish', this.dishId)
					} catch (ce) {
						list = []
						uni.showToast({ title: ce.message || '评论加载失败', icon: 'none' })
					}
					if (seq !== this.loadSeq) return

					// 强制换新数组引用，触发小程序列表更新
					const rows = Array.isArray(list) ? list.slice() : []
					this.cmtList = rows
					if (rows.length) {
						this.$set(this.dish, 'comment_count', rows.length)
					}

					if (isLoggedIn()) {
						try {
							const flags = await fetchDishFlags(this.dishId)
							if (seq !== this.loadSeq) return
							this.liked = flags.liked
							this.favored = flags.favored
						} catch (e) {
							this.liked = false
							this.favored = false
						}
					} else {
						this.liked = false
						this.favored = false
					}
				})
				if (seq !== this.loadSeq) return
				this.shareCardPath = ''
				this.$nextTick(() => this.prepareShareCard())
			} catch (e) {
				if (seq === this.loadSeq) {
					uni.showToast({ title: e.message || '加载失败', icon: 'none' })
				}
			}
		},
		goEdit() {
			uni.navigateTo({ url: '/pages/dish/edit?id=' + this.dishId })
		},
		/** 套用为模板去发自己的菜 */
		onUseTemplate() {
			if (!requireLogin({ redirect: '/pages/dish/detail?id=' + this.dishId })) return
			uni.navigateTo({ url: '/pages/dish/edit?templateId=' + this.dishId })
		},
		/** 切换公开/仅自己 */
		onTogglePublic() {
			if (!this.isOwner || !this.dish) return
			const next = this.dish.is_public === false
			const tip = next ? '设为所有人可见？' : '设为仅自己可见后，他人主页和菜单将看不到这道菜'
			uni.showModal({
				title: next ? '公开菜品' : '设为私密',
				content: tip,
				confirmColor: '#1244CC',
				success: async (res) => {
					if (!res.confirm) return
					try {
						await setDishPublic(this.dishId, next)
						this.dish.is_public = next
						markDirty(MENU_CACHE_KEY)
						uni.showToast({ title: next ? '已公开' : '已设为仅自己可见', icon: 'none' })
					} catch (e) {
						uni.showToast({ title: e.message || '设置失败', icon: 'none' })
					}
				}
			})
		},
		/** 软删除 */
		onDelete() {
			uni.showModal({
				title: '删除菜品',
				content: '删除后菜单和主页不再显示；已加入吃席的菜名快照仍会保留',
				confirmColor: '#E8332A',
				confirmText: '确认删除',
				success: async (res) => {
					if (!res.confirm) return
					try {
						await softDeleteDish(this.dishId)
						markDirty(MENU_CACHE_KEY)
						uni.showToast({ title: '已删除', icon: 'success' })
						setTimeout(() => {
							uni.navigateBack({
								fail: () => uni.reLaunch({ url: '/pages/menu/menu' })
							})
						}, 400)
					} catch (e) {
						uni.showToast({ title: e.message || '删除失败', icon: 'none' })
					}
				}
			})
		},
		onCopy() {
			const text = (this.dish && this.dish.tutorial_reference) || ''
			if (!text) return
			uni.setClipboardData({ data: text })
		},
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
		onDraft(e) {
			this.draft = String((e.detail && e.detail.value) || '')
		},
		async onSend() {
			if (!requireLogin({ redirect: '/pages/dish/detail?id=' + this.dishId })) return
			const content = String(this.draft || '').trim()
			if (!content || this.sending || !this.dish) return
			const tempId = 'tmp-' + Date.now()
			const prev = this.dish.comment_count || 0
			const profile = getLocalProfile() || {}
			this.cmtList = [
				{
					id: tempId,
					content,
					username_snapshot: profile.nickname || '我',
					avatar_snapshot: profile.avatar_url || '',
					user_id: getAuthUserId(),
					created_at: new Date().toISOString()
				}
			].concat(this.cmtList)
			this.$set(this.dish, 'comment_count', prev + 1)
			this.draft = ''
			this.sending = true
			try {
				const row = await createComment({
					targetType: 'dish',
					targetId: this.dishId,
					content
				})
				const index = this.cmtList.findIndex((item) => item.id === tempId)
				if (index >= 0) this.$set(this.cmtList, index, row)
			} catch (e) {
				this.cmtList = this.cmtList.filter((item) => item.id !== tempId)
				this.$set(this.dish, 'comment_count', prev)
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
/* 单根容器，不改变原页面布局 */
.root {
	min-height: 100vh;
}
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
.who-row {
	margin-top: 14px;
	display: flex;
	align-items: center;
	gap: 10px;
}
.who-avatar {
	width: 36px;
	height: 36px;
	border-radius: 50%;
	overflow: hidden;
	display: flex;
	align-items: center;
	justify-content: center;
	flex-shrink: 0;
}
.who-img {
	width: 100%;
	height: 100%;
}
.who-letter {
	color: #fff;
	font-size: 14px;
	font-weight: 700;
}
.who-meta {
	flex: 1;
	min-width: 0;
}
.who {
	display: block;
	font-size: 13px;
	color: #0f1a3d;
	font-weight: 600;
}
.who-tip {
	display: block;
	margin-top: 2px;
	font-size: 11px;
	color: #bbbbbb;
}
.arrow {
	color: #ccc;
	font-size: 20px;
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
.tool-row {
	margin-top: 14px;
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}
.tool-btn {
	margin: 0;
	height: 36px;
	line-height: 36px;
	padding: 0 14px;
	border-radius: 12px;
	font-size: 13px;
	font-weight: 700;
	background: #f0ede8;
	color: #0f1a3d;
}
.tool-btn.share {
	background: #1244cc;
	color: #fff;
}
.tool-btn.primary {
	background: #e8332a;
	color: #fff;
}
.tool-btn.danger-outline {
	background: #fff;
	color: #e8332a;
	border: 1px solid #f3c7c4;
}
.tool-btn::after {
	border: none;
}
.private-tip {
	display: block;
	margin-top: 8px;
	font-size: 12px;
	color: #e8332a;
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
.quiet {
	display: block;
	text-align: center;
	padding: 24px 0;
	color: #bbbbbb;
	font-size: 14px;
}
.comment-row.cardish {
	display: flex;
	margin-bottom: 8px;
	padding: 12px 16px;
	background: #fff;
	border-radius: 16px;
	border: 1px solid rgba(0, 0, 0, 0.05);
	box-sizing: border-box;
}
.c-avatar {
	width: 28px;
	height: 28px;
	border-radius: 50%;
	overflow: hidden;
	background: #1244cc;
	color: #fff;
	font-weight: 700;
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 12px;
	flex-shrink: 0;
}
.c-img {
	width: 100%;
	height: 100%;
}
.c-letter {
	color: #fff;
	font-size: 12px;
	font-weight: 700;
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
/* 原生 canvas 不吃 opacity；挂载时丢到屏外左侧，导出后 v-if 卸掉 */
.share-canvas {
	position: fixed;
	left: -750px;
	top: 0;
	width: 500px;
	height: 400px;
	pointer-events: none;
}
</style>
