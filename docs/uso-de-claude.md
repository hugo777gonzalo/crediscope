# Cuidar el límite de uso de Claude

Guía corta para quien trabaja con Claude en CrediScope. Las reglas que sigue
cada sesión están en la sección «Para no quemar el límite de uso» del
`CLAUDE.md` de la raíz; acá van los hábitos de quien abre las sesiones y cómo
medir.

## Qué se paga en cada vuelta

Cada mensaje reenvía la conversación entera más los archivos de
instrucciones. Medido el 2026-12-12:

| Qué | Cuándo se carga | Antes | Después del recorte |
|---|---|---|---|
| `CLAUDE.md` de la raíz | en cada vuelta | 26,7 KB | 14,7 KB |
| `supabase/CLAUDE.md` | al trabajar en `supabase/` | 48 KB | 9,2 KB (el detalle, en `docs/funciones-y-base.md`) |
| `scripts/CLAUDE.md` | al trabajar en `scripts/` | 11 KB | sin cambios |
| `src/CLAUDE.md` | al trabajar en `src/` | 3,9 KB | 6,3 KB (recibió las reglas de UX de la raíz) |
| `MEMORY.md` (memoria de Claude) | en cada vuelta | 7,5 KB | 3,3 KB |

Un KB son unos 280 tokens. Las herramientas de los conectores pesan poco:
se cargan diferidas, sólo con el nombre (~3.000 tokens en total). Lo que
más pesa es lo larga que se vuelve una sesión.

## Hábitos

- **Una sesión por frente, y corta.** Cuando un frente cambia de tema o la
  sesión ya lleva horas, cerrarla con lo pendiente escrito en
  `docs/pendientes.md` y abrir otra: arranca con el contexto chico.
- **Pedir lo concreto.** «Revisá el archivo X» cuesta menos que «revisá todo».
- **Sin agentes ni flujos de varios agentes** salvo que valga el costo:
  cada uno arranca de cero y vuelve a leer lo que la sesión ya sabía.
- **Modelo según la tarea**: el mejor para diseñar y revisar, uno más barato
  para lo mecánico.
- **Lo nuevo de un CLAUDE.md en una o dos líneas**; el caso, a
  `docs/lecciones.md`, y el detalle de las funciones, a
  `docs/funciones-y-base.md`.
- **La memoria de Claude**: cada línea de `MEMORY.md` es un gancho corto; el
  detalle va al archivo de cada memoria.

## Cómo medir

- Dentro de una sesión: escribir `/explain-usage` (o pedir «explicá mi
  uso»): muestra adónde se fueron los tokens de esa sesión.
- El tamaño de los archivos que se cargan solos:

```powershell
Get-ChildItem CLAUDE.md, supabase\CLAUDE.md, scripts\CLAUDE.md, src\CLAUDE.md | Select-Object Name, Length
```
