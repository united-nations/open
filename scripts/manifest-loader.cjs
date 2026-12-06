// Build-time loader for public/data/manifest.json (next.config.ts): drops the
// keys of datasets that the build profile disables, e.g. the staff years on
// preview, so the browser bundles do not contain them. Fails if a key is gone.
module.exports = function manifestLoader(source) {
  const { drop = [] } = this.getOptions();
  const manifest = JSON.parse(source);
  for (const key of drop) {
    if (!(key in manifest))
      throw new Error(`manifest.json has no key ${key} to drop`);
    delete manifest[key];
  }
  return JSON.stringify(manifest);
};
