<template>
	<!-- 发起吃席第一步：对齐 Figma CreatePlan1 -->
	<view class="page" v-if="allowed">
		<nav-bar title="发起吃席计划" />

		<view class="body">
			<view class="steps">
				<view class="step">
					<view class="num on">1</view>
					<text class="step-txt on">填写信息</text>
				</view>
				<view class="step-line" />
				<view class="step">
					<view class="num">2</view>
					<text class="step-txt">选择菜品</text>
				</view>
			</view>

			<view class="sec">
				<view class="label-row">
					<text class="label">计划名称</text>
					<text class="req">*</text>
				</view>
				<!-- 固定高度，避免微信小程序 placeholder 被压扁 -->
				<input
					class="field"
					:value="title"
					placeholder="如：周末烧烤大趴、妈妈生日宴…"
					placeholder-class="ph"
					maxlength="30"
					@input="onTitle"
				/>
				<text v-if="errTitle" class="err">⚠ {{ errTitle }}</text>
			</view>

			<view class="sec">
				<view class="label-row">
					<text class="label">吃席时间</text>
					<text class="req">*</text>
				</view>
				<view class="time-row">
					<picker class="picker" mode="date" :value="date" @change="onDate">
						<view class="field picker-field">{{ date || '选择日期' }}</view>
					</picker>
					<picker class="picker" mode="time" :value="time" @change="onTime">
						<view class="field picker-field">{{ time || '选择时间' }}</view>
					</picker>
				</view>
				<text v-if="errTime" class="err">⚠ {{ errTime }}</text>
			</view>

			<view class="sec">
				<text class="label">吃席地点</text>
				<view class="addr-row">
					<input
						class="field addr-input"
						:value="address"
						placeholder="输入地点（选填）"
						placeholder-class="ph"
						maxlength="80"
						@input="onAddress"
					/>
					<view class="paste" @tap="onPaste">
						<text class="paste-txt">粘贴</text>
					</view>
				</view>
			</view>
		</view>

		<view class="footer">
			<button class="next" @tap="onNext">下一步：选菜 →</button>
		</view>
	</view>
</template>

<script>
import NavBar from '@/components/nav-bar.vue'
import { requireLogin } from '@/api/auth.js'
import { readPlanDraft, savePlanDraft } from '@/api/plan.js'
import { todayString, toISODateTime, splitDateTime } from '@/utils/format.js'
import { ensureLoginActionsVisible } from '@/api/settings.js'

