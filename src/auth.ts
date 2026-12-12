import { supabase } from "./supabase";
import { r2Base } from "./r2";

export type AuthUser = {
  id: string;
  username: string;
  role: "admin" | "user";
  avatarKey?: string | null;
  displayName?: string;
} | null;

// O Supabase usa email para entrar. Aqui o utilizador só escreve o nome; o email é interno.
const DOMAIN = "gamehub.app";
const toEmail = (username: string) => `${username.trim().toLowerCase()}@${DOMAIN}`;

function checkName(username: string) {
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username.trim()))
    throw new Error("O utilizador deve ter 3 a 20 letras, números ou _.");
}
function need() {
  if (!supabase) throw new Error("O Supabase não está configurado.");
  return supabase;
}

export async function signIn(username: string, password: string) {
  checkName(username);
  const { error } = await need().auth.signInWithPassword({ email: toEmail(username), password });
  if (error)
    throw new Error(/invalid login/i.test(error.message) ? "Utilizador ou senha errados." : error.message);
}

/** Regras de senha (iguais às do Supabase): 8+ caracteres com minúscula, maiúscula, número e símbolo. Devolve o erro em português ou "" se estiver boa. */
export function passwordProblem(password: string): string {
  if (password.length < 8) return "A senha deve ter pelo menos 8 caracteres.";
  if (
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/\d/.test(password) ||
    !/[^A-Za-z0-9]/.test(password)
  )
    return "A senha precisa de letra minúscula, maiúscula, número e símbolo (por exemplo !, ? ou #).";
  return "";
}

export async function signUp(username: string, password: string) {
  checkName(username);
  const weak = passwordProblem(password);
  if (weak) throw new Error(weak);
  const { data, error } = await need().auth.signUp({ email: toEmail(username), password });
  if (error) throw new Error(/already/i.test(error.message) ? "Esse utilizador já existe." : error.message);
  if (!data.session)
    throw new Error(
      "Conta criada, mas a confirmação de email está ligada no Supabase. Desliga-a para entrar.",
    );
}

export async function signOut() {
  if (supabase) await supabase.auth.signOut();
}

export async function loadUser(): Promise<AuthUser> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;
  await r2Base();
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  return {
    id: user.id,
    username: (profile?.username as string | undefined) ?? user.email?.split("@")[0] ?? "",
    role: profile?.role === "admin" ? "admin" : "user",
    avatarKey: (profile?.avatar_path as string | null | undefined) ?? null,
    displayName: (profile?.display_name as string | null | undefined) ?? undefined,
  };
}

export function onAuth(callback: () => void) {
  if (!supabase) return () => {};
  // setTimeout evita chamar o Supabase de dentro do próprio callback.
  const { data } = supabase.auth.onAuthStateChange(() => {
    setTimeout(callback, 0);
  });
  return () => data.subscription.unsubscribe();
}
