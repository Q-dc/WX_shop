<template>
	<!-- 底部导航：对齐 Figma BottomBar -->
	<view class="tabbar">
		<view
			v-for="item in tabs"
			:key="item.path"
			class="tab-item"
			:class="{ active: current === item.path }"
			@tap="go(item.path)"
		>
			<text class="tab-icon" :class="{ active: current === item.path }">{{ item.icon }}</text>
			<text class="tab-label" :class="{ active: current === item.path }">{{ item.label }}</text>
		</view>
	</view>
</template>

<script>
export default {
	props: {
		/** 当前页路径 */
		current: { type: String, default: '/pages/home/home' }
	},
	data() {
		return {
			/** 三个主 Tab（图标对齐 Figma） */
			tabs: [
				{ path: '/pages/home/home', label: '吃席', icon: '🍽' },
				{ path: '/pages/menu/menu', label: '菜单', icon: '📖' },
				{ path: '/pages/profile/profile', label: '我的', icon: '👤' }
			]
		}
	},
	methods: {
		/** 切换 Tab */
		go(path) {
			if (path === this.current) return
			uni.reLaunch({ url: path })
		}
	}
}
</script>

<style scoped>
.tabbar {
	position: fixed;
	left: 0;
	right: 0;
	bottom: 0;
	z-index: 50;
	height: 60px;
	display: flex;
	align-items: stretch;
	background: #ffffff;
	border-top: 1px solid #e8e6e0;
	padding-bottom: env(safe-area-inset-bottom);
	box-sizing: content-box;
}
.tab-item {
	flex: 1;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 2px;
}
.tab-icon {
	font-size: 20px;
	line-height: 1;
	opacity: 0.35;
	transform: scale(1);
}
.tab-icon.active {
	opacity: 1;
	transform: scale(1.1);
}
.tab-label {
	font-size: 10px;
	font-weight: 500;
	color: #999999;
	line-height: 1;
}
.tab-label.active {
	color: #1244cc;
}
</style>
