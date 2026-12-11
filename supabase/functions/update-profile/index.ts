/**
 * 更新用户资料（昵称/头像）
 * 同步刷新吃席成员、发起人、菜品创建者、评论上的快照，避免席上仍显示「微信用户」
 */
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!jwt) return json({ error: "缺少登录凭证" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!supabaseUrl || !serviceRoleKey || !anonKey) {
      return json({ error: "服务未配置" }, 500);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser(jwt);
    if (userErr || !userData?.user) {
      return json({ error: "登录已失效，请重新登录", detail: userErr?.message }, 401);
    }
    const userId = userData.user.id;

    const body = await req.json();
    const nickname = typeof body.nickname === "string" ? body.nickname.trim() : "";
    const avatarUrl = typeof body.avatarUrl === "string" ? body.avatarUrl.trim() : "";

    if (!nickname && !avatarUrl) {
      return json({ error: "没有可保存的修改" }, 400);
    }

    const patch: Record<string, string> = {
      updated_at: new Date().toISOString(),
    };
    if (nickname) patch.nickname = nickname;
    if (avatarUrl) patch.avatar_url = avatarUrl;

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: updated, error: upErr } = await admin
      .from("profiles")
      .update(patch)
      .eq("id", userId)
      .select("id, phone, nickname, avatar_url, public_id, wechat_openid")
      .maybeSingle();

    if (upErr) return json({ error: "更新资料失败", detail: upErr.message }, 500);
    if (!updated) return json({ error: "用户资料不存在" }, 404);

    if (updated.phone) {
      await admin.from("wechat_users").update(patch).eq("phone", updated.phone);
    } else {
      await admin.from("wechat_users").update(patch).eq("user_id", userId);
    }

    // 同步各处展示用快照（席上的人 / 发起人 / 菜品上传者 / 评论）
    const nick = updated.nickname || "";
    const avatar = updated.avatar_url || "";
    await Promise.all([
      admin
        .from("plan_members")
        .update({ nickname_snapshot: nick, avatar_snapshot: avatar })
        .eq("user_id", userId),
      admin
        .from("meal_plans")
        .update({
          creator_nickname_snapshot: nick,
          creator_avatar_snapshot: avatar,
          updated_at: new Date().toISOString(),
        })
        .eq("creator_id", userId),
      admin
        .from("dishes")
        .update({
          creator_nickname_snapshot: nick,
          creator_avatar_snapshot: avatar,
          updated_at: new Date().toISOString(),
        })
        .eq("creator_id", userId),
      admin
        .from("comments")
        .update({ username_snapshot: nick, avatar_snapshot: avatar })
        .eq("user_id", userId),
    ]);

    return json({
      profile: {
        ...updated,
        id: updated.phone || updated.id,
        auth_id: userId,
        phone: updated.phone,
        openid: updated.wechat_openid,
      },
    });
  } catch (e) {
    return json({ error: "服务异常", detail: String(e) }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
