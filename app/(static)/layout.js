import '../fonts.css';
import '../job.css';
import '../v2.css';
import Analytics from '../../components/Analytics';


export default function StaticLayout({ children }) {
  return (
    <html lang="en">
      <body className="aj-static">
        <link rel="preload" href="/fonts/newsreader-400-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/ibm-plex-sans-400-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
