/**
 * Catégories saisies en double, regroupées dans l'app sous une seule catégorie.
 * Le Google Sheet n'est pas modifié : les opérations gardent leur catégorie d'origine,
 * l'app les compte et les affiche sous la catégorie retenue (même après un réimport de « Feuille 1 »).
 * Clé : type de catégorie ; puis id en double -> id retenu.
 */
export const CATEGORY_MERGES = {
  expense: {
    'villa-camelia-icl': 'villa-tamesna',
    'villa-camelia-ici': 'villa-tamesna',
  },
};

/** Id retenu pour une catégorie (lui-même s'il n'est pas un doublon). */
export const canonicalCategory = (id, type) => CATEGORY_MERGES[type]?.[id] ?? id;

/** true si la catégorie est un doublon regroupé ailleurs. */
export const isMergedAway = (cat) => Boolean(CATEGORY_MERGES[cat?.type]?.[cat?.id]);

/** Opération rattachée à la catégorie retenue. */
export function withCanonicalCategory(t) {
  const id = canonicalCategory(t.categoryId, t.type);
  return id === t.categoryId ? t : { ...t, categoryId: id };
}
