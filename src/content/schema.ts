/*
 * Schéma et validation des packs YAML (section 8).
 * Pur (pas de fs) : utilisé par le plugin Vite au build et par les tests.
 */

import { z } from 'zod';
import { parse as parseYaml, YAMLParseError } from 'yaml';
import type { Pack } from '../engine/types';

export const MIN_ITEMS = 8;
export const MAX_ITEMS = 20;
export const MAX_COMMAND_LENGTH = 90;

/** Caractères interdits dans une commande, avec l'explication affichée. */
const FORBIDDEN: [RegExp, string][] = [
  [/\t/, 'tabulation'],
  [/[‘’‚‛]/, 'apostrophe typographique (’ ‘), utiliser \''],
  [/[“”„‟«»]/, 'guillemet typographique (“ ” « »), utiliser "'],
  [/[   ]/, 'espace insécable'],
  [/[\r\n]/, 'saut de ligne'],
  [/[–—]/, 'tiret typographique (– —), utiliser -'],
  [/…/, 'points de suspension typographiques (…), utiliser ...'],
];

const commandSchema = z.string().superRefine((c, ctx) => {
  if (!c.length) ctx.addIssue({ code: 'custom', message: 'commande vide' });
  if (c !== c.trim()) ctx.addIssue({ code: 'custom', message: 'espace en début ou fin de commande' });
  if (c.length > MAX_COMMAND_LENGTH)
    ctx.addIssue({ code: 'custom', message: `${c.length} caractères, maximum ${MAX_COMMAND_LENGTH}` });
  for (const [re, what] of FORBIDDEN) if (re.test(c)) ctx.addIssue({ code: 'custom', message: `contient : ${what}` });
});

const itemSchema = z.strictObject({
  c: commandSchema,
  e: z.string().trim().min(1, 'explication vide (retirer « e » ou la remplir)').optional(),
});

const idSchema = z.string().regex(/^[a-z0-9][a-z0-9_-]*$/, 'id en minuscules, chiffres, - ou _');

const lessonSchema = z.strictObject({
  id: idSchema,
  title: z.string().trim().min(1, 'titre vide'),
  items: z
    .array(itemSchema)
    .min(MIN_ITEMS, `il faut entre ${MIN_ITEMS} et ${MAX_ITEMS} lignes par leçon`)
    .max(MAX_ITEMS, `il faut entre ${MIN_ITEMS} et ${MAX_ITEMS} lignes par leçon`),
});

export const packSchema = z.strictObject({
  id: idSchema,
  name: z.string().trim().min(1, 'nom vide'),
  prompt: z.string().min(1, 'prompt vide'),
  order: z.number().int().optional(),
  defaultInMix: z.boolean().optional(),
  lessons: z.array(lessonSchema).min(1, 'au moins une leçon'),
});

export const dictionarySchema = z.record(
  z.string(),
  z.array(z.string().regex(/^\p{Ll}+$/u, 'mot en minuscules, sans espace ni symbole')),
);

export interface SourceFile {
  /** Chemin affiché dans les messages (ex. packs/rocky.yaml). */
  path: string;
  text: string;
}

export interface Content {
  packs: Pack[];
  dictionary: string[];
}

export class ContentError extends Error {
  constructor(readonly issues: string[]) {
    super(`Packs invalides (${issues.length} problème${issues.length > 1 ? 's' : ''}) :\n` + issues.map((i) => '  - ' + i).join('\n'));
    this.name = 'ContentError';
  }
}

/** Chemin lisible d'une erreur zod : lessons[1].items[3].c, en ajoutant l'id de leçon. */
function where(data: unknown, path: PropertyKey[]): string {
  let out = '';
  let cur: unknown = data;
  for (const k of path) {
    out += typeof k === 'number' ? `[${k}]` : (out ? '.' : '') + String(k);
    cur = cur && typeof cur === 'object' ? (cur as Record<PropertyKey, unknown>)[k] : undefined;
    if (typeof k === 'number' && cur && typeof cur === 'object' && 'id' in cur && typeof cur.id === 'string')
      out += `(${cur.id})`;
  }
  return out || '(racine)';
}

export const isDictionaryFile = (path: string) => /(^|\/)_dictionary\.ya?ml$/.test(path);
export const isPackFile = (path: string) => /\.ya?ml$/.test(path) && !/(^|\/)_[^/]*$/.test(path);

/**
 * Valide tous les fichiers : un pack par fichier, `_dictionary.yaml` à part,
 * les autres fichiers préfixés par `_` sont ignorés.
 * Lève une ContentError listant tous les problèmes trouvés.
 */
export function validateContent(files: readonly SourceFile[]): Content {
  const issues: string[] = [];
  const packs: Pack[] = [];
  const words = new Set<string>();
  const packIds = new Map<string, string>();
  const lessonIds = new Map<string, string>();

  for (const f of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
    if (!isDictionaryFile(f.path) && !isPackFile(f.path)) continue;
    let data: unknown;
    try {
      data = parseYaml(f.text, { prettyErrors: true, uniqueKeys: true });
    } catch (e) {
      const msg = e instanceof YAMLParseError ? e.message.split('\n')[0] : String(e);
      issues.push(`${f.path} : YAML illisible : ${msg}`);
      continue;
    }

    if (isDictionaryFile(f.path)) {
      const r = dictionarySchema.safeParse(data);
      if (!r.success) {
        for (const i of r.error.issues) issues.push(`${f.path} → ${where(data, i.path)} : ${i.message}`);
      } else for (const list of Object.values(r.data)) for (const w of list) words.add(w);
      continue;
    }

    const r = packSchema.safeParse(data);
    if (!r.success) {
      for (const i of r.error.issues) issues.push(`${f.path} → ${where(data, i.path)} : ${i.message}`);
      continue;
    }
    const p = r.data;
    const dupPack = packIds.get(p.id);
    if (dupPack) issues.push(`${f.path} : id de pack « ${p.id} » déjà utilisé dans ${dupPack}`);
    packIds.set(p.id, f.path);
    for (const l of p.lessons) {
      const dup = lessonIds.get(l.id);
      if (dup) issues.push(`${f.path} : id de leçon « ${l.id} » déjà utilisé dans ${dup}`);
      lessonIds.set(l.id, f.path);
    }
    packs.push(p);
  }

  if (issues.length) throw new ContentError(issues);
  packs.sort((a, b) => (a.order ?? 1000) - (b.order ?? 1000) || a.id.localeCompare(b.id));
  return { packs, dictionary: [...words] };
}
