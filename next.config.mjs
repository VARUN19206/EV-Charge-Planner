/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['three'],
  async redirects() {
    return [{ source: '/', destination: '/welcome', permanent: false }, { source: '/group', destination: '/about', permanent: false }];
  },
};
export default nextConfig;
