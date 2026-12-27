import '../home-ref.css';
import Script from 'next/script';
import Analytics from '../../components/Analytics';

export const metadata = { manifest: '/manifest.webmanifest' };

export default function HomeLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        {children}
        <Script src="/home-v3.js" strategy="afterInteractive" />
        <Analytics />
      </body>
    </html>
  );
}
