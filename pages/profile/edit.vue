<template>
	<!-- 编辑资料：头像、昵称、编号 -->
	<view class="page">
		<nav-bar title="编辑资料" fallback="/pages/profile/profile" />

		<view class="card">
			<button class="avatar-btn" open-type="chooseAvatar" @chooseavatar="onChooseAvatar">
				<image v-if="avatarDisplay && !avatarBroken" class="avatar" :src="avatarDisplay" mode="aspectFill" @error="onAvatarError" />
				<view v-else class="avatar placeholder">{{ avatarLetter }}</view>
			</button>
			<text class="hint" @tap="onPickAlbum">点击头像或从相册选择</text>
		</view>

		<view class="sec">
			<text class="label">昵称</text>
			<input
				class="field"
				type="nickname"
				:value="nickname"
				placeholder="怎么称呼你"
				placeholder-class="ph"
				maxlength="20"
				@input="onNick"
			/>
		</view>

		<view class="sec">
			<text class="label">编号</text>
			<view class="field readonly">{{ publicId || '登录后自动生成' }}</view>
		</view>

		<view class="footer">
			<button class="save" :loading="saving" :disabled="saving || !canSave" @tap="onSave">保存</button>
		</view>
	</view>
</template>

<script>
import NavBar from '@/components/nav-bar.vue'
import {
	isLoggedIn,
	restoreSession,
	getLocalProfile,
	updateUserProfile,
	refreshLocalProfile,
	requireLogin
} from '@/api/auth.js'
import { markDirty, HOME_CACHE_KEY, MENU_CACHE_KEY } from '@/utils/cache.js'

export default {
	components: { NavBar },
	data() {
		return {
			/** 昵称 */
			nickname: '',
			/** 已保存的头像地址 */
			avatarUrl: '',
			/** 刚选择的本地头像 */
			localAvatar: '',
			/** 公开编号 */
			publicId: '',
			/** 进入页面时的昵称 */
			originNickname: '',
			/** 保存中 */
			saving: false,
			/** 头像加载失败 */
			avatarBroken: false
		}
	},
	computed: {
		/** 是否有改动 */
		canSave() {
			const name = String(this.nickname || '').trim()
			if (!name) return false
			return name !== String(this.originNickname || '').trim() || !!this.localAvatar
		},
		/** 头像展示地址 */
		avatarDisplay() {
			return String(this.localAvatar || this.avatarUrl || '').trim()
		},
		/** 占位首字 */
		avatarLetter() {
			return String(this.nickname || '席').trim().slice(0, 1) || '席'
		}
	},
	onLoad() {
		this.init()
	},
	methods: {
		/** 读取资料：优先本地缓存，缺关键字段时再回源 */
		async init() {
			if (!isLoggedIn()) {
				requireLogin({ replace: true })
				return
			}
			restoreSession().catch(() => {})
			let profile = getLocalProfile() || {}
			this.applyProfile(profile)
			if (profile.public_id && (profile.nickname || profile.avatar_url)) return
			try {
				profile = (await refreshLocalProfile()) || profile
				this.applyProfile(profile)
			} catch (e) {}
		},
		/** 把资料填进表单 */
		applyProfile(profile = {}) {
			this.nickname = profile.nickname || ''
			this.avatarUrl = profile.avatar_url || ''
			this.publicId = profile.public_id || ''
			this.originNickname = this.nickname
			this.localAvatar = ''
		},
		/** 微信头像选择 */
		onChooseAvatar(e) {
			const url = (e.detail && e.detail.avatarUrl) || ''
			if (!url) return
			this.avatarBroken = false
			this.localAvatar = url
		},
		/** 从相册选图 */
		onPickAlbum() {
			uni.chooseImage({
				count: 1,
				sizeType: ['compressed'],
				sourceType: ['album', 'camera'],
				success: (res) => {
					const path = res.tempFilePaths && res.tempFilePaths[0]
					if (!path) return
					this.avatarBroken = false
					this.localAvatar = path
				}
			})
		},
		/** 头像加载失败 */
		onAvatarError() {
			this.avatarBroken = true
		},
		/** 输入昵称 */
		onNick(e) {
			this.nickname = String((e.detail && e.detail.value) || '')
		},
		/** 保存到 update-profile */
		async onSave() {
			if (this.saving || !this.canSave) return
			const name = String(this.nickname || '').trim()
			if (!name) {
				uni.showToast({ title: '请填写昵称', icon: 'none' })
				return
			}
			this.saving = true
			uni.showLoading({ title: '保存中', mask: true })
			try {
				const next = await updateUserProfile({
					nickname: name,
					localAvatar: this.localAvatar || ''
				})
				this.nickname = next.nickname || name
				this.avatarUrl = next.avatar_url || this.avatarUrl
				this.publicId = next.public_id || this.publicId
				this.originNickname = this.nickname
				this.localAvatar = ''
				// 清列表缓存，避免首页/菜单仍显示旧昵称头像
				markDirty(HOME_CACHE_KEY)
				markDirty(MENU_CACHE_KEY)
				uni.showToast({ title: '已保存', icon: 'success' })
				setTimeout(() => {
					uni.navigateBack({
						fail: () => uni.reLaunch({ url: '/pages/profile/profile' })
					})
				}, 400)
			} catch (e) {
				uni.showToast({ title: e.message || '保存失败', icon: 'none', duration: 3000 })
			} finally {
				uni.hideLoading()
				this.saving = false
			}
		}
	}
}
</script>

<style scoped>
.page {
	min-height: 100vh;
	background: #f9f8f2;
	padding-bottom: 40px;
	box-sizing: border-box;
}
.card {
	margin: 12px 20px 0;
	background: #fff;
	border-radius: 18px;
	padding: 24px 16px;
	display: flex;
	flex-direction: column;
	align-items: center;
}
.avatar-btn {
	width: 88px;
	height: 88px;
	padding: 0;
	margin: 0;
	border-radius: 50%;
	background: transparent;
	line-height: 1;
}
.avatar-btn::after {
	border: none;
}
.avatar {
	width: 88px;
	height: 88px;
	border-radius: 50%;
	background: #efece3;
}
.placeholder {
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 32px;
	font-weight: 800;
	color: #1244cc;
}
.hint {
	margin-top: 10px;
	font-size: 12px;
	color: #8b93a7;
}
.sec {
	margin: 16px 20px 0;
}
.label {
	display: block;
	font-size: 14px;
	font-weight: 700;
	color: #0f1a3d;
	margin-bottom: 8px;
}
.field {
	width: 100%;
	height: 48px;
	min-height: 48px;
	line-height: 48px;
	padding: 0 16px;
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
	line-height: 48px;
}
.readonly {
	color: #5c6785;
}
.footer {
	padding: 28px 20px 0;
}
.save {
	height: 52px;
	line-height: 52px;
	border-radius: 16px;
	background: #1244cc;
	color: #fff;
	font-size: 16px;
	font-weight: 700;
}
.save[disabled] {
	opacity: 0.45;
}
.save::after {
	border: none;
}
</style>
