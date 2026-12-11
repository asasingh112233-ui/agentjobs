/** @type {import('next').NextConfig} */
const nextConfig = {
  // The whole site is static: `next build` writes plain HTML to out/, which is
  // exactly what Cloudflare Pages uploads. No Node server at runtime.
  output: 'export',
  poweredByHeader: false,
  reactStrictMode: true,
  trailingSlash: false,
  images: { unoptimized: true },
};

export default nextConfig;
