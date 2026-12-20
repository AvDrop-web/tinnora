// =====================================================================
// TINNORA · configuración de la base de datos
// Rellena estos dos valores con los de tu proyecto de Supabase
// (Project Settings › API). La "anon public key" es pública por diseño:
// la seguridad la ponen las reglas de la base de datos.
// NUNCA pongas aquí la clave "service_role".
// =====================================================================
window.TINNORA_CONFIG = {
  SUPABASE_URL: "https://jzgmethgzqqpsbvoiunu.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_5aipEBt1poVbaPlOZlfMHA_7g0635nQ",
  METODO_ACCESO: "email"     // "email" ahora; "telefono" cuando se active el SMS
};
