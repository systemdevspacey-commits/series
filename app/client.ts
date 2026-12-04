import type { Series, Settings, Progress } from "@/lib/catalog";
export type State = {
  user: { name: string; admin: boolean } | null;
  cfg: Settings;
  catalog: Series[];
  plan: string;
  planOrder: any;
  rentals: string[];
  favorites: string[];
  progress: Progress[];
};
export async function api(path: string, data?: unknown) {
  const response = await fetch("/api/" + path, {
    method: data === undefined ? "GET" : "POST",
    headers: data === undefined ? {} : { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
    cache: "no-store",
  });
  const result: any = await response.json();
  if (!response.ok)
    throw new Error(result.error || "Não foi possível concluir.");
  return result;
}
export function localList<T>(key: string): T[] {
  try {
    return JSON.parse(localStorage.getItem("cinedrama:" + key) || "[]");
  } catch {
    return [];
  }
}
export const setLocal = (key: string, v: any) =>
  localStorage.setItem("cinedrama:" + key, JSON.stringify(v));
export function login() {
  location.assign(
    "/signin-with-chatgpt?return_to=" +
      encodeURIComponent(location.pathname + location.search + location.hash),
  );
}
export const message = (e: unknown) =>
  e instanceof Error ? e.message : "Não foi possível concluir.";
export const accessLabel = (s: Series) =>
  s.access === "rent"
    ? "Aluguel"
    : s.access === "plan"
      ? "Assinatura"
      : "Grátis";