export default {
	components: { NavBar },
	data() {
		return {
			/** 席面名称 */
			title: '',
			/** 地点 */
			address: '',
			/** 日期 YYYY-MM-DD */
			date: '',
			/** 时间 HH:mm */
			time: '18:30',
			/** 名称校验错误 */
			errTitle: '',
			/** 时间校验错误 */
			errTime: '',
			/** 是否允许展示本页（跟开关） */
			allowed: false
		}
	},
	async onShow() {
		// 审核关闭 UGC：直接挡发起吃席页
		if (!(await ensureLoginActionsVisible())) return
		this.allowed = true
		if (!requireLogin({ replace: true })) return
		this.restoreDraft()
	},
	methods: {
		/** 用本地草稿恢复表单 */
		restoreDraft() {
			const draft = readPlanDraft()
			const parts = draft && draft.dining_time ? splitDateTime(draft.dining_time) : null
			this.title = (draft && draft.title) || ''
			this.address = (draft && draft.address) || ''
			this.date = (parts && parts.date) || todayString()
			this.time = (parts && parts.time) || '18:30'
			this.errTitle = ''
			this.errTime = ''
		},
		/** 输入名称 */
		onTitle(e) {
			this.title = String((e.detail && e.detail.value) || '')
			if (this.title.trim()) this.errTitle = ''
		},
		/** 输入地点 */
		onAddress(e) {
			this.address = String((e.detail && e.detail.value) || '')
		},
		/** 选择日期 */
		onDate(e) {
			this.date = (e.detail && e.detail.value) || this.date
			if (this.date && this.time) this.errTime = ''
		},
		/** 选择时间 */
		onTime(e) {
			this.time = (e.detail && e.detail.value) || this.time
			if (this.date && this.time) this.errTime = ''
		},
		/** 一键粘贴地点 */
		onPaste() {
			uni.getClipboardData({
				success: (res) => {
					const text = String((res && res.data) || '').trim()
					if (!text) {
						uni.showToast({ title: '剪贴板没有可粘贴内容', icon: 'none' })
						return
					}
					this.address = text.slice(0, 80)
					uni.showToast({ title: '已粘贴', icon: 'none' })
				},
				fail: () => {
					uni.showToast({ title: '无法读取剪贴板', icon: 'none' })
				}
			})
		},
		/** 保存草稿并去选菜 */
		onNext() {
			if (!requireLogin()) return
			const title = String(this.title || '').trim()
			if (!title) {
				this.errTitle = '请输入计划名称'
				return
			}
			const diningTime = toISODateTime(this.date, this.time)
			if (!diningTime) {
				this.errTime = '请填写吃席时间'
				return
			}
			this.errTitle = ''
			this.errTime = ''
			savePlanDraft({
				title,
				address: String(this.address || '').trim(),
				dining_time: diningTime
			})
			uni.navigateTo({ url: '/pages/plan/select-dishes?mode=create' })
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
	box-sizing: border-box;
}
.body {
	flex: 1;
	padding: 16px 16px 0;
	box-sizing: border-box;
}
.steps {
	display: flex;
	align-items: center;
	gap: 8px;
	margin-bottom: 20px;
}
.step {
	display: flex;
	align-items: center;
	gap: 6px;
	flex-shrink: 0;
}
.num {
	width: 24px;
	height: 24px;
	border-radius: 50%;
	background: #e0ddd8;
	color: #999999;
	font-size: 12px;
	font-weight: 700;
	display: flex;
	align-items: center;
	justify-content: center;
	line-height: 24px;
	text-align: center;
}
.num.on {
	background: #1244cc;
	color: #ffffff;
}
.step-txt {
	font-size: 14px;
	font-weight: 500;
	color: #999999;
	line-height: 1.2;
}
.step-txt.on {
	font-weight: 700;
	color: #1244cc;
}
.step-line {
	flex: 1;
	height: 1px;
	background: #e0ddd8;
}
.sec {
	margin-bottom: 16px;
}
.label-row {
	display: flex;
	align-items: center;
	margin-bottom: 6px;
}
.label {
	display: block;
	font-size: 14px;
	font-weight: 700;
	color: #0f1a3d;
	line-height: 1.4;
	margin-bottom: 6px;
}
.label-row .label {
	margin-bottom: 0;
}
.req {
	margin-left: 4px;
	color: #e8332a;
	font-size: 14px;
	font-weight: 700;
	line-height: 1.4;
}
/* 固定高度 + 水平 padding，杜绝 placeholder 压扁 */
.field {
	width: 100%;
	height: 48px;
	min-height: 48px;
	line-height: 48px;
	padding: 0 16px;
	background: #ffffff;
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
.picker {
	flex: 1;
	min-width: 0;
}
.picker-field {
	color: #0f1a3d;
}
.time-row {
	display: flex;
	gap: 10px;
}
.addr-row {
	display: flex;
	align-items: center;
	gap: 8px;
}
.addr-input {
	flex: 1;
	min-width: 0;
	width: auto;
}
.paste {
	flex-shrink: 0;
	height: 48px;
	padding: 0 14px;
	background: #ffffff;
	border-radius: 12px;
	border: 1px solid rgba(0, 0, 0, 0.08);
	display: flex;
	align-items: center;
	justify-content: center;
	box-sizing: border-box;
}
.paste-txt {
	font-size: 12px;
	font-weight: 500;
	color: #1244cc;
	line-height: 1;
}
.err {
	display: block;
	margin-top: 8px;
	font-size: 13px;
	color: #e8332a;
	line-height: 1.4;
}
.footer {
	padding: 16px;
	padding-bottom: calc(16px + env(safe-area-inset-bottom));
	border-top: 1px solid rgba(0, 0, 0, 0.05);
	background: #f9f8f2;
}
.next {
	margin: 0;
	height: 52px;
	line-height: 52px;
	border-radius: 16px;
	background: #1244cc;
	color: #ffffff;
	font-size: 16px;
	font-weight: 700;
	box-shadow: 0 2px 8px rgba(18, 68, 204, 0.18);
}
.next::after {
	border: none;
}
</style>
