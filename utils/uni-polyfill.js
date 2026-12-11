/**
 * 微信小程序等端：uni 是全局变量，但不一定挂在 globalThis 上
 * @supabase-uni/supabase-js 默认读 globalThis.uni，这里提前补上
 */
;(function patchUniGlobal() {
	try {
		// eslint-disable-next-line no-undef
		if (typeof uni === 'undefined') return
		const g =
			typeof globalThis !== 'undefined'
				? globalThis
				: typeof global !== 'undefined'
					? global
					: typeof window !== 'undefined'
						? window
						: null
		if (g && !g.uni) {
			// eslint-disable-next-line no-undef
			g.uni = uni
		}
	} catch (e) {
		// 忽略
	}
})()
