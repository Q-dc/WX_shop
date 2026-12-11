/**
 * 统一请求 loading：进入页/增删后刷新时使用
 */

/**
 * 在异步任务期间展示 loading
 * @param {() => Promise<any>} task
 * @param {string} [title]
 * @param {{ silent?: boolean }} [opts] silent=true 时不弹遮罩（有缓存静默刷新）
 */
export async function withLoading(task, title = '加载中', opts = {}) {
	const silent = !!opts.silent
	if (!silent) uni.showLoading({ title, mask: true })
	try {
		return await task()
	} finally {
		if (!silent) uni.hideLoading()
	}
}
