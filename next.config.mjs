import { assertPreviewIsolation } from './lib/previewEnvironment.mjs';

const isolatedPreview = assertPreviewIsolation(process.env);

/** @type {import('next').NextConfig} */
const isGithubPages = process.env.GITHUB_PAGES === 'true';
const repoName = process.env.GITHUB_REPOSITORY?.split('/')[1];
const basePath = isGithubPages && repoName ? `/${repoName}` : '';

const nextConfig = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_DIVVY_PREVIEW_ACTIVE: isolatedPreview ? '1' : '0',
    NEXT_PUBLIC_DIVVY_PREVIEW_RESET_ENABLED: isolatedPreview && process.env.NEXT_PUBLIC_DIVVY_PREVIEW_RESET_ENABLED === '1' ? '1' : '0',
  },

  basePath,
  assetPrefix: basePath ? `${basePath}/` : undefined,

  images: { unoptimized: true },
};

export default nextConfig;