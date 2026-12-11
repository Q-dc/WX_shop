/**
 * 微信 openid 登录（吃席啦）
 * uni.login code → openid → 创建/绑定用户 → 签发 session
 * Secrets：WECHAT_APPID、WECHAT_SECRET
 * wechat_users.phone 存合成业务键 wx_{openid}（表主键仍是 phone）
 */
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { code, nickname = "", avatarUrl = "" } = await req.json();
    if (!code) return json({ error: "缺少微信 code" }, 400);

    const appId = Deno.env.get("WECHAT_APPID") || "";
    const appSecret = Deno.env.get("WECHAT_SECRET") || "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

    if (!appId || !appSecret) {
      return json({ error: "未配置 WECHAT_APPID / WECHAT_SECRET" }, 500);
    }
    if (!supabaseUrl || !serviceRoleKey) {
      return json({ error: "未配置 Supabase 服务密钥" }, 500);
    }

    // code 换 openid
    const wxUrl =
      `https://api.weixin.qq.com/sns/jscode2session?appid=${appId}` +
      `&secret=${appSecret}&js_code=${encodeURIComponent(code)}&grant_type=authorization_code`;
    const wxRes = await fetch(wxUrl);
    const wxData = await wxRes.json();
    if (wxData.errcode || !wxData.openid) {
      return json({ error: "微信登录失败", detail: wxData }, 401);
    }
    const openid = wxData.openid as string;
    const unionid = (wxData.unionid as string | undefined) || null;

    // 表主键仍是 phone：用合成键占位，真实身份以 openid 为准
    const phoneKey = `wx_${openid}`;
    const email = `${openid}@openid.wechat.local`;
    const password = await sha256(`${openid}:${serviceRoleKey}`);

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 优先按 openid 找已有微信用户
    let { data: existingWx } = await admin
      .from("wechat_users")
      .select("phone, openid, user_id, login_count, nickname, avatar_url")
      .eq("openid", openid)
      .maybeSingle();

    if (!existingWx) {
      const { data: byPhoneKey } = await admin
        .from("wechat_users")
        .select("phone, openid, user_id, login_count, nickname, avatar_url")
        .eq("phone", phoneKey)
        .maybeSingle();
      existingWx = byPhoneKey;
    }

    let userId = existingWx?.user_id as string | undefined;

    if (!userId) {
      const { data: byOpenidProfile } = await admin
        .from("profiles")
        .select("id")
        .eq("wechat_openid", openid)
        .maybeSingle();
      userId = byOpenidProfile?.id as string | undefined;
    }

    if (!userId) {
      const { data: byPhoneProfile } = await admin
        .from("profiles")
        .select("id")
        .eq("phone", phoneKey)
        .maybeSingle();
      userId = byPhoneProfile?.id as string | undefined;
    }

    const finalNickname = nickname || existingWx?.nickname || "微信用户";
    const finalAvatar = avatarUrl || existingWx?.avatar_url || "";

    if (!userId) {
      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          wechat_openid: openid,
          nickname: finalNickname,
          avatar_url: finalAvatar,
        },
        app_metadata: { provider: "wechat", wechat_openid: openid },
      });

      if (createErr) {
        const { data: signInTry, error: signInErr } = await admin.auth.signInWithPassword({
          email,
          password,
        });
        if (signInErr || !signInTry.user) {
          return json({ error: "创建用户失败", detail: createErr.message }, 500);
        }
        userId = signInTry.user.id;
      } else {
        userId = created.user!.id;
      }

      const { error: profileErr } = await admin.from("profiles").upsert({
        id: userId,
        phone: phoneKey,
        wechat_openid: openid,
        nickname: finalNickname,
        avatar_url: finalAvatar,
      });

      if (profileErr) {
        return json({ error: "创建用户资料失败", detail: profileErr.message }, 500);
      }
    }

    const nowIso = new Date().toISOString();
    const nextCount = (existingWx?.login_count || 0) + 1;
    const upsertPhone = existingWx?.phone || phoneKey;

    const { data: wxUser, error: wxErr } = await admin
      .from("wechat_users")
      .upsert(
        {
          phone: upsertPhone,
          openid,
          user_id: userId!,
          unionid,
          appid: appId,
          nickname: finalNickname,
          avatar_url: finalAvatar,
          last_login_at: nowIso,
          login_count: existingWx ? nextCount : 1,
          updated_at: nowIso,
        },
        { onConflict: "phone" },
      )
      .select("phone, openid, user_id, nickname, avatar_url, last_login_at, login_count")
      .single();

    if (wxErr) {
      return json({ error: "写入微信用户失败", detail: wxErr.message }, 500);
    }

    await admin
      .from("profiles")
      .update({
        phone: upsertPhone,
        wechat_openid: openid,
        nickname: finalNickname,
        avatar_url: finalAvatar,
        updated_at: nowIso,
      })
      .eq("id", userId!);

    await admin.auth.admin.updateUserById(userId!, {
      password,
      email,
      user_metadata: {
        wechat_openid: openid,
        nickname: finalNickname,
        avatar_url: finalAvatar,
      },
      app_metadata: { provider: "wechat", wechat_openid: openid },
    });

    const { data: sessionData, error: sessionErr } = await admin.auth.signInWithPassword({
      email,
      password,
    });

    if (sessionErr || !sessionData.session) {
      return json({ error: "签发会话失败", detail: sessionErr?.message }, 500);
    }

    const { data: profileRow } = await admin
      .from("profiles")
      .select("id, phone, nickname, avatar_url, public_id, wechat_openid")
      .eq("id", userId!)
      .single();

    // 业务展示 ID = openid；phone 字段若是合成键则前端不要当手机号展示
    return json({
      session: sessionData.session,
      user: sessionData.user,
      profile: {
        ...profileRow,
        id: openid,
        phone: "",
        auth_id: userId,
        openid,
        wechat_openid: openid,
      },
      wechat_user: {
        ...wxUser,
        id: openid,
        phone: "",
        openid,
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

async function sha256(text: string) {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
