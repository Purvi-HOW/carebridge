/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // firebase-admin runs on the server only and should not be bundled.
  experimental: { serverComponentsExternalPackages: ["firebase-admin"] },
};
export default nextConfig;
