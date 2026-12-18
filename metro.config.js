const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Supabase's realtime client imports the Node.js `ws` package.
// React Native has WebSocket built in globally, so we redirect the
// import to a shim that re-exports the global — avoiding a bundle crash.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform !== 'web' && moduleName === 'ws') {
    return {
      filePath: require.resolve('./src/shims/ws.js'),
      type: 'sourceFile',
    };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
