import '../job.css';
import '../v2.css';
import '../theme-toggle.css';
import Analytics from '../../components/Analytics';

export const metadata = { manifest: '/manifest.webmanifest' };


const THEME_INIT = "(function(){try{var t=localStorage.getItem('aj-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(_){}})();document.addEventListener('click',function(e){var b=e.target&&e.target.closest?e.target.closest('[data-theme-toggle]'):null;if(!b)return;var d=document.documentElement,t=d.dataset.theme==='light'?'dark':'light';d.dataset.theme=t;try{localStorage.setItem('aj-theme',t)}catch(_){}});";

export default function StaticLayout({ children }) {
  return (
    <html lang="en">
      <body className="aj-static">
        <button type="button" className="theme-toggle theme-toggle-float" data-theme-toggle aria-label="Switch color theme"></button>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="apple-touch-icon" href="/icon-192.png" />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
