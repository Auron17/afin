const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const defaultResolve = config.resolver.resolveRequest;

// sql.js faqat brauzerdagi sinovda ishlaydi; ichidagi Node modullari u yerda kerak emas.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (['fs', 'path', 'crypto'].includes(moduleName) && context.originModulePath.includes('sql.js')) return { type: 'empty' };
  return (defaultResolve ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
