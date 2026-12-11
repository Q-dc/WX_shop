<template>
	<!-- 吃席卡片：对齐 Figma PlanCard（圆图并排、无地址行） -->
	<view class="card">
		<view class="body">
			<view class="top">
				<text class="title">{{ plan.title || '未命名吃席' }}</text>
				<text class="badge">即将开始</text>
			</view>

			<view class="time-row">
				<text class="clock">◷</text>
				<text class="time">{{ timeText }}</text>
			</view>

			<view class="dishes">
				<template v-if="previews.length">
					<view class="thumbs">
						<image
							v-for="(img, idx) in previews"
							:key="idx"
							class="thumb"
							:src="img"
							mode="aspectFill"
						/>
						<view v-if="extraCount > 0" class="thumb more">
							<text class="more-txt">+{{ extraCount }}</text>
						</view>
					</view>
					<text class="dish-count">已选 {{ dishCount }} 道菜</text>
				</template>
				<text v-else class="empty-dish">暂未选菜</text>
			</view>

			<button class="view-btn" @tap.stop="$emit('open')">
				<text class="view-txt">查看吃席计划</text>
				<text class="view-arrow">→</text>
			</button>
		</view>
	</view>
</template>

<script>
import { formatDiningTime, DISH_DEFAULT, dishCover } from '@/utils/format.js'

/** 卡片最多展示的圆图数（对齐 Figma DishRow max=5） */
const MAX_THUMBS = 5

export default {
	props: {
		/** 吃席记录，可带 preview_items */
		plan: { type: Object, default: () => ({}) }
	},
	computed: {
		/** 开席时间文案 */
		timeText() {
			return formatDiningTime(this.plan && this.plan.dining_time)
		},
		/** 菜品数量 */
		dishCount() {
			const n = Number(this.plan && this.plan.dish_count)
			if (!Number.isNaN(n) && n > 0) return n
			const items = (this.plan && this.plan.preview_items) || []
			return items.length
		},
		/** 圆图列表 */
		previews() {
			const items = (this.plan && this.plan.preview_items) || []
			return items.slice(0, MAX_THUMBS).map((item) => {
				if (item.dishes) return dishCover(item.dishes)
				if (item.dish_image_snapshot) return item.dish_image_snapshot
				return DISH_DEFAULT
			})
		},
		/** 超出圆图后的 +N */
		extraCount() {
			return Math.max(0, this.dishCount - MAX_THUMBS)
		}
	}
}
</script>

<style scoped>
.card {
	background: #fff;
	border-radius: 16px;
	box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
	border: 1px solid rgba(0, 0, 0, 0.05);
	margin: 0 16px 12px;
	overflow: hidden;
}
.body {
	padding: 16px;
}
.top {
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
	margin-bottom: 4px;
}
.title {
	flex: 1;
	font-size: 18px;
	font-weight: 700;
	color: #0f1a3d;
	line-height: 1.25;
	padding-right: 8px;
}
.badge {
	flex-shrink: 0;
	font-size: 12px;
	font-weight: 500;
	color: #e8332a;
	background: #ffedec;
	padding: 2px 8px;
	border-radius: 999px;
	line-height: 1.4;
}
.time-row {
	display: flex;
	align-items: center;
	gap: 4px;
	margin-bottom: 12px;
}
.clock {
	font-size: 11px;
	color: #888;
	line-height: 1;
}
.time {
	font-size: 12px;
	color: #888;
	line-height: 1.3;
}
.dishes {
	margin-bottom: 12px;
	display: flex;
	align-items: center;
	gap: 8px;
	min-height: 36px;
}
.thumbs {
	display: flex;
	align-items: center;
	gap: 4px;
}
.thumb {
	width: 36px;
	height: 36px;
	border-radius: 50%;
	background: #ede9e3;
	border: 2px solid #fff;
	box-sizing: border-box;
	box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
	flex-shrink: 0;
}
.more {
	display: flex;
	align-items: center;
	justify-content: center;
	background: #e5e3de;
}
.more-txt {
	font-size: 11px;
	font-weight: 700;
	color: #666;
}
.dish-count {
	font-size: 12px;
	color: #888;
}
.empty-dish {
	font-size: 12px;
	color: #bbbbbb;
	font-style: italic;
}
.view-btn {
	margin: 0;
	width: 100%;
	height: 42px;
	padding: 0;
	border-radius: 12px;
	background: #1244cc;
	display: flex;
	flex-direction: row;
	align-items: center;
	justify-content: center;
	gap: 6px;
	line-height: 1;
}
.view-btn::after {
	border: none;
}
.view-txt {
	color: #fff;
	font-size: 14px;
	font-weight: 700;
	line-height: 1;
}
.view-arrow {
	color: #fff;
	font-size: 14px;
	font-weight: 700;
	line-height: 1;
}
</style>
