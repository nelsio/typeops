import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ContentError, validateContent } from '../src/content/schema';
import { readContentDir } from '../src/content/vite-plugin';

const PACKS_DIR = path.resolve(__dirname, '../packs');

const items = (n: number, c = (i: number) => `echo ${i}`) =>
  Array.from({ length: n }, (_, i) => `      - c: ${JSON.stringify(c(i))}\n        e: Ligne ${i}`).join('\n');

const pack = (id: string, body = items(8), lessonId = `${id}-1`) => `id: ${id}
name: Pack ${id}
prompt: "$"
lessons:
  - id: ${lessonId}
    title: Leçon
    items:
${body}
`;

function errorsOf(files: { path: string; text: string }[]): string[] {
  try {
    validateContent(files);
  } catch (e) {
    if (e instanceof ContentError) return e.issues;
    throw e;
  }
  return [];
}

describe('packs du dépôt', () => {
  const content = validateContent(readContentDir(PACKS_DIR));

  it('sont tous valides', () => {
    expect(content.packs.length).toBeGreaterThanOrEqual(13);
  });

  it('au moins 30 commandes par pack', () => {
    const short = content.packs
      .map((p) => ({ id: p.id, n: p.lessons.reduce((s, l) => s + l.items.length, 0) }))
      .filter((p) => p.n < 30);
    expect(short).toEqual([]);
  });

  it('dans l’ordre du prototype', () => {
    expect(content.packs.map((p) => p.id)).toEqual([
      'rocky', 'kitty', 'k8s', 'git', 'podman', 'bash', 'ansible', 'proxmox', 'salt', 'rez', 'zsh', 'ps', 'fr',
    ]);
  });

  it('reprennent le contenu du prototype à l’identique', () => {
    const all = content.packs.flatMap((p) => p.lessons.flatMap((l) => l.items.map((i) => i.c)));
    expect(all).toContain('mv $f ${f:r}.bak');
    expect(all).toContain('echo ${(U)USER}');
    expect(all).toContain('git lfs track "*.exr"');
    expect(all).toContain('Get-ChildItem \\\\nas01\\projects -Recurse -Filter *.ma');
    expect(all).toContain("kubectl get pod -o jsonpath='{.items[*].metadata.name}'");
    expect(content.packs.find((p) => p.id === 'ps')!.prompt).toBe('PS C:\\>');
  });

  it('chargent le dictionnaire', () => {
    expect(content.dictionary).toContain('disks');
    expect(content.dictionary).toContain('pillar');
    expect(content.dictionary.length).toBeGreaterThan(400);
  });
});

describe('validation', () => {
  it('ajouter un fichier ajoute un pack (pas de code à changer)', () => {
    const c = validateContent([
      { path: 'packs/rocky.yaml', text: pack('rocky') },
      { path: 'packs/terraform.yaml', text: pack('terraform', items(8, (i) => `terraform plan -out=p${i}`)) },
    ]);
    expect(c.packs.map((p) => p.id)).toEqual(['rocky', 'terraform']);
  });

  it('8 à 20 items par leçon', () => {
    expect(errorsOf([{ path: 'packs/a.yaml', text: pack('a', items(7)) }])[0]).toMatch(
      /packs\/a\.yaml → lessons\[0\]\(a-1\)\.items : il faut entre 8 et 20 lignes/,
    );
    expect(errorsOf([{ path: 'packs/a.yaml', text: pack('a', items(21)) }])).toHaveLength(1);
    expect(errorsOf([{ path: 'packs/a.yaml', text: pack('a', items(20)) }])).toHaveLength(0);
  });

  it('commande ≤ 90 caractères', () => {
    const e = errorsOf([{ path: 'packs/a.yaml', text: pack('a', items(8, (i) => (i === 2 ? 'x'.repeat(91) : 'ls'))) }]);
    expect(e).toEqual(['packs/a.yaml → lessons[0](a-1).items[2].c : 91 caractères, maximum 90']);
  });

  it.each([
    ['tabulation', 'ls\t-l'],
    ['guillemet typographique', 'echo “ok”'],
    ['apostrophe typographique', 'echo l’ok'],
    ['espace insécable', 'ls\u00a0-l'],
  ])('refuse : %s', (what, c) => {
    const e = errorsOf([{ path: 'packs/a.yaml', text: pack('a', items(8, (i) => (i === 0 ? c : 'ls'))) }]);
    expect(e[0]).toContain(what);
  });

  it('ids uniques (packs et leçons)', () => {
    const e = errorsOf([
      { path: 'packs/a.yaml', text: pack('a') },
      { path: 'packs/b.yaml', text: pack('a', items(8), 'a-1') },
    ]);
    expect(e).toEqual([
      'packs/b.yaml : id de pack « a » déjà utilisé dans packs/a.yaml',
      'packs/b.yaml : id de leçon « a-1 » déjà utilisé dans packs/a.yaml',
    ]);
  });

  it('YAML illisible, champ inconnu, champ manquant', () => {
    expect(errorsOf([{ path: 'packs/a.yaml', text: 'id: [' }])[0]).toMatch(/packs\/a\.yaml : YAML illisible/);
    expect(errorsOf([{ path: 'packs/a.yaml', text: pack('a').replace('name:', 'nom:') }]).join('\n')).toMatch(/name/);
  });

  it('message d’erreur global lisible', () => {
    try {
      validateContent([{ path: 'packs/a.yaml', text: pack('a', items(3)) }]);
      expect.unreachable();
    } catch (e) {
      expect((e as Error).message).toMatch(/^Packs invalides \(1 problème\) :\n  - packs\/a\.yaml/);
    }
  });

  it('dictionnaire : minuscules sans espace', () => {
    const e = errorsOf([{ path: 'packs/_dictionary.yaml', text: 'fr:\n  - bonjour\n  - Paris\n  - deux mots\n' }]);
    expect(e).toHaveLength(2);
  });

  it('les autres fichiers préfixés par _ sont ignorés', () => {
    expect(validateContent([{ path: 'packs/_brouillon.yaml', text: 'n importe: [quoi' }]).packs).toEqual([]);
  });
});
