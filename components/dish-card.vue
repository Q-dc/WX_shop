<template>
	<!-- 菜品卡片：对齐 Figma 封面 + 点赞收藏 -->
	<view class="card" @tap="$emit('open')">
		<image class="cover" :src="cover" mode="aspectFill" @error="onError" />
		<view class="info">
			<text class="name">{{ dish.name || '未命名' }}</text>
			<text v-if="dish.description" class="desc">{{ dish.description }}</text>
			<view v-if="showSocial || showEdit" class="row">
				<!-- 点赞/收藏/评论：社交互动，开关关时隐藏 -->
				<view v-if="showSocial" class="actions">
					<view class="act" @tap.stop="$emit('like')">
						<text class="icon" :class="{ on: dish.liked }">♥</text>
						<text class="num">{{ dish.like_count || 0 }}</text>
					</view>
					<view class="act" @tap.stop="$emit('fav')">
						<text class="icon bookmark" :class="{ onFav: dish.favorited }">★</text>
						<text class="num">{{ dish.favorite_count || 0 }}</text>
					</view>
					<view class="act">
						<text class="icon soft">💬</text>
						<text class="num">{{ dish.comment_count || 0 }}</text>
					</view>
				</view>
				<text v-if="showEdit" class="edit" @tap.stop="$emit('edit')">修改</text>
			</view>
		</view>
	</view>
</template>

<script>
import { dishCover, DISH_DEFAULT } from '@/utils/format.js'

export default {
	props: {
		/** 菜品记录 */
		dish: { type: Object, default: () => ({}) },
		/** 是否显示修改入口 */
		showEdit: { type: Boolean, default: false },
		/** 是否显示点赞/收藏/评论（社交，跟 login_actions_visible） */
		showSocial: { type: Boolean, default: true }
	},
	data() {
		return {
			/** 图片加载失败时改用占位图 */
			broken: false
		}
	},
	computed: {
		/** 封面地址 */
		cover() {
			if (this.broken) return DISH_DEFAULT
			return dishCover(this.dish)
		}
	},
	watch: {
		/** 换了一道菜就重置失败标记 */
		dish() {
			this.broken = false
		}
	},
	methods: {
		/** 封面加载失败 */
		onError() {
			this.broken = true
		}
	}
}
</script>

<style scoped>
.card {
	background: #fff;
	border-radius: 16px;
	overflow: hidden;
	box-shadow: 0 2px 10px rgba(15, 26, 61, 0.05);
	border: 1px solid rgba(0, 0, 0, 0.05);
}
.cover {
	width: 100%;
	height: 144px;
	background: #ede9e3;
	display: block;
}
.info {
	padding: 12px;
}
.name {
	display: block;
	font-size: 14px;
	font-weight: 700;
	color: #0f1a3d;
	line-height: 1.3;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}
.desc {
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	overflow: hidden;
	margin-top: 4px;
	font-size: 12px;
	color: #888;
	line-height: 1.4;
}
.row {
	display: flex;
	justify-content: space-between;
	align-items: center;
	margin-top: 8px;
}
.actions {
	display: flex;
	align-items: center;
	gap: 12px;
}
.act {
	display: flex;
	align-items: center;
	gap: 4px;
}
.icon {
	font-size: 14px;
	color: #bbbbbb;
}
.icon.on {
	color: #e8332a;
}
.icon.onFav {
	color: #1244cc;
}
.icon.soft {
	font-size: 13px;
	opacity: 0.75;
}
.num {
	font-size: 12px;
	color: #888;
}
.edit {
	font-size: 12px;
	color: #1244cc;
	font-weight: 600;
}
</style>
