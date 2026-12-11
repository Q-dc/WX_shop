<template>
	<!-- 微信 openid 一键登录；底部说明/按钮由 app_settings 控制显隐 -->
	<view class="page">
		<view class="hero">
			<text class="brand">吃席啦</text>
			<text class="en">SUNDAY TABLE</text>
			<text class="title">今晚吃点热闹的</text>
			<text v-if="showLogin" class="desc">{{ descText }}</text>
		</view>

		<!-- login_actions_visible=false：只留「去看看」；true：完整登录区 -->
		<view class="actions">
			<button
				v-if="showLogin"
				class="btn btn-primary"
				:loading="loading"
				:disabled="loading"
				@tap="onLogin"
			>
				微信一键登录
			</button>
			<button class="btn btn-ghost" :disabled="loading" @tap="onSkip">
				{{ showLogin ? '暂不登录' : '去看看' }}
			</button>
		</view>
	</view>
</template>

<script>
import {
	loginWithWechat,
	isLoggedIn,
	restoreSession,
	enterAsGuest,
	consumePendingRedirect
} from '@/api/auth.js'
import { fetchLoginActionsVisible } from '@/api/settings.js'

export default {
	data() {
		return {
			/** 登录请求中 */
			loading: false,
			/** 是否来自吃席详情（分享/加入） */
			fromPlan: false,
			/** 是否显示微信登录+说明（默认 false） */
			showLogin: false
		}
	},
	computed: {
		/** 说明文案 */
		descText() {
			if (this.fromPlan) return '登录后可查看并选择是否加入这场吃席'
			return '微信登录后即可发起吃席、上传菜品'
		}
	},
	onLoad() {
		try {
			const pending = uni.getStorageSync('shop_pending_redirect')
			this.fromPlan = !!(pending && String(pending).indexOf('plan/detail') !== -1)
		} catch (e) {}
	},
	async onShow() {
		if (isLoggedIn()) {
			await restoreSession()
			if (isLoggedIn()) {
				this.goAfterAuth()
				return
			}
		}
		try {
			this.showLogin = await fetchLoginActionsVisible()
		} catch (e) {
			this.showLogin = false
		}
	},
	methods: {
		/** 登录成功后回跳分享页，否则进首页 */
		goAfterAuth() {
			const redirect = consumePendingRedirect()
			if (redirect) {
				uni.reLaunch({ url: redirect })
				return
			}
			uni.reLaunch({ url: '/pages/home/home' })
		},
		/** 暂不登录：访客进首页 */
		onSkip() {
			consumePendingRedirect()
			enterAsGuest()
			uni.reLaunch({ url: '/pages/home/home' })
		},
		/** uni.login → 后端用 code 换 openid 并签发会话 */
		async onLogin() {
			if (this.loading) return
			this.loading = true
			try {
				await loginWithWechat()
				uni.showToast({ title: '登录成功', icon: 'success' })
				setTimeout(() => {
					this.goAfterAuth()
				}, 400)
			} catch (err) {
				console.error(err)
				uni.showToast({ title: err.message || '登录失败', icon: 'none', duration: 3000 })
			} finally {
				this.loading = false
			}
		}
	}
}
</script>

<style scoped>
.page {
	min-height: 100vh;
	background: #f9f8f2;
	display: flex;
	flex-direction: column;
	justify-content: space-between;
	padding: 120px 28px calc(48px + env(safe-area-inset-bottom));
	box-sizing: border-box;
}
.hero {
	display: flex;
	flex-direction: column;
}
.brand {
	font-size: 18px;
	font-weight: 700;
	color: #1244cc;
}
.en {
	margin-top: 8px;
	font-size: 12px;
	letter-spacing: 3px;
	color: #1244cc;
	font-weight: 600;
}
.title {
	margin-top: 28px;
	font-size: 40px;
	font-weight: 800;
	color: #0f1a3d;
	line-height: 1.15;
}
.desc {
	margin-top: 14px;
	font-size: 14px;
	color: #5c6785;
	line-height: 1.5;
}
.actions {
	width: 100%;
	display: flex;
	flex-direction: column;
	gap: 14px;
}
.btn {
	width: 100%;
	height: 50px;
	line-height: 50px;
	border-radius: 999px;
	font-size: 16px;
	font-weight: 700;
	padding: 0;
	margin: 0;
}
.btn::after {
	border: none;
}
.btn-primary {
	background: #1244cc;
	color: #fff;
}
.btn-primary[disabled] {
	opacity: 0.7;
}
.btn-ghost {
	background: #fff;
	color: #0f1a3d;
	border: 1px solid #e6e2d6;
}
</style>
