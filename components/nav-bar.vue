<template>
	<!-- 自定义导航：避开右上角胶囊 -->
	<view class="nav-wrap" :style="{ paddingTop: headerPaddingTop + 'px' }">
		<view
			class="nav"
			:style="{ height: navBarHeight + 'px', paddingRight: headerPaddingRight + 'px' }"
		>
			<view class="side" @tap="onBack">
				<text v-if="showBack" class="back">‹</text>
			</view>
			<text class="title">{{ title }}</text>
			<view class="side right" @tap="onAction">
				<text v-if="actionText" class="action">{{ actionText }}</text>
			</view>
		</view>
	</view>
</template>

<script>
import { getCapsuleSafeArea } from '@/utils/safe-area.js'
import { goFallback } from '@/utils/nav.js'

export default {
	props: {
		/** 标题 */
		title: { type: String, default: '' },
		/** 是否显示返回 */
		showBack: { type: Boolean, default: true },
		/** 右侧文字按钮，空则不显示 */
		actionText: { type: String, default: '' },
		/** 无法返回时去往的页面 */
		fallback: { type: String, default: '/pages/home/home' }
	},
	data() {
		return {
			/** 状态栏之下的顶距 */
			headerPaddingTop: 20,
			/** 导航内容高度 */
			navBarHeight: 44,
			/** 避开胶囊的右距 */
			headerPaddingRight: 16
		}
	},
	created() {
		this.applySafeArea()
	},
	methods: {
		/** 读取胶囊安全区 */
		applySafeArea() {
			const safe = getCapsuleSafeArea()
			this.headerPaddingTop = safe.headerPaddingTop
			this.navBarHeight = safe.navBarHeight
			this.headerPaddingRight = safe.headerPaddingRight
		},
		/** 返回上一页 */
		onBack() {
			if (!this.showBack) return
			uni.navigateBack({
				fail: () => goFallback(this.fallback)
			})
		},
		/** 点击右侧动作 */
		onAction() {
			if (!this.actionText) return
			this.$emit('action')
		}
	}
}
</script>

<style scoped>
.nav-wrap {
	background: #f9f8f2;
}
.nav {
	display: flex;
	align-items: center;
	padding-left: 8px;
	box-sizing: border-box;
}
.side {
	width: 72px;
	height: 100%;
	display: flex;
	align-items: center;
}
.right {
	justify-content: flex-end;
}
.back {
	font-size: 32px;
	line-height: 1;
	color: #0f1a3d;
	padding: 0 8px;
}
.title {
	flex: 1;
	text-align: center;
	font-size: 17px;
	font-weight: 700;
	color: #0f1a3d;
}
.action {
	font-size: 14px;
	font-weight: 600;
	color: #1244cc;
	padding-right: 4px;
}
</style>
