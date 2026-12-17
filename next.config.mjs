/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  typedRoutes: true,
  experimental: {
    agentUpgrade: "security",
  },
}

export default nextConfig
