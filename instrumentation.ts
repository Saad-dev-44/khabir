/** Au démarrage du serveur : surveiller l'heure des flows quotidiens. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { actif } = await import("./lib/navigateur/garde");
  if (actif()) (await import("./lib/navigateur/service")).service().veiller();
}
