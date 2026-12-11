// main.js - uni-app入口文件
import './utils/uni-polyfill.js'
import App from './App'

// #ifndef VUE3
import Vue from 'vue'
Vue.config.productionTip = false

import { peekLoginActionsVisible } from '@/api/settings.js'

// 右上角转发：开关关闭时隐藏（个人主体未开放社交类目）
Vue.mixin({
	onShow() {
		try {
			if (peekLoginActionsVisible()) {
				uni.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] })
			} else {
				uni.hideShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] })
			}
		} catch (e) {}
	},
	onShareAppMessage() {
		if (!peekLoginActionsVisible()) return { title: '吃席啦', path: '/pages/home/home' }
		if (typeof this.getShareMessage === 'function') return this.getShareMessage()
		return {
			title: '吃席啦',
			path: '/pages/home/home'
		}
	},
	onShareTimeline() {
		if (!peekLoginActionsVisible()) return { title: '吃席啦', query: '' }
		if (typeof this.getShareTimeline === 'function') return this.getShareTimeline()
		return {
			title: '吃席啦',
			query: ''
		}
	}
})

App.mpType = 'app'
const app = new Vue({
	...App
})
app.$mount()
// #endif

// #ifdef VUE3
import { createSSRApp } from 'vue'
export function createApp() {
	const app = createSSRApp(App)
	return {
		app
	}
}
// #endif
