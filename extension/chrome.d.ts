/** Le peu de l'API de Chrome dont l'extension se sert. */
declare namespace chrome {
  interface Evenement<A extends unknown[]> { addListener(f: (...a: A) => void): void; removeListener(f: (...a: A) => void): void }
  namespace tabs {
    interface Tab { id?: number; windowId: number; url?: string; title?: string; status?: string }
    function get(id: number): Promise<Tab>;
    function query(q: { active?: boolean; lastFocusedWindow?: boolean; currentWindow?: boolean }): Promise<Tab[]>;
    function create(o: { url: string; active?: boolean }): Promise<Tab>;
    function update(id: number, o: { url?: string; active?: boolean }): Promise<Tab>;
    function reload(id: number): Promise<void>;
    const onUpdated: Evenement<[number, { status?: string }, Tab]>;
    const onActivated: Evenement<[{ tabId: number }]>;
  }
  namespace scripting { function executeScript<A extends unknown[], R>(o: { target: { tabId: number }; files?: string[]; func?: (...a: A) => R; args?: A }): Promise<{ result?: Awaited<R> }[]> }
  namespace runtime { const id: string; function sendMessage(m: unknown): Promise<unknown>; function getURL(p: string): string; const onMessage: Evenement<[unknown, { id?: string; tab?: tabs.Tab }]>; const onInstalled: Evenement<[]>; const onStartup: Evenement<[]> }
  namespace permissions { function request(p: { origins: string[] }): Promise<boolean>; function contains(p: { origins: string[] }): Promise<boolean> }
  namespace storage { const local: { get(c: string): Promise<Record<string, unknown>>; set(v: Record<string, unknown>): Promise<void> }; const onChanged: Evenement<[Record<string, unknown>, string]> }
  namespace alarms { interface Alarm { name: string } function create(n: string, o: { when: number }): Promise<void>; function clearAll(): Promise<boolean>; const onAlarm: Evenement<[Alarm]> }
  namespace action { const onClicked: Evenement<[tabs.Tab]> }
  namespace sidePanel { function open(o: { windowId: number }): Promise<void> }
}
