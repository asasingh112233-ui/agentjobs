import '../job.css';
import '../v2.css';

export const metadata = { manifest: '/manifest.webmanifest' };

const THEME_INIT = "(function(){try{var t=localStorage.getItem('aj-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(_){}})();document.addEventListener('click',function(e){var b=e.target&&e.target.closest?e.target.closest('[data-theme-toggle]'):null;if(!b)return;var d=document.documentElement,t=d.dataset.theme==='light'?'dark':'light';d.dataset.theme=t;try{localStorage.setItem('aj-theme',t)}catch(_){}});";

export default function CandidateToolsLayout({ children }) {
  return (
    <html lang="en">
      <body className="aj-static">
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        {children}
      </body>
    </html>
  );
}
