const fs = require('fs');
const path = require('path');

const PACKAGE = 'lucide-react-native';

/** Icon name -> file, read from the package's own index. */
function readIcons() {
  const index = fs.readFileSync(
    path.join(path.dirname(require.resolve(PACKAGE)), '../esm', `${PACKAGE}.mjs`),
    'utf8',
  );
  const icons = new Map();
  for (const [, names, file] of index.matchAll(/export \{([^}]*)\} from '\.\/icons\/([\w-]+)\.mjs'/g)) {
    for (const [, name] of names.matchAll(/default as (\w+)/g)) icons.set(name, file);
  }
  if (icons.size === 0) throw new Error(`${PACKAGE}: its index has a new layout, update babel-plugin-single-icons.js`);
  return icons;
}

/**
 * `import { Bell } from 'lucide-react-native'` makes the app load all of the package's 2,200 files
 * every time it starts. Load only the icons a file uses.
 */
module.exports = function singleIcons({ types: t }) {
  let icons;
  return {
    name: 'single-icons',
    visitor: {
      ImportDeclaration(nodePath) {
        const { node } = nodePath;
        if (node.source.value !== PACKAGE || node.importKind === 'type') return;
        icons ??= readIcons();
        const rest = [];
        const single = [];
        for (const spec of node.specifiers) {
          const file = t.isImportSpecifier(spec) && spec.importKind !== 'type' && icons.get(spec.imported.name);
          if (file) {
            single.push(t.importDeclaration(
              [t.importDefaultSpecifier(t.identifier(spec.local.name))],
              t.stringLiteral(`${PACKAGE}/icons/${file}`),
            ));
          } else {
            rest.push(spec);
          }
        }
        if (single.length === 0) return;
        if (rest.length > 0) {
          // What is left is a type such as LucideIcon: say so, or the whole package is loaded for it.
          for (const spec of rest) if (/^Lucide(Icon|Props)$/.test(spec.imported?.name)) spec.importKind = 'type';
          single.push(t.importDeclaration(rest, node.source));
        }
        nodePath.replaceWithMultiple(single);
      },
    },
  };
};
