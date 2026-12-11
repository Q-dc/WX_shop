<template>
	<!-- 上传/修改菜品：严格对齐 Figma UploadDishScreen -->
	<view class="page">
		<nav-bar :title="dishId ? '修改菜品' : '上传新菜'" fallback="/pages/menu/menu" />

		<view class="body">
			<!-- 图片：未选时虚线占位，不展示默认菜图 -->
			<view class="photo" @tap="onPick">
				<image
					v-if="hasCustomImage"
					class="cover"
					:src="preview"
					mode="aspectFill"
				/>
				<view v-else class="photo-empty">
					<text class="cam">📷</text>
					<text class="photo-tip">点击上传菜品图片（选填）</text>
				</view>
			</view>
			<text v-if="hasCustomImage" class="clear" @tap="onClearImage">清除图片，改用默认图</text>

			<view class="sec">
				<view class="label-row">
					<text class="label">菜品名称</text>
					<text class="req">*</text>
				</view>
				<input
					class="field"
					:value="name"
					placeholder="如：红烧排骨、清蒸鲈鱼…"
					placeholder-class="ph"
					maxlength="20"
					@input="onName"
				/>
				<text v-if="errName" class="err">⚠ {{ errName }}</text>
			</view>

			<view class="sec">
				<text class="label">菜品描述</text>
				<textarea
					class="area"
					:value="description"
					placeholder="描述一下这道菜的口味和特点…"
					placeholder-class="ph-area"
					maxlength="200"
					@input="onDesc"
				/>
			</view>

			<view class="sec">
				<text class="label">教程参考</text>
				<view class="ref-row">
					<input
						class="field flex"
						:value="reference"
						placeholder="链接或说明（选填）"
						placeholder-class="ph"
						maxlength="200"
						@input="onRef"
					/>
					<view class="paste" @tap="onPasteRef">
						<text class="paste-txt">粘贴</text>
					</view>
				</view>
			</view>

			<!-- 有教程参考才显示参考软件（对齐 Figma） -->
			<view class="sec" v-if="hasReference">
				<text class="label">参考软件</text>
				<view class="chips">
					<view
						v-for="item in platforms"
						:key="item.value"
						class="chip"
						:class="{ on: platform === item.value }"
						@tap="onPickPlatform(item.value)"
					>
						<text class="chip-txt" :class="{ on: platform === item.value }">{{ item.label }}</text>
					</view>
				</view>
			</view>

			<view class="sec" v-if="hasReference && platform === 'other'">
				<text class="label">其他软件名称</text>
				<input
					class="field"
					:value="platformOther"
					placeholder="例如：公众号专栏"
					placeholder-class="ph"
					maxlength="20"
					@input="onOther"
				/>
			</view>

			<view class="sec">
				<view class="vis-row" @tap="isPublic = !isPublic">
					<view class="vis-copy">
						<text class="label no-mb">谁可以看</text>
						<text class="vis-desc">{{ isPublic ? '所有人可见（可被套用模板）' : '仅自己可见' }}</text>
					</view>
					<view class="switch" :class="{ on: isPublic }">
						<view class="knob" />
					</view>
				</view>
			</view>
		</view>

		<view class="footer">
			<button class="save" :loading="saving" :disabled="saving" @tap="onSave">
				{{ saving ? '保存中…' : dishId ? '保存修改' : '创建新菜' }}
			</button>
		</view>
	</view>
</template>

<script>
import NavBar from '@/components/nav-bar.vue'
import { requireLogin } from '@/api/auth.js'
import { fetchDish, createDish, updateDish, uploadDishImage } from '@/api/dish.js'
import { PLATFORM_OPTIONS } from '@/utils/format.js'
import { ensureLoginActionsVisible } from '@/api/settings.js'

