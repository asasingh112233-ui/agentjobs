import '../tailwind.css';
import '../home.css';
import '../v2.css';
import '../theme-toggle.css';
import '../fonts.css';
import Script from 'next/script';
import Analytics from '../../components/Analytics';

const THEME_INIT = "(function(){try{var t=localStorage.getItem('aj-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(_){}})();document.addEventListener('click',function(e){var b=e.target&&e.target.closest?e.target.closest('[data-theme-toggle]'):null;if(!b)return;var d=document.documentElement,t=d.dataset.theme==='light'?'dark':'light';d.dataset.theme=t;try{localStorage.setItem('aj-theme',t)}catch(_){}});";

export default function HomeLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        {children}
        <Script src="/app.js" strategy="afterInteractive" />
        <Analytics />
      </body>
    </html>
  );
}
