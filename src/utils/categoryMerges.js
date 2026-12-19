/**
 * Catégories saisies en double, regroupées sous une seule catégorie.
 * L'app les regroupe à la lecture (même avant que le Google Sheet soit corrigé, et après un
 * réimport de « Feuille 1 ») ; la fonction fusionnerCategories() de google-apps-script/Code.gs
 * applique la même liste au Sheet (noms et ids de catégorie uniquement, jamais les montants).
 * Garder les deux listes identiques.
 *
 * Chaque groupe vaut pour les dépenses et les revenus : id retenu (slug du nom), nom affiché, ids fusionnés.
 */
export const CATEGORY_GROUPS = [
  { id: 'appartements-kenitra', name: 'Appartements Kenitra', from: ['appartements-kenitra-icl', 'appartements-kenitra-ici', 'appartement-kenitra', 'appartement'] },
  { id: 'appartement-casa', name: 'Appartement Casa', from: ['appartement-casa-icl'] },
  { id: 'maison-et-frais-de-services', name: 'Maison et frais de services', from: ['maison-et-frais-de-service', 'entretien-maison'] },
  { id: 'investissement', name: 'Investissement', from: ['investissement-icl', 'investissement-lot-sahel-icl', 'icl-sahel-87'] },
  { id: 'vetements', name: 'Vêtements', from: ['vetements-et-habillement'] },
  { id: 'villa-tamesna', name: 'villa tamesna', from: ['villa-camelia-icl', 'villa-camelia-ici'] },
  { id: 'deplacement-de-travail', name: 'Déplacement de travail', from: ['deplacement'] },
];

const MERGES = new Map(CATEGORY_GROUPS.flatMap((g) => g.from.map((f) => [f, g.id])));
const GROUP_BY_ID = new Map(CATEGORY_GROUPS.map((g) => [g.id, g]));

/** Id retenu pour une catégorie (lui-même s'il n'est pas un doublon). */
export const canonicalCategory = (id) => MERGES.get(id) ?? id;

/** true si la catégorie est un doublon regroupé ailleurs. */
export const isMergedAway = (cat) => MERGES.has(cat?.id);

/** Opération rattachée à la catégorie retenue. */
export function withCanonicalCategory(t) {
  const id = canonicalCategory(t.categoryId);
  return id === t.categoryId ? t : { ...t, categoryId: id };
}

/**
 * Liste des catégories sans doublons : doublons retirés, catégorie retenue renommée,
 * et créée si elle n'existe pas encore pour ce type (Sheet pas encore corrigé).
 */
export function dedupeCategories(cats) {
  const out = [];
  const seen = new Set();
  for (const c of cats) {
    const id = canonicalCategory(c.id);
    const key = `${c.type}:${id}`;
    if (seen.has(key)) continue;
    // Catégorie retenue : celle du Sheet si elle existe, sinon la première de son groupe
    const own = id === c.id ? c : cats.find((x) => x.type === c.type && x.id === id) ?? { ...c, id };
    seen.add(key);
    const g = GROUP_BY_ID.get(id);
    out.push(g ? { ...own, name: g.name } : own);
  }
  return out;
}
