<template>
	<!-- 他人主页：公开资料 + 公开菜品 -->
	<view class="page">
		<nav-bar :title="navTitle" />

		<view v-if="profile" class="user-card">
			<image
				v-if="profile.avatar_url && !avatarBroken"
				class="avatar"
				:src="profile.avatar_url"
				mode="aspectFill"
				@error="avatarBroken = true"
			/>
			<view v-else class="avatar placeholder">{{ letter }}</view>
			<text class="nickname">{{ profile.nickname || '微信用户' }}</text>
			<text v-if="profile.public_id" class="pid" @tap="onCopyId">ID {{ profile.public_id }} · 点击复制</text>
			<text class="hint">共 {{ dishes.length }} 道公开菜</text>
		</view>

		<view class="sec-title">上传的菜</view>
		<view class="grid" v-if="dishes.length">
			<view class="cell" v-for="item in dishes" :key="item.id">
				<dish-card :dish="item" @open="goDetail(item)" />
			</view>
		</view>
		<empty-state
			v-else-if="!loading && profile"
			icon="🥢"
			title="还没有公开的菜"
			desc="对方把菜设为仅自己可见，或尚未上传"
		/>
		<empty-state v-else-if="!loading && missing" title="用户不存在" />
	</view>
</template>

<script>
import NavBar from '@/components/nav-bar.vue'
import DishCard from '@/components/dish-card.vue'
import EmptyState from '@/components/empty-state.vue'
import { getAuthUserId } from '@/api/auth.js'
import { fetchPublicProfile, fetchUserPublicDishes } from '@/api/dish.js'
import { withLoading } from '@/utils/loading.js'

export default {
	components: { NavBar, DishCard, EmptyState },
	data() {
		return {
			/** 用户 auth uid */
			userId: '',
			/** 公开资料 */
			profile: null,
			/** 公开菜 */
			dishes: [],
			/** 加载中 */
			loading: false,
			/** 找不到 */
			missing: false,
			/** 头像失败 */
			avatarBroken: false
		}
	},
	computed: {
		/** 导航标题 */
		navTitle() {
			if (!this.profile) return '用户主页'
			return this.profile.nickname || '用户主页'
		},
		/** 头像字 */
		letter() {
			return String((this.profile && this.profile.nickname) || '友').trim().slice(0, 1) || '友'
		}
	},
	onLoad(query) {
		this.userId = (query && query.id) || ''
		// 点自己头像则进「我的」
		if (this.userId && this.userId === getAuthUserId()) {
			uni.redirectTo({
				url: '/pages/profile/profile',
				fail: () => uni.reLaunch({ url: '/pages/profile/profile' })
			})
			return
		}
		this.load()
	},
	methods: {
		/** 拉资料与公开菜 */
		async load() {
			if (!this.userId) {
				this.missing = true
				return
			}
			this.loading = true
			try {
				await withLoading(async () => {
					const profile = await fetchPublicProfile(this.userId)
					if (!profile) {
						this.missing = true
						this.profile = null
						return
					}
					this.missing = false
					this.profile = profile
					this.dishes = await fetchUserPublicDishes(this.userId)
				})
			} catch (e) {
				uni.showToast({ title: e.message || '加载失败', icon: 'none' })
			} finally {
				this.loading = false
			}
		},
		/** 复制公开编号 */
		onCopyId() {
			const id = this.profile && this.profile.public_id
			if (!id) return
			uni.setClipboardData({ data: String(id) })
		},
		/** 打开菜品详情（可评论 / 套模板） */
		goDetail(item) {
			uni.navigateTo({ url: '/pages/dish/detail?id=' + item.id })
		}
	}
}
</script>

<style scoped>
.page {
	min-height: 100vh;
	background: #f9f8f2;
	padding-bottom: 32px;
	box-sizing: border-box;
}
.user-card {
	margin: 12px 16px 0;
	padding: 24px 16px;
	background: #fff;
	border-radius: 18px;
	display: flex;
	flex-direction: column;
	align-items: center;
}
.avatar {
	width: 72px;
	height: 72px;
	border-radius: 50%;
	background: #ede9e3;
}
.placeholder {
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 28px;
	font-weight: 800;
	color: #fff;
	background: #1244cc;
}
.nickname {
	margin-top: 12px;
	font-size: 20px;
	font-weight: 900;
	color: #0f1a3d;
}
.pid {
	margin-top: 6px;
	font-size: 12px;
	color: #888;
}
.hint {
	margin-top: 8px;
	font-size: 12px;
	color: #bbbbbb;
}
.sec-title {
	padding: 18px 16px 8px;
	font-size: 16px;
	font-weight: 800;
	color: #0f1a3d;
}
.grid {
	display: flex;
	flex-wrap: wrap;
	padding: 0 10px 24px;
	box-sizing: border-box;
}
.cell {
	width: 50%;
	padding: 6px;
	box-sizing: border-box;
}
</style>
