import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';

export default function config(phase) {
  return {
    ...(phase === PHASE_DEVELOPMENT_SERVER
      ? { pageExtensions: ['local.js', 'js', 'jsx', 'ts', 'tsx'] }
      : { output: 'export' }),
    trailingSlash: true,
    devIndicators: false,
  };
}
