# 吃席啦

uni-app（Vue2）微信小程序。访客可以看吃席和菜单；发起吃席、上传菜品、点赞、收藏、评论需要微信登录。后端是已建好的 Supabase 项目 `WX_shop_hd`。

## 本地运行

1. 安装依赖：`npm install`
2. 确认根目录有 `.env`（可从 `.env.example` 复制），对应项目 `waxkyykltlwpolntgvlq`
3. HBuilderX 打开本目录，运行到微信开发者工具。小程序 AppID：`wx5db49093002e873e`

## 必须手动配置

1. 打开 [Edge Function Secrets](https://supabase.com/dashboard/project/waxkyykltlwpolntgvlq/settings/functions)，配置：
   - `WECHAT_APPID` = `wx5db49093002e873e`
   - `WECHAT_SECRET` = 微信小程序的 AppSecret
2. 微信公众平台 → 开发管理 → 开发设置 → 服务器域名，把下面域名加到 **request、uploadFile、downloadFile**：
   - `https://waxkyykltlwpolntgvlq.supabase.co`

登录方式：`uni.login` 拿 code → Edge Function `wechat-login` 换 openid → 创建/绑定用户 → 签发 session。不依赖手机号能力。

## 页面

| Tab | 页面 | 谁能看 |
| --- | --- | --- |
| 吃席 | 首页即将开席、发起计划、吃席详情 | 列表匿名可读；发起、加菜、评论、删除需登录 |
| 菜单 | 菜品列表、详情、上传 | 列表匿名可读；上传、点赞、收藏、评论需登录 |
| 我的 | 资料、我的吃席 / 收藏 / 上传 | 未登录显示「去登录」 |

## 后端（已存在）

| 对象 | 说明 |
| --- | --- |
| `profiles` | `public_id`、昵称、头像、`wechat_openid` |
| `wechat_users` | 微信身份与登录次数（phone 字段存合成键 `wx_{openid}`） |
| `meal_plans` / `plan_items` | 吃席和席上的菜 |
| `dishes` / `dish_likes` / `favorites` / `comments` | 菜品、点赞、收藏、评论 |
| Storage `avatars`、`dishes` | 公开读；上传路径第一段必须是用户 auth id |
