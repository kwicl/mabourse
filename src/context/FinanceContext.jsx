import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import * as api from '../services/sheetService';
import {
  KEY_BY_SHEET,
  applyOps,
  enqueue,
  loadCache,
  loadQueue,
  loadWealthLocal,
  loadWealthSynced,
  saveCache,
  saveQueue,
  saveWealthLocal,
  saveWealthSynced,
} from '../services/offlineStore';
import { setPassword } from '../config';
import { withVisual } from '../utils/categoryVisual';
import { canonicalCategory, dedupeCategories, withCanonicalCategory } from '../utils/categoryMerges';
import { assetFromTx, assetIdFor, investmentNote, isInvestmentCategory, natureOf, parseInvestmentNote, txIdOf } from '../utils/investments';
import { isValued, valueOf } from '../utils/wealth';
import { atMarketPrice } from '../utils/bourse';
import { useQuotes } from '../hooks/useQuotes';

const { SHEETS } = api;
const FinanceContext = createContext(null);


const EMPTY = { transactions: [], categories: [], budgets: [], accounts: [], assets: [], valuations: [] };
const WEALTH_SHEETS = [SHEETS.ASSETS, SHEETS.VALUATIONS];

/** Données de départ : dernier état connu (cache) + opérations encore en attente -> l'app s'ouvre même sans réseau. */
function initialState() {
  if (!api.isRemote()) return { data: EMPTY, queue: [], cached: false };
  const queue = loadQueue();
  const cache = loadCache();
  return { data: cache ? applyOps({ ...EMPTY, ...cache }, queue) : EMPTY, queue, cached: Boolean(cache) };
}

