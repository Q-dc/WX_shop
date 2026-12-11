<template>
	<!-- 我的 -->
	<view class="page">
		<view
			class="header"
			:style="{
				paddingTop: headerPaddingTop + 'px',
				paddingRight: headerPaddingRight + 'px'
			}"
		>
			<view class="nav" :style="{ minHeight: navBarHeight + 'px' }">
				<text class="title">我的</text>
			</view>
		</view>

		<view class="user-card" @tap="onUserTap">
			<image
				v-if="profile.avatar_url && !avatarBroken && !guestMode"
				class="avatar"
				:src="profile.avatar_url"
				mode="aspectFill"
				@error="onAvatarError"
			/>
			<view v-else class="avatar placeholder">{{ avatarLetter }}</view>
			<view class="user-meta">
				<text class="nickname">{{ guestMode ? '点击登录' : (profile.nickname || '微信用户') }}</text>
				<text class="sub">{{ guestHint }}</text>
			</view>
			<text class="arrow">›</text>
		</view>

		<view class="card" v-if="!guestMode">
			<view class="row" @tap="go('/pages/profile/my-plans')">
				<text class="row-label">我的吃席</text>
				<text class="arrow">›</text>
			</view>
			<!-- 收藏/上传属社交与 UGC，开关关时隐藏入口 -->
			<template v-if="canMutate">
				<view class="line"></view>
				<view class="row" @tap="go('/pages/profile/my-favorites')">
					<text class="row-label">我的收藏</text>
					<text class="arrow">›</text>
				</view>
				<view class="line"></view>
				<view class="row" @tap="go('/pages/profile/my-uploads')">
					<text class="row-label">我上传的菜</text>
					<text class="arrow">›</text>
				</view>
			</template>
			<view class="line"></view>
			<view class="row" @tap="go('/pages/profile/edit')">
				<text class="row-label">编辑资料</text>
				<text class="arrow">›</text>
			</view>
		</view>

		<view class="card">
			<view class="row" @tap="onAccount">
				<text class="row-label">{{ guestMode ? '去登录' : '退出登录' }}</text>
			</view>
		</view>

		<text class="foot">吃席啦 · SUNDAY TABLE</text>
		<tab-bar current="/pages/profile/profile" />
	</view>
</template>

<script>
import TabBar from '@/components/tab-bar.vue'
import {
	isLoggedIn,
	isGuest,
	ensureAuthReady,
	getLocalProfile,
	isLocalProfileFresh,
	refreshLocalProfile,
	logout
} from '@/api/auth.js'
import { getCapsuleSafeArea } from '@/utils/safe-area.js'
import { peekLoginActionsVisible } from '@/api/settings.js'
export default {
	components: { TabBar },
	data() {
		return {
			/** 顶距 */
			headerPaddingTop: 20,
			/** 右距 */
			headerPaddingRight: 16,
			/** 导航高度 */
			navBarHeight: 44,
			/** 是否访客 */
			guestMode: true,
			/** 本地资料 */
			profile: {},
			/** 头像是否加载失败 */
			avatarBroken: false,
			/** 是否开放 UGC/社交入口 */
			canMutate: peekLoginActionsVisible()
		}
	},
	computed: {
		/** 头像占位字 */
		avatarLetter() {
			if (this.guestMode) return '席'
			const name = String(this.profile.nickname || '友').trim()
			return name.slice(0, 1) || '友'
		},
		/** 公开编号 */
		subLine() {
			return this.profile.public_id ? `编号 ${this.profile.public_id}` : '已登录'
		},
		/** 访客/登录副文案（关闭社交时不提评论收藏） */
		guestHint() {
			if (!this.guestMode) return this.subLine
			return this.canMutate ? '登录后可发起吃席、收藏和评论' : '登录后可同步个人资料'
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
		this.navBarHeight = safe.navBarHeight
		this.canMutate = peekLoginActionsVisible()
		this.guestMode = !isLoggedIn()
		this.avatarBroken = false
		if (this.guestMode) {
			this.profile = {}
			return
		}
		// 先本地上屏，避免每次进「我的」都打 profiles 接口
		this.profile = getLocalProfile() || {}
		ensureAuthReady().catch(() => {})
		if (isLocalProfileFresh()) return
		try {
			const next = await refreshLocalProfile()
			if (next) this.profile = next
		} catch (e) {}
	},
	methods: {
		/** 头像加载失败 */
		onAvatarError() {
			this.avatarBroken = true
		},
		/** 点头像：访客去登录，已登录去编辑 */
		onUserTap() {
			if (this.guestMode) {
				uni.navigateTo({ url: '/pages/login/login' })
				return
			}
			uni.navigateTo({ url: '/pages/profile/edit' })
		},
		/** 打开子页面 */
		go(url) {
			uni.navigateTo({ url })
		},
		/** 退出或去登录 */
		onAccount() {
			if (this.guestMode) {
				uni.navigateTo({ url: '/pages/login/login' })
				return
			}
			uni.showModal({
				title: '退出登录',
				content: '退出后需要重新微信登录',
				confirmColor: '#E8332A',
				success: async (res) => {
					if (!res.confirm) return
					await logout()
					uni.reLaunch({ url: '/pages/login/login' })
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
	padding-bottom: calc(88px + env(safe-area-inset-bottom));
	box-sizing: border-box;
}
.header {
	padding-left: 20px;
	box-sizing: border-box;
}
.nav {
	display: flex;
	align-items: center;
}
.title {
	font-size: 28px;
	font-weight: 800;
	color: #0f1a3d;
}
.user-card,
.card {
	margin: 16px 20px 0;
	background: #fff;
	border-radius: 18px;
	box-shadow: 0 8px 24px rgba(15, 26, 61, 0.05);
}
.user-card {
	display: flex;
	align-items: center;
	padding: 16px;
}
.avatar {
	width: 56px;
	height: 56px;
	border-radius: 50%;
	background: #efece3;
}
.placeholder {
	display: flex;
	align-items: center;
	justify-content: center;
	color: #1244cc;
	font-size: 22px;
	font-weight: 800;
}
.user-meta {
	flex: 1;
	margin-left: 12px;
	display: flex;
	flex-direction: column;
}
.nickname {
	font-size: 18px;
	font-weight: 700;
	color: #0f1a3d;
}
.sub {
	margin-top: 4px;
	font-size: 12px;
	color: #8b93a7;
}
.arrow {
	color: #8b93a7;
	font-size: 22px;
}
.card {
	padding: 0 16px;
}
.row {
	height: 52px;
	display: flex;
	align-items: center;
	justify-content: space-between;
}
.row-label {
	font-size: 15px;
	color: #0f1a3d;
	font-weight: 600;
}
.line {
	height: 1px;
	background: #f0eee6;
}
.foot {
	display: block;
	text-align: center;
	margin-top: 28px;
	font-size: 12px;
	letter-spacing: 1px;
	color: #8b93a7;
}
</style>
