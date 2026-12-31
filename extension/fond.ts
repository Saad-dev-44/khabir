/// <reference path="./chrome.d.ts" />
import { armoire, prochain } from "./armoire";

/** Le réveil : à l'heure dite, il ouvre la page de travail, qui refait la tâche. */
async function regler() {
  await chrome.alarms.clearAll();
  for (const g of await armoire.lire()) if (g.heure) await chrome.alarms.create(g.id, { when: prochain(g.heure) });
}
chrome.action.onClicked.addListener((t) => { void chrome.sidePanel.open({ windowId: t.windowId }); });
chrome.runtime.onInstalled.addListener(() => { void regler(); });
chrome.storage.onChanged.addListener(() => { void regler(); });
chrome.alarms.onAlarm.addListener((a) => {
  void (async () => {
    const g = (await armoire.lire()).find((x) => x.id === a.name);
    if (!g?.heure) return;
    await chrome.alarms.create(g.id, { when: prochain(g.heure) });
    await chrome.tabs.create({ url: chrome.runtime.getURL(`panneau.html?faire=${encodeURIComponent(g.id)}`), active: true });
  })();
});
