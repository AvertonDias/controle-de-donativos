import type {NextConfig} from 'next';

const isCapacitorBuild = process.env.CAPACITOR_BUILD === 'true';

const nextConfig: NextConfig = {
  /* config options here */
  ...(isCapacitorBuild
    ? {
        output: 'export',
        trailingSlash: true,
      }
    : {
        serverExternalPackages: ['firebase-admin', '@google-cloud/firestore', '@google-cloud/storage'],         rewrites: async () => ({ beforeFiles: [{ source: '/__/auth/:path*', destination: 'https://studio-4569746097-699d7.firebaseapp.com/__/auth/:path*' }] }),
      }),
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    ...(isCapacitorBuild ? { unoptimized: true } : {}),
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**',
      },
    ],
  },
};

export default nextConfig;
