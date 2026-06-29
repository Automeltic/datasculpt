export default {
  name: 'example-plugin',
  generators: {
    // A simple custom generator that produces a prefixed ID
    prefixedId: (_field, ctx) => `ID-${String(ctx.index).padStart(6, '0')}`,
    // A generator that produces a random hex color
    randomColor: (_field, ctx) => {
      const hex = '0123456789ABCDEF';
      let color = '#';
      for (let i = 0; i < 6; i++) {
        color += hex[Math.floor(ctx.rng() * 16)];
      }
      return color;
    }
  },
  hooks: {
    beforeGenerate: (config) => {
      // eslint-disable-next-line no-console
      console.error(`[example-plugin] starting generation of ${config.count} records`);
    },
    afterGenerate: (records) => {
      // eslint-disable-next-line no-console
      console.error(`[example-plugin] finished generating ${records.length} records`);
    }
  }
};