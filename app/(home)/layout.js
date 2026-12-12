import '../home.css';
import '../v2.css';
import '../fonts.css';
import Script from 'next/script';
import Analytics from '../../components/Analytics';

export default function HomeLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        {children}
        <Script src="/app.js" strategy="afterInteractive" />
        <Analytics />
      </body>
    </html>
  );
}
