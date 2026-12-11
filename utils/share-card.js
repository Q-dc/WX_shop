/**
 * 生成微信转发卡片封面（5:4）
 * 关键信息画在图上：菜名大字 + 上传者 + 品牌，一眼可见
 */

/** 卡片宽（px，逻辑像素） */
const W = 500
/** 卡片高 */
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
 * 把网络/本地图拉成可画到 canvas 的本地路径
 * @param {string} src
 * @returns {Promise<string>}
 */
function resolveImagePath(src) {
	const url = String(src || '').trim()
	if (!url) return Promise.reject(new Error('无图'))
	return new Promise((resolve, reject) => {
		uni.getImageInfo({
			src: url,
			success: (res) => resolve(res.path || url),
			fail: () => {
				// 失败再试下载（部分域名 getImageInfo 不稳）
				uni.downloadFile({
					url,
					success: (d) => {
						if (d.statusCode >= 200 && d.statusCode < 300 && d.tempFilePath) {
							resolve(d.tempFilePath)
						} else reject(new Error('下载封面失败'))
					},
					fail: reject
				})
			}
		})
	})
}

/**
 * 在指定 canvas 上绘制菜品分享图，返回临时路径
 * @param {object} opts
 * @param {string} opts.canvasId 页面里 canvas-id
 * @param {object} opts.component 页面 this（createCanvasContext 需要）
 * @param {string} opts.imageSrc 菜图
 * @param {string} opts.title 菜名（主信息）
 * @param {string} [opts.subtitle] 副文案，如「大灰灰 上传」
 * @returns {Promise<string>} tempFilePath
 */
export function makeDishShareCard(opts) {
	const canvasId = opts.canvasId || 'dishShareCard'
	const component = opts.component
	const title = ellipsis(opts.title || '一道好菜', 14)
	const subtitle = ellipsis(opts.subtitle || '', 18)
	const fallback = '/static/dish-default.png'

	return resolveImagePath(opts.imageSrc || fallback)
		.catch(() => resolveImagePath(fallback))
		.then(
			(localPath) =>
				new Promise((resolve, reject) => {
					const ctx = uni.createCanvasContext(canvasId, component)

					// 底色
					ctx.setFillStyle('#F9F8F2')
					ctx.fillRect(0, 0, W, H)

					// 封面铺满上半（略压一点给底栏）
					const imgH = H - BAR + 24
					ctx.drawImage(localPath, 0, 0, W, imgH)

					// 底部渐变遮罩：保证白字可读
					const grd = ctx.createLinearGradient(0, H - BAR - 40, 0, H)
					grd.addColorStop(0, 'rgba(15,26,61,0)')
					grd.addColorStop(0.35, 'rgba(15,26,61,0.55)')
					grd.addColorStop(1, 'rgba(15,26,61,0.92)')
					ctx.setFillStyle(grd)
					ctx.fillRect(0, H - BAR - 40, W, BAR + 40)

					// 品牌小标
					ctx.setFillStyle('#1244CC')
					ctx.fillRect(24, H - BAR + 18, 56, 22)
					ctx.setFillStyle('#FFFFFF')
					ctx.setFontSize(12)
					ctx.setTextBaseline('middle')
					ctx.fillText('吃席啦', 30, H - BAR + 29)

					// 菜名（一眼主信息）
					ctx.setFillStyle('#FFFFFF')
					ctx.setFontSize(28)
					ctx.setTextBaseline('top')
					ctx.fillText(title, 24, H - BAR + 48)

					// 上传者
					if (subtitle) {
						ctx.setFillStyle('rgba(255,255,255,0.82)')
						ctx.setFontSize(14)
						ctx.fillText(subtitle, 24, H - 28)
					}

					ctx.draw(false, () => {
						setTimeout(() => {
							uni.canvasToTempFilePath(
								{
									canvasId,
									width: W,
									height: H,
									destWidth: W * 2,
									destHeight: H * 2,
									fileType: 'jpg',
									quality: 0.92,
									success: (res) => resolve(res.tempFilePath),
									fail: reject
								},
								component
							)
						}, 80)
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
