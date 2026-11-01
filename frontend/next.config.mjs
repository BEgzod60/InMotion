/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Self-contained server bundle for the Docker image (frontend/Dockerfile).
  output: "standalone",
  // The courses section was removed; keep old links and bookmarks working.
  async redirects() {
    return [
      { source: "/app/courses", destination: "/app", permanent: false },
      { source: "/app/courses/:slug*", destination: "/app", permanent: false },
      { source: "/admin/courses", destination: "/admin", permanent: false },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.BACKEND_URL ?? "http://localhost:8000"}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
