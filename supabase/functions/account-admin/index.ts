// Mega Escala — provisionamento inicial e gestão segura de contas.
// Secrets obrigatórios no Supabase Edge Function:
// SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, BOOTSTRAP_SECRET,
// BOOTSTRAP_ADMIN_PASSWORD e TEMPORARY_USER_PASSWORD.
// Nenhum desses valores deve ser incluído no Git ou no navegador.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-bootstrap-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const internalEmail = (username: string) => `${username.toLowerCase()}@megaescala.app`;
const normalizeUsername = (value: unknown) =>
  String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "Função sem configuração administrativa." }, 500);

  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const authVerifier = createClient(url, Deno.env.get("SUPABASE_ANON_KEY") ?? serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const authHeader = req.headers.get("Authorization");
  const bootstrapSecret = Deno.env.get("BOOTSTRAP_SECRET");

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "JSON inválido." }, 400); }

  const action = String(body.action ?? "");

  if (action === "bootstrap") {
    if (!bootstrapSecret || req.headers.get("x-bootstrap-secret") !== bootstrapSecret) {
      return json({ error: "Autorização de provisionamento inválida." }, 401);
    }
    const { count, error: countError } = await admin
      .from("profiles").select("id", { count: "exact", head: true }).eq("role", "system_admin");
    if (countError) return json({ error: "Não foi possível verificar o provisionamento." }, 500);
    if ((count ?? 0) > 0) return json({ error: "O administrador inicial já foi criado." }, 409);

    const password = Deno.env.get("BOOTSTRAP_ADMIN_PASSWORD");
    if (!password) return json({ error: "Senha inicial não configurada no servidor." }, 500);
    const { data, error } = await admin.auth.admin.createUser({
      email: internalEmail("admin"),
      password,
      email_confirm: true,
      user_metadata: { full_name: "Administrador inicial", username: "admin" },
    });
    if (error || !data.user) return json({ error: error?.message ?? "Falha ao criar administrador." }, 400);
    const { error: profileError } = await admin.from("profiles").update({
      full_name: "Administrador inicial", username: "admin", role: "system_admin",
      active: true, must_change_password: true,
    }).eq("id", data.user.id);
    if (profileError) {
      await admin.auth.admin.deleteUser(data.user.id);
      return json({ error: "Não foi possível preparar o perfil administrativo." }, 500);
    }
    return json({ success: true, message: "Administrador inicial criado. Faça login e troque a senha." });
  }

  if (!authHeader) return json({ error: "Sessão necessária." }, 401);
  const token = authHeader.replace(/^Bearer\s+/i, "");
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) return json({ error: "Sessão inválida." }, 401);

  const actorId = userData.user.id;
  if (action === "complete_password_change") {
    const newPassword = String(body.new_password ?? "");
    if (newPassword.length < 10) return json({ error: "A nova senha deve ter pelo menos 10 caracteres." }, 400);
    const { error: passwordError } = await admin.auth.admin.updateUserById(actorId, { password: newPassword });
    if (passwordError) return json({ error: passwordError.message }, 400);
    const { error: profileError } = await admin.from("profiles").update({ must_change_password: false }).eq("id", actorId);
    if (profileError) return json({ error: "Senha alterada, mas não foi possível atualizar o estado do perfil." }, 500);
    return json({ success: true });
  }
  const { data: actor, error: actorError } = await admin.from("profiles")
    .select("id, role, active").eq("id", actorId).single();
  if (actorError || !actor?.active || !["leader", "system_admin"].includes(actor.role)) {
    return json({ error: "Apenas a liderança pode executar esta operação." }, 403);
  }

  if (action === "reset_test_environment") {
    if (actor.role !== "system_admin") return json({ error: "Somente o administrador principal pode limpar o ambiente." }, 403);
    if (String(body.confirmation ?? "") !== "ZERAR MEGA ESCALA") return json({ error: "Confirmação inválida." }, 400);
    const currentPassword = String(body.current_password ?? "");
    if (!currentPassword || !userData.user.email) return json({ error: "Informe a senha atual do administrador." }, 400);
    const { data: verified, error: verifyError } = await authVerifier.auth.signInWithPassword({
      email: userData.user.email,
      password: currentPassword,
    });
    if (verifyError || verified.user?.id !== actorId) return json({ error: "Senha atual do administrador incorreta." }, 401);
    const { data: deletedIds, error: resetError } = await admin.rpc("reset_mega_escala_test_environment", { p_actor: actorId });
    if (resetError) return json({ error: "Falha ao limpar os dados: " + resetError.message }, 500);
    return json({ success: true, deleted_accounts: 0, accounts_preserved: true });
  }

  if (action === "create_user") {
    const username = normalizeUsername(body.username);
    const fullName = String(body.full_name ?? "").trim();
    const role = body.role === "leader" ? "leader" : "volunteer";
    if (username.length < 3 || !fullName || username === "admin") return json({ error: "Informe nome e usuário válido com pelo menos 3 caracteres. O usuário admin é reservado." }, 400);
    const temporaryPassword = Deno.env.get("TEMPORARY_USER_PASSWORD");
    if (!temporaryPassword) return json({ error: "Senha temporária não configurada no servidor." }, 500);
    const { data, error } = await admin.auth.admin.createUser({
      email: internalEmail(username), password: temporaryPassword, email_confirm: true,
      user_metadata: { full_name: fullName, username },
    });
    if (error || !data.user) return json({ error: error?.message ?? "Falha ao criar usuário." }, 400);
    const { error: updateError } = await admin.from("profiles").update({
      full_name: fullName, username, role, active: true, must_change_password: true,
    }).eq("id", data.user.id);
    if (updateError) {
      await admin.auth.admin.deleteUser(data.user.id);
      return json({ error: "Falha ao salvar perfil; a conta foi revertida." }, 500);
    }
    await admin.from("audit_logs").insert({ actor_id: actorId, action: "create_user", entity_type: "profile", entity_id: data.user.id, details: { username, role } });
    return json({ success: true, user_id: data.user.id, username, temporary_password_set: true });
  }

  if (action === "reset_password") {
    const userId = String(body.user_id ?? "");
    if (!userId || userId === actorId) return json({ error: "Selecione outro usuário válido." }, 400);
    const { data: target } = await admin.from("profiles").select("id, role, username").eq("id", userId).single();
    if (!target || (actor.role !== "system_admin" && target.role === "system_admin")) return json({ error: "Usuário não autorizado." }, 404);
    const temporaryPassword = Deno.env.get("TEMPORARY_USER_PASSWORD");
    if (!temporaryPassword) return json({ error: "Senha temporária não configurada no servidor." }, 500);
    const { error } = await admin.auth.admin.updateUserById(userId, { password: temporaryPassword });
    if (error) return json({ error: error.message }, 400);
    await admin.from("profiles").update({ must_change_password: true }).eq("id", userId);
    await admin.from("audit_logs").insert({ actor_id: actorId, action: "reset_password", entity_type: "profile", entity_id: userId, details: { username: target.username } });
    return json({ success: true, temporary_password_set: true });
  }

  if (action === "set_active") {
    const userId = String(body.user_id ?? "");
    const active = Boolean(body.active);
    if (!userId || userId === actorId) return json({ error: "Não é permitido alterar a própria conta por esta ação." }, 400);
    const { data: target } = await admin.from("profiles").select("role, username").eq("id", userId).single();
    if (!target || (actor.role !== "system_admin" && target.role === "system_admin")) return json({ error: "Usuário não autorizado." }, 404);
    const { error: authError } = await admin.auth.admin.updateUserById(userId, { ban_duration: active ? "none" : "876000h" });
    if (authError) return json({ error: authError.message }, 400);
    const { error } = await admin.from("profiles").update({ active }).eq("id", userId);
    if (error) return json({ error: error.message }, 400);
    await admin.from("audit_logs").insert({ actor_id: actorId, action: active ? "activate_user" : "deactivate_user", entity_type: "profile", entity_id: userId, details: { username: target.username } });
    return json({ success: true });
  }

  if (action === "delete_user") {
    const userId = String(body.user_id ?? "");
    if (!userId || userId === actorId) return json({ error: "Não é permitido excluir a própria conta." }, 400);
    const { data: target } = await admin.from("profiles").select("role, username").eq("id", userId).single();
    if (!target || (actor.role !== "system_admin" && target.role === "system_admin")) return json({ error: "Usuário não autorizado." }, 404);
    // Exclusão lógica: preserva o histórico de escalas e vínculos antigos.
    // A conta Auth é banida e recebe identificador interno descartável.
    await admin.from("audit_logs").insert({ actor_id: actorId, action: "delete_user", entity_type: "profile", entity_id: userId, details: { username: target.username, mode: "soft_delete" } });
    const { error: authError } = await admin.auth.admin.updateUserById(userId, {
      email: `removed+${userId}@megaescala.invalid`,
      password: crypto.randomUUID(),
      ban_duration: "876000h",
    });
    if (authError) return json({ error: authError.message }, 400);
    const { error: profileError } = await admin.from("profiles").update({
      active: false, username: null, full_name: "Usuário removido", phone: null,
    }).eq("id", userId);
    if (profileError) return json({ error: profileError.message }, 400);
    return json({ success: true, preserved_history: true });
  }

  if (action === "update_user_profile") {
    const userId = String(body.user_id ?? "");
    const fullName = String(body.full_name ?? "").trim();
    if (!userId || fullName.length < 3) return json({ error: "Informe um usuário e um nome válido com pelo menos 3 caracteres." }, 400);
    const { data: target, error: targetError } = await admin.from("profiles")
      .select("id, role, username").eq("id", userId).single();
    if (targetError || !target || target.role === "system_admin") {
      return json({ error: "Usuário não encontrado ou não autorizado para edição." }, 404);
    }
    const { error: profileError } = await admin.from("profiles")
      .update({ full_name: fullName }).eq("id", userId);
    if (profileError) return json({ error: "Não foi possível atualizar o nome: " + profileError.message }, 400);
    await admin.from("audit_logs").insert({
      actor_id: actorId,
      action: "update_user_profile",
      entity_type: "profile",
      entity_id: userId,
      details: { username: target.username, full_name: fullName },
    });
    return json({ success: true });
  }

  if (action === "update_leader_name") {
    if (actor.role !== "system_admin") return json({ error: "Somente o administrador principal pode editar o cadastro do Líder." }, 403);
    const userId = String(body.user_id ?? "");
    const fullName = String(body.full_name ?? "").trim();
    if (!userId || fullName.length < 3) return json({ error: "Informe um Líder e um nome válido." }, 400);
    const { data: target, error: targetError } = await admin.from("profiles")
      .select("id, role, username").eq("id", userId).single();
    if (targetError || !target || target.role !== "leader") return json({ error: "O administrador só pode editar o nome de uma conta Líder válida." }, 404);
    const { error: profileError } = await admin.from("profiles").update({ full_name: fullName }).eq("id", userId);
    if (profileError) return json({ error: profileError.message }, 400);
    await admin.from("audit_logs").insert({ actor_id: actorId, action: "update_leader_name", entity_type: "profile", entity_id: userId, details: { username: target.username, full_name: fullName } });
    return json({ success: true });
  }

  if (action === "finish_bootstrap") {
    return json({ error: "O administrador principal permanece ativo. Esta operação foi desativada." }, 403);
  }

  return json({ error: "Operação desconhecida." }, 400);
});
