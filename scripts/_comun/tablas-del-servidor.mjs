// Tablas que sólo usa el servidor: con RLS y sin políticas a propósito (166 y 167).
// Fichas, aserciones y consumo no se muestran en ninguna pantalla. Valen sólo mientras
// ni anon ni authenticated tengan un permiso sobre ellas: si alguien las abre, el
// control vuelve a fallar. Una tabla nueva sin políticas sigue siendo una falla.
//
// La comparten auditar-seguridad.mjs (la base real) y probar-linea-base.mjs (cada PR).
export const SOLO_DEL_SERVIDOR = ["api_fichas", "api_aserciones", "api_consumo"];
