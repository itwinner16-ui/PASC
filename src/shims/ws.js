// React Native has a built-in WebSocket global — no polyfill needed.
// This shim prevents Metro from bundling the Node.js `ws` package on Android/iOS.
const W = typeof WebSocket !== 'undefined' ? WebSocket : null;
module.exports = W;
module.exports.default = W;
