<script>
import { ensureAuthReady, isLoggedIn, isGuest, enterAsGuest } from '@/api/auth.js'
import { fetchLoginActionsVisible } from '@/api/settings.js'

export default {
	async onLaunch() {
		console.log('吃席啦')
		// 首次进入默认逛首页：无登录态则标访客，避免立刻跳登录页
		if (!isLoggedIn() && !isGuest()) {
			enterAsGuest()
		}
		// 启动时后台拉开关写本地；业务页只同步 peek，不再各自打接口
		fetchLoginActionsVisible({ force: true }).catch(() => {})
		// 启动立刻挂 token；临近过期后台续签，不挡页面
		if (isLoggedIn()) {
			try {
				await ensureAuthReady()
			} catch (e) {
				console.warn('[app] 恢复会话失败', e)
			}
		}
	},
	async onShow() {
		// 回前台时静默刷新开关缓存
		fetchLoginActionsVisible().catch(() => {})
		if (!isLoggedIn()) return
		try {
			await ensureAuthReady()
		} catch (e) {}
	}
}
</script>

<style>
page {
	background-color: #f9f8f2;
	color: #0f1a3d;
	min-height: 100%;
	font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', sans-serif;
}

button {
	margin: 0;
	padding: 0;
}

button::after {
	border: none;
}

/* 微信原生 input 默认易被 padding 压扁，统一用固定行高 */
input {
	box-sizing: border-box;
}
</style>
