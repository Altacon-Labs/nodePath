/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: 'dist',
  transpilePackages: [
    '@nodepath/api',
    '@nodepath/analytics-engine',
    '@nodepath/database',
    '@nodepath/mock-data',
    '@nodepath/domain'
  ],
  async redirects() {
    return [
      {
        source: '/assets/icons/:icon',
        destination: 'https://cdn.jsdelivr.net/npm/@phosphor-icons/core@2.1.1/assets/regular/:icon',
        permanent: false
      },
      {
        source: '/assets/manrope-400.woff2',
        destination: 'https://cdn.jsdelivr.net/npm/@fontsource/manrope@5.1.0/files/manrope-latin-400-normal.woff2',
        permanent: false
      },
      {
        source: '/assets/manrope-600.woff2',
        destination: 'https://cdn.jsdelivr.net/npm/@fontsource/manrope@5.1.0/files/manrope-latin-600-normal.woff2',
        permanent: false
      },
      {
        source: '/assets/manrope-700.woff2',
        destination: 'https://cdn.jsdelivr.net/npm/@fontsource/manrope@5.1.0/files/manrope-latin-700-normal.woff2',
        permanent: false
      }
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }
        ]
      }
    ];
  }
};

export default nextConfig;
