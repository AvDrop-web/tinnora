# TINNORA · web (tinnora.org)

Web estática de TINNORA, comunidad sin ánimo de lucro para personas con acúfenos.
Netlify publica automáticamente cada cambio de la rama `main` (sin build, carpeta raíz).

Aquí NO van claves secretas ni datos de participantes. La clave de Supabase de lib/config.js es pública por diseño.

## Carpetas
- `/` portada, `privacidad.html`, `demo/`, `app/` (participantes), `admin/` (solo administrador), `semana/` (pregunta semanal desde el email).
- `supabase/` NO se publica como web: son los archivos para pegar en Supabase (SQL Editor y Edge Functions).
