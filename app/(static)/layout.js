import '../fonts.css';
import '../job.css';
import '../v2.css';
import '../theme-toggle.css';
import Analytics from '../../components/Analytics';


const THEME_INIT = "(function(){try{var t=localStorage.getItem('aj-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(_){}})();document.addEventListener('click',function(e){var b=e.target&&e.target.closest?e.target.closest('[data-theme-toggle]'):null;if(!b)return;var d=document.documentElement,t=d.dataset.theme==='light'?'dark':'light';d.dataset.theme=t;try{localStorage.setItem('aj-theme',t)}catch(_){}});";

export default function StaticLayout({ children }) {
  return (
    <html lang="en">
      <body className="aj-static">
        <button type="button" className="theme-toggle theme-toggle-float" data-theme-toggle aria-label="Switch color theme"></button>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
        <link rel="preload" href="/fonts/newsreader-400-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/ibm-plex-sans-400-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
