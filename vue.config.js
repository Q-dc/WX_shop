/**
 * Vue2 / HBuilderX：把根目录 .env 注入到 process.env
 *（HBuilderX Vue2 默认不一定自动加载 .env）
 */
const fs = require('fs')
const path = require('path')

/** 解析 .env 为键值对象 */
function loadEnvFile() {
	const envPath = path.resolve(__dirname, '.env')
	const result = {}
	if (!fs.existsSync(envPath)) return result
	const content = fs.readFileSync(envPath, 'utf8')
	content.split(/\r?\n/).forEach((line) => {
		const trimmed = line.trim()
		if (!trimmed || trimmed.startsWith('#')) return
		const idx = trimmed.indexOf('=')
		if (idx === -1) return
		const key = trimmed.slice(0, idx).trim()
		const value = trimmed.slice(idx + 1).trim()
		result[key] = value
	})
	return result
}

const env = loadEnvFile()

module.exports = {
	// 小程序端需转译该依赖
	transpileDependencies: ['@supabase-uni/supabase-js'],
	chainWebpack(config) {
		config.plugin('define').tap((args) => {
			const defineEnv = args[0]['process.env'] || {}
			Object.keys(env).forEach((key) => {
				if (key.startsWith('VUE_APP_')) {
					defineEnv[key] = JSON.stringify(env[key])
				}
			})
			args[0]['process.env'] = defineEnv
			return args
		})
	}
}