export function FinanceProvider({ children }) {
  const init = useRef(null);
  if (!init.current) init.current = initialState();

  const [data, setData] = useState(init.current.data);
  const [status, setStatus] = useState(init.current.cached ? 'ready' : 'loading'); // loading | ready | error | locked
  const [error, setError] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' && navigator.onLine === false);
  const [pending, setPending] = useState(init.current.queue.length);

  const dataRef = useRef(init.current.data);
  const queueRef = useRef(init.current.queue);
  const inflightRef = useRef(null);
  const flushingRef = useRef(false);
  // false : le script Google déployé ne connaît pas encore le patrimoine -> stockage sur l'appareil
  const wealthSyncRef = useRef(!api.isRemote() || loadWealthSynced());
  const [wealthSynced, setWealthSynced] = useState(wealthSyncRef.current);

  const commit = useCallback((next) => {
    dataRef.current = next;
    setData(next);
  }, []);

  const setQueue = useCallback((q) => {
    queueRef.current = q;
    saveQueue(q);
    setPending(q.length);
  }, []);

  /** Envoie les opérations en attente, dans l'ordre. S'arrête au premier échec réseau (réessai plus tard). */
  const flush = useCallback(async () => {
    if (flushingRef.current || !api.isRemote()) return;
    flushingRef.current = true;
    setSyncing(true);
    try {
      while (queueRef.current.length) {
        const op = queueRef.current[0];
        inflightRef.current = op.opId;
        try {
          if (op.action === 'create') await api.create(op.sheet, op.data);
          else if (op.action === 'update') await api.update(op.sheet, op.id, op.data);
          else await api.remove(op.sheet, op.id);
        } catch (e) {
          const alreadyGone = op.action === 'delete' && /introuvable/i.test(e.message);
          if (!alreadyGone) {
            if (e.code === 'unauthorized' || api.isRetryable(e)) throw e;
            // Refus définitif du serveur : on abandonne cette opération pour ne pas bloquer les suivantes
            setError(e.message);
          }
        }
        setQueue(queueRef.current.filter((q) => q.opId !== op.opId));
      }
      setOffline(false);
    } catch (e) {
      if (e.code === 'unauthorized') setStatus('locked');
      else setOffline(true);
      throw e;
    } finally {
      inflightRef.current = null;
      flushingRef.current = false;
      setSyncing(false);
    }
  }, [setQueue]);

  const refresh = useCallback(async () => {
    setSyncing(true);
    try {
      if (api.isRemote()) await flush().catch((e) => { if (e.code === 'unauthorized') throw e; });
      const all = await api.getAll();
      const fresh = {
        transactions: all[SHEETS.TRANSACTIONS] ?? [],
        categories: all[SHEETS.CATEGORIES] ?? [],
        budgets: all[SHEETS.BUDGETS] ?? [],
        accounts: all[SHEETS.ACCOUNTS] ?? [],
        assets: all[SHEETS.ASSETS] ?? [],
        valuations: all[SHEETS.VALUATIONS] ?? [],
      };
      if (api.isRemote()) {
        const serverHasWealth = SHEETS.ASSETS in all && SHEETS.VALUATIONS in all;
        const local = loadWealthLocal();
        if (!serverHasWealth) {
          fresh.assets = local.assets;
          fresh.valuations = local.valuations;
        } else if (local.assets.length || local.valuations.length) {
          // Script à jour : le patrimoine saisi sur l'appareil part vers Google Sheets
          let q = queueRef.current;
          [[SHEETS.ASSETS, local.assets], [SHEETS.VALUATIONS, local.valuations]].forEach(([sheet, rows]) =>
            rows.forEach((r) => {
              q = enqueue(q, { opId: api.uid(), sheet, ts: Date.now(), action: 'create', id: r.id, data: r }, inflightRef.current);
            }),
          );
          setQueue(q);
          saveWealthLocal({});
          setTimeout(() => flush().catch(() => {}), 0);
        }
        wealthSyncRef.current = serverHasWealth;
        saveWealthSynced(serverHasWealth);
        setWealthSynced(serverHasWealth);
      }
      if (api.isRemote()) saveCache(fresh);
      // Les opérations pas encore envoyées restent visibles par-dessus les données du serveur
      commit(applyOps(fresh, queueRef.current));
      setStatus('ready');
      setError(null);
      setOffline(false);
    } catch (e) {
      if (e.code === 'unauthorized') {
        setError(e.message);
        setStatus('locked');
      } else if (api.isRemote() && api.isRetryable(e)) {
        // Pas de réseau : on continue avec les données locales, la synchro reprendra toute seule
        setOffline(true);
        setStatus((s) => (s === 'loading' || s === 'locked' ? (loadCache() || dataRef.current.transactions.length ? 'ready' : 'error') : s));
        if (!loadCache()) setError(e.message);
      } else {
        setError(e.message);
        setStatus((s) => (s === 'loading' || s === 'locked' ? 'error' : s));
      }
    } finally {
      setSyncing(false);
    }
  }, [commit, flush, setQueue]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Reprise automatique : retour du réseau, retour sur l'app, et réessai périodique s'il reste des opérations
  useEffect(() => {
    if (!api.isRemote()) return undefined;
    const onOnline = () => refresh();
    const onOffline = () => setOffline(true);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && queueRef.current.length) flush().catch(() => {});
    };
    const timer = setInterval(() => {
      if (queueRef.current.length && navigator.onLine !== false) flush().catch(() => {});
    }, 30000);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh, flush]);

  // Gardien Vercel : enregistre le mot de passe sur l'appareil puis recharge.
  const unlock = useCallback(
    (password) => {
      setPassword(password);
      return refresh();
    },
    [refresh],
  );
  const lock = useCallback(() => {
    setPassword('');
    setStatus('locked');
    setError(null);
  }, []);

  // Réimporte "Feuille 1" dans Transactions, puis recharge les données.
  const [importing, setImporting] = useState(false);
  const syncSource = useCallback(async () => {
    setImporting(true);
    try {
      const msg = await api.syncSource();
      await refresh();
      return msg;
    } finally {
      setImporting(false);
    }
  }, [refresh]);

  // Mode local (sans Google Sheets) : mise à jour optimiste puis écriture ; rollback en cas d'échec.
  const mutateLocal = useCallback(
    async (sheet, optimistic, request) => {
      const key = KEY_BY_SHEET[sheet];
      const snapshot = dataRef.current[key];
      commit({ ...dataRef.current, [key]: optimistic(snapshot) });
      try {
        return await request();
      } catch (e) {
        commit({ ...dataRef.current, [key]: snapshot });
        setError(e.message);
        throw e;
      }
    },
    [commit],
  );

  // Mode Google Sheets : saisie toujours immédiate (hors-ligne compris), envoi en arrière-plan via la file d'attente.
  const mutateQueued = useCallback(
    (sheet, optimistic, op) => {
      const key = KEY_BY_SHEET[sheet];
      const next = { ...dataRef.current, [key]: optimistic(dataRef.current[key]) };
      commit(next);
      saveCache(next);
      setQueue(enqueue(queueRef.current, { opId: api.uid(), sheet, ts: Date.now(), ...op }, inflightRef.current));
      if (navigator.onLine !== false) flush().catch(() => {});
      return Promise.resolve(op.data);
    },
    [commit, flush, setQueue],
  );

  // Patrimoine pas encore synchronisable : écrit sur l'appareil (cache + stockage dédié)
  const mutateWealthLocal = useCallback(
    (sheet, optimistic, result) => {
      const key = KEY_BY_SHEET[sheet];
      const next = { ...dataRef.current, [key]: optimistic(dataRef.current[key] ?? []) };
      commit(next);
      saveCache(next);
      saveWealthLocal(next);
      return Promise.resolve(result);
    },
    [commit],
  );

  const crud = useCallback(
    (sheet) => {
      const deviceOnly = () => api.isRemote() && !wealthSyncRef.current && WEALTH_SHEETS.includes(sheet);
      return {
      add: async (row) => {
        const full = { id: api.uid(), ...row };
        if (sheet === SHEETS.TRANSACTIONS && !full.createdAt) full.createdAt = new Date().toISOString();
        // Ligne au même id (valeur du jour d'un actif) : remplacée, jamais dupliquée
        const upsert = (rows = []) => (rows.some((r) => r.id === full.id) ? rows.map((r) => (r.id === full.id ? { ...r, ...full } : r)) : [...rows, full]);
        if (deviceOnly()) return mutateWealthLocal(sheet, upsert, full);
        if (!api.isRemote()) return mutateLocal(sheet, (rows) => [...rows, full], () => api.create(sheet, full));
        return mutateQueued(sheet, upsert, { action: 'create', id: full.id, data: full });
      },
      update: (id, patch) => {
        const opt = (rows = []) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r));
        if (deviceOnly()) return mutateWealthLocal(sheet, opt, patch);
        if (!api.isRemote()) return mutateLocal(sheet, opt, () => api.update(sheet, id, patch));
        return mutateQueued(sheet, opt, { action: 'update', id, data: patch });
      },
      remove: (id) => {
        const opt = (rows = []) => rows.filter((r) => r.id !== id);
        if (deviceOnly()) return mutateWealthLocal(sheet, opt, { id, deleted: true });
        if (!api.isRemote()) return mutateLocal(sheet, opt, () => api.remove(sheet, id));
        return mutateQueued(sheet, opt, { action: 'delete', id, data: {} });
      },
      };
    },
    [mutateLocal, mutateQueued, mutateWealthLocal],
  );

  // Icône + couleur de chaque catégorie déduites de son nom (src/utils/categoryVisual.js) ;
  // catégories en double regroupées sous la catégorie retenue (src/utils/categoryMerges.js)
  const categories = useMemo(() => dedupeCategories(data.categories).map(withVisual), [data.categories]);
  // Biens : onglet Patrimoine (s'il est synchronisé) + investissements décrits dans les lignes de
  // dépense « Investissement · … » du Google Sheet, communs à tous les appareils. La ligne du Sheet
  // fait foi pour le nom, la nature, la quantité, le prix et la valorisation.
  // Actions cotées à Casablanca : valorisées au dernier cours connu.
  const bourse = useQuotes();
  const assets = useMemo(() => {
    const base = data.assets ?? [];
    const fromSheet = new Map();
    for (const t of data.transactions) {
      if (t.type !== 'expense') continue;
      const parsed = parseInvestmentNote(t.note);
      if (parsed) fromSheet.set(assetIdFor(t.id), assetFromTx(t, parsed));
    }
    const known = new Set(base.map((a) => a.id));
    const merged = base.map((a) => {
      const d = fromSheet.get(a.id);
      if (!d) return a;
      const { kind, subtype, name, quantity, cost, price, date } = d;
      return { ...a, kind, subtype, name, quantity, cost, price, date };
    });
    return [...merged, ...[...fromSheet.values()].filter((a) => !known.has(a.id))].map((a) => atMarketPrice(a, bourse.quotes));
  }, [data.assets, data.transactions, bourse.quotes]);

  // Investissement (catégorie Investissement, ou achat suivi dans le patrimoine) : retiré des dépenses
  const transactions = useMemo(() => {
    const investCats = new Set(categories.filter((c) => c.type === 'expense' && isInvestmentCategory(c)).map((c) => c.id));
    const tracked = new Set(assets.map((a) => a.id));
    return data.transactions.map((raw) => {
      const t = withCanonicalCategory(raw);
      const invest = t.type === 'expense' && (investCats.has(t.categoryId) || tracked.has(assetIdFor(t.id)));
      return invest ? { ...t, invest: true } : t;
    });
  }, [data.transactions, assets, categories]);
  const budgets = useMemo(
    () => data.budgets.map((b) => {
      const id = canonicalCategory(b.categoryId);
      return id === b.categoryId ? b : { ...b, categoryId: id };
    }),
    [data.budgets],
  );

  /**
   * Enregistre un bien du patrimoine et, s'il vient d'une dépense, réécrit la note de sa ligne dans le
   * Google Sheet (« Investissement · … ») : la saisie est ainsi visible sur tous les appareils.
   */
  const saveAsset = useCallback(
    async (next) => {
      const { fromTx, ...row } = next;
      const assetsApi = crud(SHEETS.ASSETS);
      if ((dataRef.current.assets ?? []).some((a) => a.id === row.id)) await assetsApi.update(row.id, row);
      else await assetsApi.add(row);
      const txId = txIdOf(row);
      const t = txId && dataRef.current.transactions.find((x) => x.id === txId);
      if (!t) return;
      const note = investmentNote({ nature: natureOf(row), name: row.name, quantity: row.quantity, real: isValued(row) ? valueOf(row) : '' });
      if (note !== t.note) await crud(SHEETS.TRANSACTIONS).update(t.id, { note });
    },
    [crud],
  );
  const removeAsset = useCallback(
    async (asset) => {
      if ((dataRef.current.assets ?? []).some((a) => a.id === asset.id)) await crud(SHEETS.ASSETS).remove(asset.id);
      for (const v of (dataRef.current.valuations ?? []).filter((x) => x.assetId === asset.id)) await crud(SHEETS.VALUATIONS).remove(v.id);
    },
    [crud],
  );

  const value = useMemo(
    () => ({
      ...data,
      assets,
      bourse,
      categories,
      investApi: { save: saveAsset, remove: removeAsset },
      transactions,
      budgets,
      status,
      error,
      syncing,
      online: !offline,
      pending,
      flush,
      remote: api.isRemote(),
      proxy: api.usesProxy(),
      unlock,
      lock,
      refresh,
      syncSource,
      importing,
      tx: crud(SHEETS.TRANSACTIONS),
      budgetsApi: crud(SHEETS.BUDGETS),
      categoriesApi: crud(SHEETS.CATEGORIES),
      accountsApi: crud(SHEETS.ACCOUNTS),
      assetsApi: crud(SHEETS.ASSETS),
      valuationsApi: crud(SHEETS.VALUATIONS),
      /** false : patrimoine gardé sur l'appareil en attendant le script Google à jour */
      wealthSynced,
      // Une même catégorie peut exister en dépense et en revenu : le type départage
      categoryById: (rawId, type) => {
        const id = canonicalCategory(rawId);
        return categories.find((c) => c.id === id && (!type || c.type === type)) ?? categories.find((c) => c.id === id);
      },
      accountById: (id) => data.accounts.find((a) => a.id === id),
    }),
    [data, bourse, assets, saveAsset, removeAsset, categories, transactions, budgets, status, error, syncing, offline, pending, flush, refresh, syncSource, importing, unlock, lock, crud, wealthSynced],
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance doit être utilisé dans <FinanceProvider>');
  return ctx;
}
