/**
 * 生成微信转发卡片封面（严格 5:4）
 * 菜图按菜单卡片同样的 aspectFill：等比放大后垂直/水平居中裁切
 * 必须输出 5:4，否则微信会再裁一次（常偏顶部）
 */

/** 卡片宽（px） */
const W = 500
/** 卡片高（微信分享图建议 5:4） */
const H = 400
/** 底部信息条高度 */
const BAR = 118

/**
 * 截断过长文案
 * @param {string} text
 * @param {number} max
 */
function ellipsis(text, max) {
	const s = String(text || '').trim()
	if (s.length <= max) return s
	return s.slice(0, Math.max(1, max - 1)) + '…'
}

/**
 * 把网络/本地图拉成可画到 canvas 的本地路径 + 尺寸
 * @param {string} src
 * @returns {Promise<{ path: string, width: number, height: number }>}
 */
function resolveImageInfo(src) {
	const url = String(src || '').trim()
	if (!url) return Promise.reject(new Error('无图'))
	return new Promise((resolve, reject) => {
		uni.getImageInfo({
			src: url,
			success: (res) =>
				resolve({
					path: res.path || url,
					width: Number(res.width) || 0,
					height: Number(res.height) || 0
				}),
			fail: () => {
				uni.downloadFile({
					url,
					success: (d) => {
						if (d.statusCode >= 200 && d.statusCode < 300 && d.tempFilePath) {
							uni.getImageInfo({
								src: d.tempFilePath,
								success: (res) =>
									resolve({
										path: res.path || d.tempFilePath,
										width: Number(res.width) || 0,
										height: Number(res.height) || 0
									}),
								fail: () =>
									resolve({ path: d.tempFilePath, width: 0, height: 0 })
							})
						} else reject(new Error('下载封面失败'))
					},
					fail: reject
				})
			}
		})
	})
}

/**
 * aspectFill 居中铺满（只用 5 参数 drawImage，兼容性更好）
 * 放大后用负偏移让画面垂直/水平居中，画布外自动裁掉
 * @param {object} ctx
 * @param {string} path
 * @param {number} iw
 * @param {number} ih
 * @param {number} dw
 * @param {number} dh
 */
function drawImageCover(ctx, path, iw, ih, dw, dh) {
	if (!iw || !ih) {
		ctx.drawImage(path, 0, 0, dw, dh)
		return
	}
	const scale = Math.max(dw / iw, dh / ih)
	const tw = iw * scale
	const th = ih * scale
	// 负值 = 超出画布部分被裁掉 → 视觉上居中
	const tx = (dw - tw) / 2
	const ty = (dh - th) / 2
	ctx.drawImage(path, tx, ty, tw, th)
}

/**
 * 导出 canvas 为临时 jpg
 * @param {string} canvasId
 * @param {object} component
 * @returns {Promise<string>}
 */
function exportCanvas(canvasId, component) {
	return new Promise((resolve, reject) => {
		uni.canvasToTempFilePath(
			{
				canvasId,
				x: 0,
				y: 0,
				width: W,
				height: H,
				destWidth: W * 2,
				destHeight: H * 2,
				fileType: 'jpg',
				quality: 0.92,
				success: (res) => {
					if (res && res.tempFilePath) resolve(res.tempFilePath)
					else reject(new Error('导出分享图失败'))
				},
				fail: reject
			},
			component
		)
	})
}

/**
 * 在指定 canvas 上绘制菜品分享图，返回临时路径
 * @param {object} opts
 * @param {string} opts.canvasId 页面里 canvas-id
 * @param {object} opts.component 页面 this
 * @param {string} opts.imageSrc 菜图
 * @param {string} opts.title 菜名
 * @param {string} [opts.subtitle] 副文案
 * @returns {Promise<string>} tempFilePath
 */
export function makeDishShareCard(opts) {
	const canvasId = opts.canvasId || 'dishShareCard'
	const component = opts.component
	const title = ellipsis(opts.title || '一道好菜', 14)
	const subtitle = ellipsis(opts.subtitle || '', 18)
	const fallback = '/static/dish-default.png'

	return resolveImageInfo(opts.imageSrc || fallback)
		.catch(() => resolveImageInfo(fallback))
		.then(
			(img) =>
				new Promise((resolve, reject) => {
					const ctx = uni.createCanvasContext(canvasId, component)

					ctx.setFillStyle('#F9F8F2')
					ctx.fillRect(0, 0, W, H)

					// 整卡 5:4 居中裁切（与菜单 aspectFill 一致）
					drawImageCover(ctx, img.path, img.width, img.height, W, H)

					const grd = ctx.createLinearGradient(0, H - BAR - 40, 0, H)
					grd.addColorStop(0, 'rgba(15,26,61,0)')
					grd.addColorStop(0.35, 'rgba(15,26,61,0.55)')
					grd.addColorStop(1, 'rgba(15,26,61,0.92)')
					ctx.setFillStyle(grd)
					ctx.fillRect(0, H - BAR - 40, W, BAR + 40)

					ctx.setFillStyle('#1244CC')
					ctx.fillRect(24, H - BAR + 18, 56, 22)
					ctx.setFillStyle('#FFFFFF')
					ctx.setFontSize(12)
					ctx.setTextBaseline('middle')
					ctx.fillText('吃席啦', 30, H - BAR + 29)

					ctx.setFillStyle('#FFFFFF')
					ctx.setFontSize(28)
					ctx.setTextBaseline('top')
					ctx.fillText(title, 24, H - BAR + 48)

					if (subtitle) {
						ctx.setFillStyle('rgba(255,255,255,0.82)')
						ctx.setFontSize(14)
						ctx.fillText(subtitle, 24, H - 28)
					}

					ctx.draw(false, () => {
						// 等一帧再导出，避免图未解码完 / 离屏 canvas 空白
						setTimeout(() => {
							exportCanvas(canvasId, component).then(resolve).catch(reject)
						}, 200)
					})
				})
		)
}

/**
 * 吃席分享卡文案：席名优先
 * @param {{ title?: string, timeText?: string }} plan
 */
export function planShareTitle(plan) {
	const name = String((plan && plan.title) || '一场吃席').trim() || '一场吃席'
	const time = String((plan && plan.timeText) || '').trim()
	if (time) return `${name} · ${time}`
	return `来吃席：${name}`
}

/**
 * 菜品分享卡标题：菜名优先，短、好扫读
 * @param {{ name?: string, creator?: string }} dish
 */
export function dishShareTitle(dish) {
	const name = String((dish && dish.name) || '一道好菜').trim() || '一道好菜'
	const who = String((dish && dish.creator) || '').trim()
	if (who) return `${name} · ${who}`
	return name
}
