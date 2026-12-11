import '../job.css';
import '../v2.css';
import Analytics from '../../components/Analytics';

const FONTS = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=Newsreader:opsz,wght@6..72,400;6..72,500&display=swap';

export default function StaticLayout({ children }) {
  return (
    <html lang="en">
      <body className="aj-static">
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href={FONTS} />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
