// transformers.js ships a Node backend we don't want in the browser bundle
export default {
  outputFileTracingRoot: process.cwd(),
  webpack: (config) => {
    config.resolve.alias = { ...config.resolve.alias, sharp$: false, 'onnxruntime-node$': false };
    return config;
  },
};
