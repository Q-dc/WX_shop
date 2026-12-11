<template>
	<!-- 空状态 -->
	<view class="empty">
		<text class="mark">{{ icon }}</text>
		<text class="title">{{ title }}</text>
		<text v-if="desc" class="desc">{{ desc }}</text>
		<button v-if="actionText" class="btn" @tap="$emit('action')">{{ actionText }}</button>
	</view>
</template>

<script>
export default {
	props: {
		/** 顶部符号 */
		icon: { type: String, default: '🍽' },
		/** 主文案 */
		title: { type: String, default: '这里还空着' },
		/** 补充说明 */
		desc: { type: String, default: '' },
		/** 按钮文案，空则不显示 */
		actionText: { type: String, default: '' }
	}
}
</script>

<style scoped>
.empty {
	padding: 48px 24px;
	display: flex;
	flex-direction: column;
	align-items: center;
}
.mark {
	font-size: 36px;
	margin-bottom: 12px;
}
.title {
	font-size: 16px;
	font-weight: 700;
	color: #0f1a3d;
}
.desc {
	margin-top: 6px;
	font-size: 13px;
	color: #8b93a7;
	text-align: center;
	line-height: 1.5;
}
.btn {
	margin-top: 18px;
	height: 44px;
	line-height: 44px;
	padding: 0 24px;
	border-radius: 16px;
	background: #1244cc;
	color: #fff;
	font-size: 14px;
	font-weight: 700;
}
.btn::after {
	border: none;
}
</style>
