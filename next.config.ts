import fs from 'fs';
import path from 'path';
import type {NextConfig} from 'next';

interface AppletFirebaseConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  firestoreDatabaseId?: string;
}

function loadLocalFirebaseEnv(): Record<string, string> {
  let local: AppletFirebaseConfig = {};
  const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    try {
      local = JSON.parse(fs.readFileSync(configPath, 'utf8')) as AppletFirebaseConfig;
    } catch {
      local = {};
    }
  }

  const resolved: Record<string, string> = {};
  const pairs: [string, string | undefined][] = [
    ['FIREBASE_API_KEY', process.env.FIREBASE_API_KEY || local.apiKey],
    ['FIREBASE_AUTH_DOMAIN', process.env.FIREBASE_AUTH_DOMAIN || local.authDomain],
    ['FIREBASE_PROJECT_ID', process.env.FIREBASE_PROJECT_ID || local.projectId],
    ['FIREBASE_STORAGE_BUCKET', process.env.FIREBASE_STORAGE_BUCKET || local.storageBucket],
    ['FIREBASE_MESSAGING_SENDER_ID', process.env.FIREBASE_MESSAGING_SENDER_ID || local.messagingSenderId],
    ['FIREBASE_APP_ID', process.env.FIREBASE_APP_ID || local.appId],
    [
      'FIREBASE_FIRESTORE_DATABASE_ID',
      process.env.FIREBASE_FIRESTORE_DATABASE_ID || local.firestoreDatabaseId || '(default)',
    ],
  ];

  for (const [key, val] of pairs) {
    if (val) resolved[key] = val;
  }
  return resolved;
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  env: loadLocalFirebaseEnv(),
  // Allow access to remote image placeholder.
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**', // This allows any path under the hostname
      },
    ],
  },
  output: 'standalone',
  transpilePackages: ['motion'],
  webpack: (config, {dev}) => {
    // HMR is disabled in AI Studio via DISABLE_HMR env var.
    // Do not modify—file watching is disabled to prevent flickering during agent edits.
    if (dev && process.env.DISABLE_HMR === 'true') {
      config.watchOptions = {
        ignored: /.*/,
      };
    }
    return config;
  },
};

export default nextConfig;

