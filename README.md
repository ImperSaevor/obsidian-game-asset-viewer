# Game Assets Viewer

Plugin Obsidian pour lier des projets de jeu externes (Godot, Unity, Unreal) et prévisualiser images, textures, modèles 3D, sons et vidéos directement dans vos notes.

**Desktop uniquement** — nécessite l'accès au système de fichiers local.

## Fonctionnalités

- **Projets liés** : montez des dossiers de projet avec type de moteur (Godot, Unity, Unreal, générique)
- **Navigateur d'assets** : arbre paresseux + recherche par nom de fichier + **glisser-déposer** vers les notes
- **Chemins multiples** : un chemin par ordinateur (PC fixe, portable, lecteurs réseau)
- **Viewer intégré** : images, textures 2D (grille spritesheet), vidéo, audio, modèles 3D (GLB, GLTF, OBJ, STL, FBX)
- **Embeds markdown** : blocs `game-asset` redimensionnables dans les notes
- **Ouverture externe** :
  - Moteur du projet (selon le lien du projet)
  - Outils tiers par extension (Blender, GIMP…)
- **Viewer 3D** : éclairage, matériaux modèle/base, contrôles caméra, fond transparent

## Installation

1. Clonez ou copiez ce dossier dans `Vault/.obsidian/plugins/obsidian-assets-viewer/`
2. `npm install`
3. `npm run build`
4. Activez le plugin dans Obsidian → Paramètres → Plugins communautaires

Développement : `npm run dev` puis rechargez Obsidian (`Ctrl+R`).

## Configuration

### Projets

Paramètres → **Game Assets Viewer** → **Projets liés** : ajoutez ou modifiez un dossier de projet et son moteur. Utilisez **Ajouter un chemin** pour configurer la racine du projet sur chaque machine (le premier dossier existant est utilisé automatiquement).

### Moteurs de jeu

Configurez l'exécutable par type de moteur. Placeholders dans les arguments :

| Placeholder | Signification |
|---|---|
| `{project}` | Racine du projet (ou fichier `.uproject` pour Unreal) |
| `{file}` | Chemin absolu du fichier sélectionné |

Arguments par défaut :

- **Godot** : `--path "{project}" --editor "{file}"`
- **Unity** : `-projectPath "{project}"`
- **Unreal** : `"{project}"` (résout automatiquement le `.uproject`)
- **Autre** : `"{file}"`

### Outils externes

Associez Blender, GIMP, Audacity, etc. à des extensions de fichiers.

## Syntaxe d'embed

````markdown
```game-asset
project: MonJeu
path: assets/models/hero.glb
width: 480
height: 320
```
````

- `project` : nom du projet lié (tel qu'affiché dans Obsidian)
- `path` : chemin relatif depuis la racine du projet
- `width` / `height` : optionnels, persistés au redimensionnement (éditeur actif)

**Commandes** (palette `Ctrl+P`) :

- Ouvrir le navigateur de projets
- Insérer un embed d'asset de jeu
- Ouvrir l'asset dans le moteur du projet
- Actualiser les projets liés

## Formats supportés

### Prévisualisation intégrée

| Type | Extensions |
|---|---|
| Image | png, jpg, jpeg, gif, webp, bmp, svg, ico, tga |
| Texture 2D | png, jpg, jpeg, webp, tga |
| Vidéo | mp4, webm, mov, avi, mkv, ogv, m4v |
| Audio | mp3, wav, ogg, flac, aac, m4a, opus |
| Modèle 3D | glb, gltf, obj, stl, fbx |

### Externe seulement (visible dans le navigateur)

`blend`, `dae`, `psd`, `dds`, `ktx`, `ktx2`, `xcf` — ouvrez via un outil configuré.

## Structure

```
main.ts                 Point d'entrée
src/
  views/                Navigateur + viewer
  renderers/            Rendu image/vidéo/audio/3D
  embedProcessor.ts     Blocs markdown game-asset
  externalApps.ts       Lanceurs moteurs et outils
  projectManager.ts     Résolution des assets
```

Le viewer 3D (Three.js) est inclus dans `main.js` à la compilation.

## Tests

```bash
npm test
```

## Licence

MIT
