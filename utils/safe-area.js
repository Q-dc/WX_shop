/**
 * 微信小程序安全区：避开右上角胶囊按钮
 */

/**
 * 计算自定义导航栏安全边距
 * @returns {{ statusBar:number, navBarHeight:number, headerPaddingTop:number, headerPaddingRight:number, capsuleWidth:number, capsule:object|null }}
 */
export function getCapsuleSafeArea() {
	const sys = uni.getSystemInfoSync() || {}
	const statusBar = sys.statusBarHeight || 20
	let capsule = null
	try {
		// #ifdef MP-WEIXIN
		capsule = uni.getMenuButtonBoundingClientRect && uni.getMenuButtonBoundingClientRect()
		// #endif
	} catch (e) {
		capsule = null
	}

	const windowWidth = sys.windowWidth || 375
	let headerPaddingRight = 16
	let navBarHeight = 44
	let headerPaddingTop = statusBar + 8
	let capsuleWidth = 0

	if (capsule && capsule.width) {
		const gap = Math.max(capsule.top - statusBar, 4)
		navBarHeight = capsule.height + gap * 2
		headerPaddingTop = capsule.top
		headerPaddingRight = Math.max(12, windowWidth - capsule.left + 8)
		capsuleWidth = capsule.width
	}

	return {
		statusBar,
		navBarHeight,
		headerPaddingTop,
		headerPaddingRight,
		capsuleWidth,
		capsule
	}
}