export default {
	components: { NavBar },
	data() {
		return {
			/** 编辑时的菜品 id，空表示新建 */
			dishId: '',
			/** 菜名 */
			name: '',
			/** 做法描述 */
			description: '',
			/** 平台编码 */
			platform: '',
			/** 其他平台名称 */
			platformOther: '',
			/** 教程引用 */
			reference: '',
			/** 已保存的图片地址 */
			remoteImage: '',
			/** 新选的本地图片 */
			localImage: '',
			/** 是否改回默认图 */
			useDefault: true,
			/** 保存中 */
			saving: false,
			/** 名称校验错误 */
			errName: '',
			/** 是否公开 */
			isPublic: true,
			/** 套用模板来源菜 id */
			templateId: ''
		}
	},
	computed: {
		/** 参考软件芯片（去掉兼容旧编码） */
		platforms() {
			return PLATFORM_OPTIONS.filter((item) => item.value !== 'channels' && item.value !== 'kuaishou')
		},
		/** 是否已选自定义图 */
		hasCustomImage() {
			return !!(this.localImage || (!this.useDefault && this.remoteImage))
		},
		/** 教程参考是否有内容 */
		hasReference() {
			return !!String(this.reference || '').trim()
		},
		/** 预览图 */
		preview() {
			if (this.localImage) return this.localImage
			if (!this.useDefault && this.remoteImage) return this.remoteImage
			return ''
		}
	},
	async onLoad(query) {
		// 审核关闭时禁止上传/套模板/改菜入口页
		if (!(await ensureLoginActionsVisible())) return
		if (!requireLogin({ replace: true })) return
		this.dishId = (query && query.id) || ''
		this.templateId = (query && query.templateId) || ''
		if (this.dishId) this.load()
		else if (this.templateId) this.loadTemplate()
	},
	methods: {
		/**
		 * 把菜数据填进表单
		 * @param {object} dish
		 * @param {{ asTemplate?: boolean }} opts 模板不沿用对方图片归属，只带文案
		 */
		applyDish(dish, opts = {}) {
			this.name = dish.name || ''
			this.description = dish.description || ''
			let plat = dish.tutorial_platform || ''
			if (plat === 'channels') plat = 'wechat-channels'
			this.platform = plat
			this.platformOther = dish.tutorial_platform_other || ''
			this.reference = dish.tutorial_reference || ''
			if (opts.asTemplate) {
				// 套用模板：带走菜名/做法/教程，图片自选
				this.remoteImage = ''
				this.localImage = ''
				this.useDefault = true
				this.isPublic = true
			} else {
				this.remoteImage = dish.image_url || ''
				this.useDefault = dish.use_default_image !== false && !dish.image_url
				this.isPublic = dish.is_public !== false
			}
		},
		/** 读取要编辑的菜 */
		async load() {
			try {
				const dish = await fetchDish(this.dishId)
				if (!dish) throw new Error('菜品不存在')
				this.applyDish(dish)
			} catch (e) {
				uni.showToast({ title: e.message || '加载失败', icon: 'none' })
			}
		},
		/** 套用别人的菜为模板（新建自己的菜） */
		async loadTemplate() {
			try {
				const dish = await fetchDish(this.templateId)
				if (!dish) throw new Error('模板菜不存在或不可见')
				this.applyDish(dish, { asTemplate: true })
				uni.showToast({ title: '已套用模板，可再修改后发布', icon: 'none' })
			} catch (e) {
				uni.showToast({ title: e.message || '套用失败', icon: 'none' })
			}
		},
		/** 输入菜名 */
		onName(e) {
			this.name = String((e.detail && e.detail.value) || '')
			if (this.name.trim()) this.errName = ''
		},
		/** 输入描述 */
		onDesc(e) {
			this.description = String((e.detail && e.detail.value) || '')
		},
		/** 教程引用；清空时同步清平台 */
		onRef(e) {
			this.reference = String((e.detail && e.detail.value) || '')
			if (!String(this.reference).trim()) {
				this.platform = ''
				this.platformOther = ''
			}
		},
		/** 点选参考软件芯片 */
		onPickPlatform(value) {
			this.platform = this.platform === value ? '' : value
			if (this.platform !== 'other') this.platformOther = ''
		},
		/** 其他平台名 */
		onOther(e) {
			this.platformOther = String((e.detail && e.detail.value) || '')
		},
		/** 一键粘贴教程链接 */
		onPasteRef() {
			uni.getClipboardData({
				success: (res) => {
					const text = String((res && res.data) || '').trim()
					if (!text) {
						uni.showToast({ title: '剪贴板没有可粘贴内容', icon: 'none' })
						return
					}
					this.reference = text.slice(0, 200)
					uni.showToast({ title: '已粘贴', icon: 'none' })
				},
				fail: () => {
					uni.showToast({ title: '无法读取剪贴板', icon: 'none' })
				}
			})
		},
		/** 选图 */
		onPick() {
			uni.chooseImage({
				count: 1,
				sizeType: ['compressed'],
				sourceType: ['album', 'camera'],
				success: (res) => {
					const path = res.tempFilePaths && res.tempFilePaths[0]
					if (!path) return
					this.localImage = path
					this.useDefault = false
				}
			})
		},
		/** 清除自定义图 */
		onClearImage() {
			this.localImage = ''
			this.remoteImage = ''
			this.useDefault = true
		},
		/** 上传并保存 */
		async onSave() {
			if (this.saving) return
			if (!requireLogin()) return
			const name = String(this.name || '').trim()
			if (!name) {
				this.errName = '请输入菜品名称'
				return
			}
			this.errName = ''
			this.saving = true
			uni.showLoading({ title: '保存中', mask: true })
			try {
				let imageUrl = this.useDefault ? '' : this.remoteImage
				let useDefault = this.useDefault || !imageUrl
				if (this.localImage) {
					imageUrl = await uploadDishImage(this.localImage)
					useDefault = false
				}
				const ref = String(this.reference || '').trim()
				const payload = {
					name,
					description: this.description,
					image_url: imageUrl,
					use_default_image: useDefault,
					tutorial_platform: ref ? this.platform : '',
					tutorial_platform_other: ref && this.platform === 'other' ? this.platformOther : '',
					tutorial_reference: ref,
					is_public: this.isPublic
				}
				const isNew = !this.dishId
				const saved = isNew ? await createDish(payload) : await updateDish(this.dishId, payload)
				if (!saved || !saved.id) {
					throw new Error('保存成功但未返回菜品，请回菜单查看')
				}
				uni.hideLoading()
				uni.showToast({ title: isNew ? '创建成功' : '已保存', icon: 'success' })
				// 创建/保存后回到来源页（菜单、选菜、我的上传等），不再进详情
				setTimeout(() => {
					uni.navigateBack({
						fail: () => {
							if (isNew) uni.reLaunch({ url: '/pages/menu/menu' })
							else uni.redirectTo({ url: '/pages/dish/detail?id=' + saved.id })
						}
					})
				}, 350)
			} catch (e) {
				console.error('[dish/edit] save', e)
				uni.showToast({ title: (e && e.message) || '保存失败', icon: 'none', duration: 3000 })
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
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
}
.body {
	flex: 1;
	padding: 16px 16px 24px;
	box-sizing: border-box;
}
.photo {
	width: 100%;
	height: 144px;
	border-radius: 16px;
	overflow: hidden;
	box-sizing: border-box;
}
.cover {
	width: 100%;
	height: 100%;
	display: block;
	background: #f0ede8;
}
.photo-empty {
	width: 100%;
	height: 100%;
	background: #f0ede8;
	border: 2px dashed #d5d0c8;
	border-radius: 16px;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 8px;
	box-sizing: border-box;
}
.cam {
	font-size: 28px;
	line-height: 1;
	opacity: 0.45;
}
.photo-tip {
	font-size: 14px;
	color: #bbbbbb;
	line-height: 1.3;
}
.clear {
	display: block;
	margin-top: 8px;
	color: #e8332a;
	font-size: 13px;
}
.sec {
	margin-top: 16px;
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
.label.no-mb {
	margin-bottom: 0;
}
.label-row .label {
	margin-bottom: 0;
}
.vis-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	background: #fff;
	border-radius: 12px;
	border: 1px solid rgba(0, 0, 0, 0.08);
	padding: 12px 14px;
}
.vis-copy {
	flex: 1;
	min-width: 0;
}
.vis-desc {
	display: block;
	margin-top: 4px;
	font-size: 12px;
	color: #888;
}
.switch {
	width: 44px;
	height: 26px;
	border-radius: 999px;
	background: #e0ddd8;
	position: relative;
	flex-shrink: 0;
	transition: background 0.2s;
}
.switch.on {
	background: #1244cc;
}
.knob {
	width: 22px;
	height: 22px;
	border-radius: 50%;
	background: #fff;
	position: absolute;
	top: 2px;
	left: 2px;
	transition: left 0.2s;
	box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15);
}
.switch.on .knob {
	left: 20px;
}
.req {
	margin-left: 4px;
	color: #e8332a;
	font-size: 14px;
	font-weight: 700;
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
.ph-area {
	color: #bbbbbb;
	font-size: 14px;
}
.area {
	width: 100%;
	height: 96px;
	min-height: 96px;
	padding: 12px 16px;
	background: #fff;
	border-radius: 12px;
	border: 1px solid rgba(0, 0, 0, 0.08);
	font-size: 14px;
	color: #0f1a3d;
	line-height: 1.5;
	box-sizing: border-box;
}
.ref-row {
	display: flex;
	gap: 8px;
	align-items: center;
}
.flex {
	flex: 1;
	min-width: 0;
	width: auto;
}
.paste {
	flex-shrink: 0;
	height: 48px;
	padding: 0 14px;
	display: flex;
	align-items: center;
	justify-content: center;
	background: #fff;
	border-radius: 12px;
	border: 1px solid rgba(0, 0, 0, 0.08);
	box-sizing: border-box;
}
.paste-txt {
	color: #1244cc;
	font-size: 12px;
	font-weight: 500;
	line-height: 1;
}
.chips {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}
.chip {
	width: calc(25% - 6px);
	padding: 10px 4px;
	border-radius: 12px;
	background: #fff;
	border: 1px solid rgba(0, 0, 0, 0.08);
	box-sizing: border-box;
	display: flex;
	align-items: center;
	justify-content: center;
}
.chip.on {
	background: #1244cc;
	border-color: #1244cc;
}
.chip-txt {
	font-size: 12px;
	font-weight: 500;
	color: #555555;
	text-align: center;
	line-height: 1.2;
}
.chip-txt.on {
	color: #ffffff;
}
.err {
	display: block;
	margin-top: 8px;
	font-size: 13px;
	color: #e8332a;
}
.footer {
	padding: 16px;
	padding-bottom: calc(16px + env(safe-area-inset-bottom));
	border-top: 1px solid rgba(0, 0, 0, 0.05);
	background: #f9f8f2;
}
.save {
	margin: 0;
	height: 52px;
	line-height: 52px;
	border-radius: 16px;
	background: #e8332a;
	color: #ffffff;
	font-size: 16px;
	font-weight: 700;
	box-shadow: 0 2px 8px rgba(232, 51, 42, 0.2);
}
.save::after {
	border: none;
}
.save[disabled] {
	opacity: 0.6;
}
</style>
