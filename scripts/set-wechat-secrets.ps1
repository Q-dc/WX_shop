# 把微信 AppID / AppSecret 写入 WX_shop_hd 的 Edge Function Secrets
# 用法：先在本机执行 `npx supabase login`，再运行本脚本
# 切勿把 AppSecret 提交进 git

$ErrorActionPreference = "Stop"
$ProjectRef = "waxkyykltlwpolntgvlq"
$AppId = "wx5db49093002e873e"

# 从环境变量读取，避免把密钥写进仓库
$Secret = $env:WECHAT_SECRET
if (-not $Secret) {
	$Secret = Read-Host "请输入 AppSecret（不会写入本仓库）"
}
if (-not $Secret) {
	Write-Error "缺少 AppSecret"
}

Write-Host "正在设置 WECHAT_APPID / WECHAT_SECRET -> $ProjectRef ..."
npx supabase secrets set "WECHAT_APPID=$AppId" "WECHAT_SECRET=$Secret" --project-ref $ProjectRef
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "完成。可在 Dashboard → Edge Functions → Secrets 核对。"
