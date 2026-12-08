/*
 * Plugin Vite : charge packs/*.yaml, les valide et les expose dans le module
 * virtuel `virtual:typeops-content`. Un pack invalide fait échouer le build
 * (et affiche l'overlay d'erreur en dev). Ajouter un fichier suffit à ajouter un pack.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { Plugin, ViteDevServer } from 'vite';
import { validateContent, type SourceFile } from './schema.ts';

const VIRTUAL_ID = 'virtual:typeops-content';
const RESOLVED_ID = '\0' + VIRTUAL_ID;

export function readContentDir(dir: string): SourceFile[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /\.ya?ml$/.test(f))
    .map((f) => ({ path: path.join(path.basename(dir), f), text: fs.readFileSync(path.join(dir, f), 'utf8') }));
}

export function typeopsContent(opts: { dir: string }): Plugin {
  let dir = '';
  const isContent = (file: string) => !!dir && path.dirname(path.resolve(file)) === dir && /\.ya?ml$/.test(file);

  return {
    name: 'typeops-content',
    configResolved(config) {
      dir = path.resolve(config.root, opts.dir);
    },
    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : undefined;
    },
    load(id) {
      if (id !== RESOLVED_ID) return;
      const files = readContentDir(dir);
      for (const f of files) this.addWatchFile(path.join(dir, path.basename(f.path)));
      // Lève une ContentError : le build échoue avec la liste des problèmes.
      const content = validateContent(files);
      return `export const packs = ${JSON.stringify(content.packs)};\nexport const dictionary = ${JSON.stringify(content.dictionary)};\n`;
    },
    configureServer(server: ViteDevServer) {
      server.watcher.add(dir);
      const reload = (file: string) => {
        if (!isContent(file)) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED_ID);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('add', reload);
      server.watcher.on('unlink', reload);
      server.watcher.on('change', reload);
    },
  };
}
