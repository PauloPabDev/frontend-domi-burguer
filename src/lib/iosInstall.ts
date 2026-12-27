/**
 * ¿Este navegador de iPhone o iPad trae «Agregar a Inicio» en su menú Compartir?
 * Safari, Chrome, Firefox y Edge sí. Los navegadores que abren Instagram, Facebook o TikTok
 * dentro de su propia app no: se reconocen porque no llevan «Safari/» o se nombran a sí mismos.
 */
export function canAddToHomeScreen(userAgent: string): boolean {
  return /Safari\//.test(userAgent) && !/Instagram|FBAN|FBAV|GSA\//.test(userAgent);
}
